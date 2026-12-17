import crypto from 'node:crypto'
import { cookies } from 'next/headers'
import type { Payload } from 'payload'

import { checkPassword, hashPassword } from './password'

/**
 * Puls Firmy: własne logowanie, niezależne od kont Mobilnego Interesu.
 * Konta w kolekcji `puls-accounts`, sesja w podpisanym ciasteczku `puls_session` (tylko ścieżka /puls),
 * hasła PBKDF2-SHA256 (format zgodny z Payload, więc przeniesione hasła działają), kod logowania TOTP.
 */

export const SESSION_COOKIE = 'puls_session'
export const SESSION_DAYS = 14
const MAX_FAILED = 5
const LOCK_MINUTES = 15
const RESET_HOURS = 24

export type PulsAccountDoc = {
  id: number
  email: string
  name?: string | null
  superadmin?: boolean | null
  hash?: string | null
  salt?: string | null
  sessionVersion?: number | null
  failedLogins?: number | null
  lockUntil?: string | null
  resetHash?: string | null
  resetExpires?: string | null
  totpEnabled?: boolean | null
  totpSecret?: string | null
  totpPendingSecret?: string | null
  totpBackupCodes?: string[] | null
  totpLastStep?: number | null
}

/** Zalogowana osoba w Pulsie. `codePending`: hasło OK, ale kod logowania jeszcze niepotwierdzony. */
export type PulsUser = { id: number; email: string; name: string; superadmin: boolean; totpEnabled: boolean; codePending: boolean }

export { checkPassword, hashPassword } from './password'

// ---------- sesja ----------

type SessionData = { a: number; v: number; c: 0 | 1; exp: number }

const sessionKey = (secret: string) => crypto.createHash('sha256').update(`puls:session:${secret}`).digest()

export function signSession(data: SessionData, secret: string): string {
  const body = Buffer.from(JSON.stringify(data)).toString('base64url')
  const sig = crypto.createHmac('sha256', sessionKey(secret)).update(body).digest('base64url')
  return `${body}.${sig}`
}

export function readSession(value: string | undefined, secret: string, now = Date.now()): SessionData | null {
  if (!value) return null
  const [body, sig] = value.split('.')
  if (!body || !sig) return null
  const want = crypto.createHmac('sha256', sessionKey(secret)).update(body).digest()
  const got = Buffer.from(sig, 'base64url')
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null
  try {
    const d = JSON.parse(Buffer.from(body, 'base64url').toString()) as SessionData
    if (!Number.isInteger(d.a) || typeof d.exp !== 'number' || d.exp < now) return null
    return d
  } catch {
    return null
  }
}

export async function setSessionCookie(payload: Payload, doc: PulsAccountDoc, codeOk: boolean) {
  const exp = Date.now() + SESSION_DAYS * 86400_000
  const value = signSession({ a: doc.id, v: Number(doc.sessionVersion ?? 1), c: codeOk ? 1 : 0, exp }, payload.secret)
  ;(await cookies()).set(SESSION_COOKIE, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/puls',
    expires: new Date(exp),
  })
}

export async function clearSessionCookie() {
  ;(await cookies()).set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/puls', maxAge: 0 })
}

export const loadAccount = (payload: Payload, id: number) =>
  payload.findByID({ collection: 'puls-accounts', id, depth: 0, overrideAccess: true, disableErrors: true }) as Promise<PulsAccountDoc | null>

export async function findAccount(payload: Payload, email: string): Promise<PulsAccountDoc | null> {
  const res = await payload.find({ collection: 'puls-accounts', where: { email: { equals: email.trim().toLowerCase() } }, limit: 1, depth: 0, overrideAccess: true })
  return (res.docs[0] as PulsAccountDoc | undefined) ?? null
}

export const toPulsUser = (doc: PulsAccountDoc, codeOk: boolean): PulsUser => ({
  id: doc.id,
  email: doc.email,
  name: doc.name ?? '',
  superadmin: Boolean(doc.superadmin),
  totpEnabled: Boolean(doc.totpEnabled),
  codePending: Boolean(doc.totpEnabled) && !codeOk,
})

/** Konto z ciasteczka sesji Pulsu (null: brak, nieważna, wylogowana na wszystkich urządzeniach). */
export async function readSessionUser(payload: Payload): Promise<{ doc: PulsAccountDoc; codeOk: boolean } | null> {
  const s = readSession((await cookies()).get(SESSION_COOKIE)?.value, payload.secret)
  if (!s) return null
  const doc = await loadAccount(payload, s.a)
  if (!doc || Number(doc.sessionVersion ?? 1) !== s.v) return null
  return { doc, codeOk: s.c === 1 }
}

export async function currentPulsUser(payload: Payload): Promise<PulsUser | null> {
  const s = await readSessionUser(payload)
  return s ? toPulsUser(s.doc, s.codeOk) : null
}

// ---------- logowanie ----------

export type LoginResult = { ok: true; doc: PulsAccountDoc } | { ok: false; error: string }

export async function loginWithPassword(payload: Payload, email: string, password: string): Promise<LoginResult> {
  const bad: LoginResult = { ok: false, error: 'Nieprawidłowy e-mail lub hasło.' }
  const doc = await findAccount(payload, email)
  if (!doc) {
    // Ten sam czas odpowiedzi co przy złym haśle (nie zdradzamy, które adresy mają konto)
    await checkPassword({ hash: 'pbkdf2-sha256-v1:' + '00'.repeat(32), salt: 'x' }, password)
    return bad
  }
  if (doc.lockUntil && new Date(doc.lockUntil).getTime() > Date.now())
    return { ok: false, error: 'Konto jest chwilowo zablokowane po kilku nieudanych próbach. Spróbuj za kilka minut.' }
  if (!(await checkPassword(doc, password))) {
    const failed = Number(doc.failedLogins ?? 0) + 1
    const lock = failed >= MAX_FAILED
    await payload.update({
      collection: 'puls-accounts',
      id: doc.id,
      data: { failedLogins: lock ? 0 : failed, lockUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : doc.lockUntil ?? null },
      overrideAccess: true,
    })
    payload.logger.warn(`PULS: nieudane logowanie ${doc.email}${lock ? ' (konto zablokowane na 15 min)' : ''}`)
    return lock ? { ok: false, error: 'Konto jest chwilowo zablokowane po kilku nieudanych próbach. Spróbuj za kilka minut.' } : bad
  }
  if (doc.failedLogins || doc.lockUntil) await payload.update({ collection: 'puls-accounts', id: doc.id, data: { failedLogins: 0, lockUntil: null }, overrideAccess: true })
  return { ok: true, doc }
}

// ---------- reset hasła / zaproszenie ----------

const tokenHash = (token: string) => crypto.createHash('sha256').update(`puls:reset:${token}`).digest('hex')

/** Jednorazowy link do ustawienia hasła (24 h). W bazie tylko skrót tokenu. */
export async function createResetToken(payload: Payload, id: number): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url')
  await payload.update({
    collection: 'puls-accounts',
    id,
    data: { resetHash: tokenHash(token), resetExpires: new Date(Date.now() + RESET_HOURS * 3600_000).toISOString() },
    overrideAccess: true,
  })
  return token
}

/** Ustawia hasło z linku; unieważnia wszystkie poprzednie sesje. */
export async function resetPassword(payload: Payload, token: string, password: string): Promise<PulsAccountDoc | null> {
  if (!token) return null
  const res = await payload.find({ collection: 'puls-accounts', where: { resetHash: { equals: tokenHash(token) } }, limit: 1, depth: 0, overrideAccess: true })
  const doc = res.docs[0] as PulsAccountDoc | undefined
  if (!doc || !doc.resetExpires || new Date(doc.resetExpires).getTime() < Date.now()) return null
  const { hash, salt } = await hashPassword(password)
  return (await payload.update({
    collection: 'puls-accounts',
    id: doc.id,
    data: { hash, salt, resetHash: null, resetExpires: null, failedLogins: 0, lockUntil: null, sessionVersion: Number(doc.sessionVersion ?? 1) + 1 },
    overrideAccess: true,
  })) as unknown as PulsAccountDoc
}

/** Nowe konto bez hasła (osoba ustawia je z linku). */
export async function createAccount(payload: Payload, email: string, name: string): Promise<PulsAccountDoc> {
  const { hash, salt } = await hashPassword(crypto.randomBytes(32).toString('base64url'))
  return (await payload.create({ collection: 'puls-accounts', data: { email: email.trim().toLowerCase(), name: name || undefined, hash, salt }, overrideAccess: true })) as unknown as PulsAccountDoc
}
