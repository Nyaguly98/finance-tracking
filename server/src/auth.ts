import { createHash, randomBytes } from 'node:crypto'
import { Router, type CookieOptions, type NextFunction, type Request, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import mongoose from 'mongoose'
import { SignJWT, jwtVerify, errors as joseErrors } from 'jose'
import argon2 from 'argon2'
import nodemailer from 'nodemailer'

const hour = 60 * 60 * 1000
const idleTimeout = 30 * 60 * 1000
const accountFields = {
  name: { type: String, required: true },
  email: { type: String, required: true },
  passwordHash: { type: String, required: true },
}
const Account = mongoose.model('Account', new mongoose.Schema({
  ...accountFields,
  email: { ...accountFields.email, unique: true },
  resetDigest: { type: String, index: true, sparse: true },
  resetExpiresAt: Date,
  passwordVersion: { type: Number, default: 0 },
}))
const Pending = mongoose.model('PendingRegistration', new mongoose.Schema({
  ...accountFields,
  digest: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}))
const Session = mongoose.model('Session', new mongoose.Schema({
  passwordVersion: { type: Number, default: 0 },
  activeUntil: { type: Date, required: true },
  account: { type: mongoose.Schema.Types.ObjectId, required: true },
  digest: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}))

export async function initializeAuth() {
  signingKey()
  await Promise.all([Account.init(), Pending.init(), Session.init()])
  await Session.updateMany({ activeUntil: { $exists: false } }, { $set: { activeUntil: new Date(Date.now() + idleTimeout) } })
}

const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const origin = () => new URL(process.env.CLIENT_ORIGIN || 'http://localhost:5173').origin
const cookieOptions = (): CookieOptions => ({
  httpOnly: true, secure: process.env.NODE_ENV === 'production' || origin().startsWith('https:'),
  sameSite: 'lax', path: '/api',
})
const issuer = 'haushaltsbuch-auth'
const audience = 'haushaltsbuch-api'
const tokenType = 'hb-session+jwt'

function signingKey() {
  const key = process.env.JWT_SECRET_HEX
  if (!key || !/^[0-9a-f]{64}$/i.test(key)) {
    throw new Error('JWT_SECRET_HEX muss einen zufälligen Schlüssel mit 32 Bytes in Hex-Kodierung enthalten.')
  }
  return Buffer.from(key, 'hex')
}

async function sessionFilter(req: Request) {
  const token = req.headers.cookie?.match(/(?:^|;\s*)hb_session=([^;]+)(?:;|$)/)?.[1]
  if (!token) return
  const filter = { digest: digest(token), expiresAt: { $gt: new Date() } }
  // Previously issued opaque sessions remain valid until their original expiry.
  if (/^[a-f0-9]{64}$/.test(token)) return filter
  try {
    const { payload } = await jwtVerify(token, signingKey(), {
      algorithms: ['HS256'], issuer, audience, typ: tokenType,
      requiredClaims: ['sub', 'iat', 'exp', 'jti'],
    })
    if (typeof payload.sub === 'string' && /^[a-f0-9]{24}$/.test(payload.sub)) {
      return { ...filter, account: payload.sub }
    }
  } catch (error) {
    if (!(error instanceof joseErrors.JOSEError)) throw error
  }
}

async function sendAccountMail(email: string, token: string, purpose: 'verify' | 'reset') {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM } = process.env
  if (!SMTP_HOST || !MAIL_FROM || Boolean(SMTP_USER) !== Boolean(SMTP_PASSWORD)) throw new Error('SMTP configuration')
  const port = Number(SMTP_PORT || 587)
  const smtp = nodemailer.createTransport({
    host: SMTP_HOST, port, secure: port === 465,
    requireTLS: process.env.NODE_ENV === 'production' || Boolean(SMTP_USER),
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
  })
  const url = new URL('/login-register', origin())
  url.hash = purpose + '=' + token
  const reset = purpose === 'reset'
  const instructions = reset
    ? 'Öffne diesen Link innerhalb von 30 Minuten, um ein neues Passwort festzulegen.'
    : 'Öffne diesen Link innerhalb einer Stunde, um deine E-Mail-Adresse zu bestätigen.'
  await smtp.sendMail({
    from: MAIL_FROM, to: email,
    subject: reset ? 'Haushaltsbuch – Passwort zurücksetzen' : 'Haushaltsbuch – E-Mail-Adresse bestätigen',
    text: instructions + '\n\n' + url.href + '\n\nFalls du dies nicht angefordert hast, ignoriere diese Nachricht.',
  })
}

export const auth = Router()
auth.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
auth.use((req, res, next) => {
  if (req.method === 'POST' && (!req.is('application/json') || (req.headers.origin && req.headers.origin !== origin()))) {
    return res.sendStatus(403)
  }
  next()
})
const limit = (max: number) => rateLimit({ windowMs: 15 * 60 * 1000, limit: max, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { message: 'Zu viele Versuche. Bitte versuche es später erneut.' } })
const mailAddress = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase() : ''
function validNewPassword(password: unknown): password is string {
  return typeof password === 'string' && password.length <= 512 && [...password].length >= 15
}
const accepted = { message: 'Wenn die Adresse neu ist, erhältst du einen Bestätigungslink. Prüfe bitte dein Postfach.' }

auth.post('/register', limit(8), async (req, res) => {
  const { name, password } = req.body ?? {}
  const email = mailAddress(req.body?.email)
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 120 ||
      email.length > 254 || !/^[^\s@<>,;:()"\\]+@[^\s@<>,;:()"\\]+\.[^\s@<>,;:()"\\]+$/u.test(email) ||
      !validNewPassword(password)) {
    return res.status(400).json({ message: 'Bitte prüfe Name, E-Mail und Passwort (mindestens 15 Zeichen).' })
  }
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id })
  if (await Account.exists({ email })) return res.status(202).json(accepted)
  const token = randomBytes(32).toString('hex')
  const pending = await Pending.create({ name: name.trim(), email, passwordHash, digest: digest(token), expiresAt: new Date(Date.now() + hour) })
  try {
    await sendAccountMail(email, token, 'verify')
  } catch {
    await Pending.deleteOne({ _id: pending._id })
    return res.status(503).json({ message: 'Die Bestätigungsmail konnte nicht versendet werden. Bitte versuche es später erneut.' })
  }
  res.status(202).json(accepted)
})

auth.post('/verify', limit(30), async (req, res) => {
  const token = req.body?.token
  const pending = typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)
    ? await Pending.findOne({ digest: digest(token), expiresAt: { $gt: new Date() } }) : null
  if (!pending) return res.status(400).json({ message: 'Der Link ist ungültig oder abgelaufen. Registriere dich bei Bedarf erneut.' })
  const { name, email, passwordHash } = pending
  try {
    await Account.create({ name, email, passwordHash })
  } catch (err) {
    if (!(err instanceof mongoose.mongo.MongoServerError && err.code === 11000)) throw err
    return res.status(409).json({ message: 'Dieses Konto wurde bereits aktiviert. Bitte melde dich an.' })
  }
  await Pending.deleteMany({ email })
  res.json({ message: 'Deine E-Mail-Adresse ist bestätigt. Du kannst dich jetzt anmelden.' })
})

const resetLifetime = 30 * 60 * 1000
auth.post('/forgot-password', limit(8), async (req, res) => {
  const email = mailAddress(req.body?.email)
  const token = randomBytes(32).toString('hex')
  const resetDigest = digest(token)
  const account = await Account.findOneAndUpdate({
    email,
    $or: [
      { resetExpiresAt: { $exists: false } },
      { resetExpiresAt: { $lte: new Date(Date.now() + resetLifetime - 60_000) } },
    ],
  }, { $set: { resetDigest, resetExpiresAt: new Date(Date.now() + resetLifetime) } })
  res.status(202).json({ message: 'Wenn für diese Adresse ein bestätigtes Konto besteht, erhältst du einen Link zum Zurücksetzen.' })
  if (account) {
    try {
      await sendAccountMail(account.email, token, 'reset')
    } catch {
      console.error('Versand der Passwort-Rücksetzmail fehlgeschlagen.')
      await Account.updateOne({ _id: account._id, resetDigest }, { $unset: { resetDigest: 1, resetExpiresAt: 1 } })
    }
  }
})

auth.post('/reset-password', limit(20), async (req, res) => {
  const { token, password } = req.body ?? {}
  if (!validNewPassword(password)) return res.status(400).json({ message: 'Bitte verwende ein Passwort mit 15 bis 512 Zeichen.' })
  const invalid = { message: 'Der Link ist ungültig oder abgelaufen. Bitte fordere einen neuen Link an.' }
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return res.status(410).json(invalid)
  const resetDigest = digest(token)
  if (!await Account.exists({ resetDigest, resetExpiresAt: { $gt: new Date() } })) return res.status(410).json(invalid)
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id })
  const result = await Account.updateOne({ resetDigest, resetExpiresAt: { $gt: new Date() } }, {
    $set: { passwordHash }, $inc: { passwordVersion: 1 }, $unset: { resetDigest: 1, resetExpiresAt: 1 },
  })
  if (!result.modifiedCount) return res.status(410).json(invalid)
  res.json({ message: 'Dein Passwort wurde geändert. Melde dich mit deinem neuen Passwort an.' })
})

const dummyHash = argon2.hash(randomBytes(32), { type: argon2.argon2id })
auth.post('/login', limit(15), async (req, res) => {
  const email = mailAddress(req.body?.email)
  const { password, remember } = req.body ?? {}
  const account = await Account.findOne({ email })
  if (typeof password !== 'string' || password.length > 512 ||
      !await argon2.verify(account?.passwordHash ?? await dummyHash, password) || !account) {
    return res.status(401).json({ message: 'Anmeldung fehlgeschlagen. Prüfe deine Zugangsdaten und bestätige zuerst deine E-Mail-Adresse.' })
  }
  const ttl = remember === true ? 30 * 24 * hour : 8 * hour
  const expires = Math.floor((Date.now() + ttl) / 1000)
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256', typ: tokenType })
    .setIssuer(issuer).setAudience(audience).setSubject(account._id.toString())
    .setJti(randomBytes(32).toString('hex')).setIssuedAt().setExpirationTime(expires)
    .sign(signingKey())
  await Session.create({ account: account._id, passwordVersion: account.passwordVersion, digest: digest(token), activeUntil: new Date(Date.now() + idleTimeout), expiresAt: new Date(expires * 1000) })
  res.cookie('hb_session', token, { ...cookieOptions(), ...(remember === true && { maxAge: ttl }) }).sendStatus(204)
})
async function activeSession(req: Request, extend: boolean) {
  const session = await sessionFilter(req)
  if (!session) return null
  const now = new Date()
  const filter = { ...session, activeUntil: { $gt: now } }
  const record = extend
    ? await Session.findOneAndUpdate(filter, { $max: { activeUntil: new Date(now.getTime() + idleTimeout) } }, { returnDocument: 'after' })
    : await Session.findOne(filter)
  if (!record) return null
  // Accounts and sessions created before password resets have version zero.
  const owner = await Account.findById(record.account).select('passwordVersion').lean()
  if (!owner || (owner.passwordVersion ?? 0) !== (record.passwordVersion ?? 0)) return null
  return record
}
async function checkActivity(req: Request, res: Response) {
  const record = await activeSession(req, req.method === 'POST')
  if (!record) return res.sendStatus(401)
  const remaining = Math.min(record.activeUntil.getTime(), record.expiresAt.getTime()) - Date.now()
  res.set('X-Session-Remaining-Ms', String(Math.max(0, remaining))).sendStatus(204)
}
/** Rejects requests without a valid session and stores the account id in `res.locals.accountId`. */
export async function requireSession(req: Request, res: Response, next: NextFunction) {
  try {
    const record = await activeSession(req, false)
    if (!record) return res.sendStatus(401)
    res.locals.accountId = record.account
    next()
  } catch (error) {
    next(error)
  }
}
/** Rejects state-changing requests that are not JSON from the app's own origin. */
export function requireSameOrigin(req: Request, res: Response, next: NextFunction) {
  if (req.method !== 'GET' && req.method !== 'HEAD' &&
      ((req.method !== 'DELETE' && !req.is('application/json')) || (req.headers.origin && req.headers.origin !== origin()))) {
    return res.sendStatus(403)
  }
  next()
}
auth.get('/session', checkActivity)
auth.post('/activity', checkActivity)
auth.post('/logout', async (req, res) => {
  const session = await sessionFilter(req)
  if (session) await Session.deleteOne(session)
  res.clearCookie('hb_session', cookieOptions()).sendStatus(204)
})
auth.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Auth-Anfrage fehlgeschlagen', error instanceof Error ? error.name : 'Error')
  res.status(503).json({ message: 'Der Dienst ist vorübergehend nicht verfügbar.' })
})
