import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

/**
 * Field-level encryption with AES-256-GCM.
 *
 * Keys come from DATA_ENCRYPTION_KEYS as a comma-separated list of `id:hex`, e.g. `2:ab…,1:cd…`.
 * The first key encrypts new values; the others stay available for decrypting older values,
 * so a key can be rotated without breaking existing data.
 *
 * Stored format: `v1.<keyId>.<iv>.<ciphertext+tag>` (base64url). The context (e.g. account and
 * field name) is authenticated as additional data, so a value cannot be copied to another
 * account or field without failing decryption.
 */
const format = 'v1'
const ivLength = 12
const tagLength = 16
let cached: { activeId: string; keys: Map<string, Buffer> } | undefined

function keyring() {
  if (cached) return cached
  const entries = (process.env.DATA_ENCRYPTION_KEYS ?? '').split(',').map((entry) => entry.trim()).filter(Boolean)
  const keys = new Map<string, Buffer>()
  for (const entry of entries) {
    const match = /^([A-Za-z0-9_-]{1,16}):([0-9a-f]{64})$/i.exec(entry)
    if (!match || keys.has(match[1]!)) {
      throw new Error('DATA_ENCRYPTION_KEYS muss Einträge der Form <id>:<64 Hex-Zeichen> mit eindeutigen IDs enthalten.')
    }
    keys.set(match[1]!, Buffer.from(match[2]!, 'hex'))
  }
  if (!keys.size) throw new Error('DATA_ENCRYPTION_KEYS ist nicht gesetzt.')
  cached = { activeId: entries[0]!.split(':')[0]!, keys }
  return cached
}

/** Validates the configured keys at startup. */
export function initializeEncryption() {
  keyring()
}

export function encrypt(plaintext: string, context: string): string {
  const { activeId, keys } = keyring()
  const iv = randomBytes(ivLength)
  const cipher = createCipheriv('aes-256-gcm', keys.get(activeId)!, iv, { authTagLength: tagLength })
  cipher.setAAD(Buffer.from(context, 'utf8'))
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final(), cipher.getAuthTag()])
  return [format, activeId, iv.toString('base64url'), data.toString('base64url')].join('.')
}

export function decrypt(value: string, context: string): string {
  const [version, keyId, ivText, dataText, ...rest] = value.split('.')
  const key = keyId === undefined ? undefined : keyring().keys.get(keyId)
  if (version !== format || !key || !ivText || !dataText || rest.length) {
    throw new Error('Verschlüsselter Wert hat ein unbekanntes Format oder einen unbekannten Schlüssel.')
  }
  const iv = Buffer.from(ivText, 'base64url')
  const data = Buffer.from(dataText, 'base64url')
  if (iv.length !== ivLength || data.length < tagLength) throw new Error('Verschlüsselter Wert ist beschädigt.')
  const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: tagLength })
  decipher.setAAD(Buffer.from(context, 'utf8'))
  decipher.setAuthTag(data.subarray(data.length - tagLength))
  return Buffer.concat([decipher.update(data.subarray(0, data.length - tagLength)), decipher.final()]).toString('utf8')
}
