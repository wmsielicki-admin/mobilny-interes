import { createHash, randomBytes } from 'node:crypto'

/** Ważność linku potwierdzającego adres e-mail. */
export const VERIFY_TTL_MS = 48 * 60 * 60 * 1000

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** Nowy token: w bazie trzymamy tylko skrót, surowy token idzie wyłącznie w mailu. */
export function newVerifyToken(now = Date.now()) {
  const token = randomBytes(32).toString('base64url')
  return { token, hash: hashToken(token), expires: new Date(now + VERIFY_TTL_MS).toISOString() }
}
