import { Router, type NextFunction, type Request, type Response } from 'express'
import mongoose from 'mongoose'
import { requireSameOrigin, requireSession } from './auth.js'
import { decrypt, encrypt } from './encryption.js'

export const transactionTypes = ['expense', 'income'] as const
export const intervals = ['once', 'monthly', 'quarterly', 'semiannual', 'yearly', 'installment'] as const
export const categories = {
  expense: ['housing', 'groceries', 'mobility', 'subscriptions', 'insurance', 'loans', 'leisure', 'health', 'shopping', 'education', 'other'],
  income: ['salary', 'sideJob', 'childBenefit', 'refunds', 'gifts', 'investments', 'other'],
} as const

type TransactionType = (typeof transactionTypes)[number]
type Interval = (typeof intervals)[number]

const maxCents = 100_000_000_00
const datePattern = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

/** Fields that are stored encrypted (see encryption.ts); the others are needed for sorting and filtering. */
const encryptedFields = { name: 'name', note: 'note', amountCents: 'amount', totalAmountCents: 'totalAmount' } as const
type EncryptedField = keyof typeof encryptedFields

const Transaction = mongoose.model('Transaction', new mongoose.Schema({
  account: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  type: { type: String, enum: transactionTypes, required: true },
  /** Encrypted name. */
  name: { type: String, required: true },
  /** Encrypted amount per booking in cents; for installments the monthly rate. */
  amount: { type: String, required: true },
  interval: { type: String, enum: intervals, required: true, default: 'once' },
  /** First (or only) booking date as YYYY-MM-DD. */
  startDate: { type: String, required: true },
  /** Last booking date for recurring entries (not for one-off entries or installments). */
  endDate: String,
  installmentMonths: Number,
  /** Encrypted optional total of an installment plan, used later to show the progress. */
  totalAmount: String,
  category: { type: String, required: true },
  /** Encrypted optional note. */
  note: String,
}, { timestamps: true }))

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !datePattern.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}
const isCents = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0 && (value as number) <= maxCents
const optional = (value: unknown) => value === undefined || value === null || value === ''

/** Returns the validated fields or an error message in German. */
function parseTransaction(body: unknown) {
  const input = (body ?? {}) as Record<string, unknown>
  const type = input.type as TransactionType
  const interval = (optional(input.interval) ? 'once' : input.interval) as Interval
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const note = typeof input.note === 'string' ? input.note.trim() : ''

  if (!transactionTypes.includes(type)) return { error: 'Bitte wähle Ausgabe oder Einnahme.' }
  if (!name || name.length > 120) return { error: 'Bitte gib einen Namen mit höchstens 120 Zeichen an.' }
  if (!isCents(input.amountCents)) return { error: 'Bitte gib einen Betrag größer als 0 € an.' }
  if (!intervals.includes(interval)) return { error: 'Bitte wähle ein gültiges Intervall.' }
  if (!isDate(input.startDate)) return { error: 'Bitte gib ein gültiges Datum an.' }
  if (!(categories[type] as readonly unknown[]).includes(input.category)) return { error: 'Bitte wähle eine Kategorie.' }
  if (typeof input.note !== 'string' && !optional(input.note)) return { error: 'Die Notiz ist ungültig.' }
  if (note.length > 500) return { error: 'Die Notiz darf höchstens 500 Zeichen lang sein.' }

  const fields: Record<string, unknown> = {
    type, name, interval, amountCents: input.amountCents, startDate: input.startDate,
    category: input.category, note: note || undefined,
  }
  const unset: Record<string, 1> = {}

  if (interval === 'installment') {
    const months = input.installmentMonths
    if (!Number.isInteger(months) || (months as number) < 2 || (months as number) > 600) {
      return { error: 'Eine Ratenzahlung braucht 2 bis 600 Monate.' }
    }
    if (!optional(input.totalAmountCents) && !isCents(input.totalAmountCents)) {
      return { error: 'Bitte gib eine gültige Gesamtsumme an.' }
    }
    fields.installmentMonths = months
    if (optional(input.totalAmountCents)) unset.totalAmountCents = 1
    else fields.totalAmountCents = input.totalAmountCents
    unset.endDate = 1
  } else {
    unset.installmentMonths = 1
    unset.totalAmountCents = 1
    if (interval !== 'once' && !optional(input.endDate)) {
      if (!isDate(input.endDate) || input.endDate < (input.startDate as string)) {
        return { error: 'Das Enddatum darf nicht vor dem Startdatum liegen.' }
      }
      fields.endDate = input.endDate
    } else {
      unset.endDate = 1
    }
  }
  if (!fields.note) {
    delete fields.note
    unset.note = 1
  }
  return { fields, unset }
}

// The context binds each ciphertext to its account and field.
const context = (accountId: unknown, field: EncryptedField) => `transaction:${String(accountId)}:${field}`

/** Encrypts the sensitive fields and maps them to their stored names. */
function seal(result: { fields: Record<string, unknown>; unset: Record<string, 1> }, accountId: unknown) {
  const fields = { ...result.fields }
  const unset: Record<string, 1> = {}
  for (const key of Object.keys(result.unset)) unset[encryptedFields[key as EncryptedField] ?? key] = 1
  for (const [field, stored] of Object.entries(encryptedFields) as [EncryptedField, string][]) {
    if (fields[field] === undefined) continue
    fields[stored] = encrypt(String(fields[field]), context(accountId, field))
    if (stored !== field) delete fields[field]
  }
  return { fields, unset }
}

function open(doc: InstanceType<typeof Transaction>, field: EncryptedField) {
  const value = doc[encryptedFields[field]]
  return value ? decrypt(value, context(doc.account, field)) : null
}

function toJson(doc: InstanceType<typeof Transaction>) {
  const total = open(doc, 'totalAmountCents')
  return {
    id: doc._id.toString(),
    type: doc.type,
    name: open(doc, 'name'),
    amountCents: Number(open(doc, 'amountCents')),
    interval: doc.interval,
    startDate: doc.startDate,
    endDate: doc.endDate ?? null,
    installmentMonths: doc.installmentMonths ?? null,
    totalAmountCents: total === null ? null : Number(total),
    category: doc.category,
    note: open(doc, 'note'),
  }
}

const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{24}$/.test(id)

export const transactions = Router()
transactions.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
transactions.use(requireSameOrigin, requireSession)

transactions.get('/', async (_req, res) => {
  const docs = await Transaction.find({ account: res.locals.accountId }).sort({ startDate: -1, createdAt: -1 })
  res.json(docs.map(toJson))
})

transactions.post('/', async (req, res) => {
  const result = parseTransaction(req.body)
  if ('error' in result) return res.status(400).json({ message: result.error })
  const { fields } = seal(result, res.locals.accountId)
  const doc = await Transaction.create({ ...fields, account: res.locals.accountId })
  res.status(201).json(toJson(doc))
})

transactions.put('/:id', async (req, res) => {
  if (!validId(req.params.id)) return res.sendStatus(404)
  const result = parseTransaction(req.body)
  if ('error' in result) return res.status(400).json({ message: result.error })
  const { fields, unset } = seal(result, res.locals.accountId)
  const doc = await Transaction.findOneAndUpdate(
    { _id: req.params.id, account: res.locals.accountId },
    { $set: fields, ...(Object.keys(unset).length && { $unset: unset }) },
    { returnDocument: 'after' },
  )
  if (!doc) return res.sendStatus(404)
  res.json(toJson(doc))
})

transactions.delete('/:id', async (req, res) => {
  if (!validId(req.params.id)) return res.sendStatus(404)
  const result = await Transaction.deleteOne({ _id: req.params.id, account: res.locals.accountId })
  if (!result.deletedCount) return res.sendStatus(404)
  res.sendStatus(204)
})

transactions.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Buchungs-Anfrage fehlgeschlagen', error instanceof Error ? error.name : 'Error')
  res.status(503).json({ message: 'Der Dienst ist vorübergehend nicht verfügbar.' })
})
