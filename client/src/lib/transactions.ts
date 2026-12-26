export type TransactionType = 'expense' | 'income'
export type Interval = 'once' | 'monthly' | 'quarterly' | 'semiannual' | 'yearly' | 'installment'

export interface Transaction {
  id: string
  type: TransactionType
  name: string
  /** Amount per booking in cents; for installments the monthly rate. */
  amountCents: number
  interval: Interval
  startDate: string
  endDate: string | null
  installmentMonths: number | null
  totalAmountCents: number | null
  category: string
  note: string | null
}

export type TransactionInput = Omit<Transaction, 'id'>

export const intervalLabels: Record<Interval, string> = {
  once: 'Einmalig',
  monthly: 'Monatlich',
  quarterly: 'Vierteljährlich',
  semiannual: 'Halbjährlich',
  yearly: 'Jährlich',
  installment: 'Ratenzahlung',
}

// Keep the keys in sync with `categories` in server/src/transactions.ts.
export const categoryLabels: Record<TransactionType, Record<string, string>> = {
  expense: {
    housing: 'Wohnen',
    groceries: 'Lebensmittel',
    mobility: 'Mobilität',
    subscriptions: 'Abos & Streaming',
    insurance: 'Versicherungen',
    loans: 'Kredite & Raten',
    leisure: 'Freizeit',
    health: 'Gesundheit',
    shopping: 'Shopping',
    education: 'Bildung',
    other: 'Sonstiges',
  },
  income: {
    salary: 'Gehalt',
    sideJob: 'Nebenjob',
    childBenefit: 'Kindergeld',
    refunds: 'Erstattungen',
    gifts: 'Geschenke',
    investments: 'Kapitalerträge',
    other: 'Sonstiges',
  },
}

const currency = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
export const formatCents = (cents: number) => currency.format(cents / 100)

/** Cents as an editable German amount, e.g. 1299 → "12,99". */
export const centsToInput = (cents: number | null) =>
  cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',')

/** Parses "12,99", "1.234,56", "12.5" or "12" into cents; returns null for invalid input. */
export function parseAmount(value: string): number | null {
  let text = value.replace(/[\s€]/g, '')
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, '')
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text)
  if (!match) return null
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(cents) ? cents : null
}

const dateFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const monthFormat = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' })
export const formatDate = (date: string) => dateFormat.format(new Date(date + 'T00:00:00Z'))

/** The month of the last installment, e.g. "Dezember 2027". */
export function lastInstallmentMonth(startDate: string, months: number) {
  const date = new Date(startDate + 'T00:00:00Z')
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + months - 1)
  return monthFormat.format(date)
}

export function today() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch('/api/transactions' + path, {
      ...init,
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    })
  } catch {
    throw new ApiError('Keine Verbindung zum Server. Bitte versuche es erneut.', 0)
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new ApiError(body?.message ?? 'Die Aktion ist fehlgeschlagen. Bitte versuche es erneut.', response.status)
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}

export const listTransactions = () => request<Transaction[]>('')
export const createTransaction = (input: TransactionInput) =>
  request<Transaction>('', { method: 'POST', body: JSON.stringify(input) })
export const updateTransaction = (id: string, input: TransactionInput) =>
  request<Transaction>('/' + id, { method: 'PUT', body: JSON.stringify(input) })
export const deleteTransaction = (id: string) => request<void>('/' + id, { method: 'DELETE' })
