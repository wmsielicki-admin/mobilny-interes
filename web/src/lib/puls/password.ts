import crypto from 'node:crypto'
import type { Payload } from 'payload'

/** Hasła kont Pulsu: PBKDF2-SHA256 w formacie Payload (przeniesione hasła działają bez zmian). */

const PBKDF2 = { prefix: 'pbkdf2-sha256-v1:', iterations: 600000, keyLength: 32 }
const LEGACY: Record<string, { iterations: number; keyLength: number }> = {
  'pbkdf2-sha256-100k-v1:': { iterations: 100000, keyLength: 32 },
  'pbkdf2-sha256-v1:': { iterations: 600000, keyLength: 32 },
}

const pbkdf2 = (password: string, salt: string, iterations: number, keyLength: number) =>
  new Promise<Buffer>((resolve, reject) => crypto.pbkdf2(password, salt, iterations, keyLength, 'sha256', (e, k) => (e ? reject(e) : resolve(k))))

export async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  const salt = crypto.randomBytes(32).toString('hex')
  const key = await pbkdf2(password, salt, PBKDF2.iterations, PBKDF2.keyLength)
  return { hash: PBKDF2.prefix + key.toString('hex'), salt }
}

/** Sprawdza hasło: format Pulsu i oba formaty Payload (także stary, 25 000 iteracji, klucz 512 B). */
export async function checkPassword(doc: { hash?: string | null; salt?: string | null }, password: string): Promise<boolean> {
  if (!doc.hash || !doc.salt || !password) return false
  let stored = doc.hash
  let p = { iterations: 25000, keyLength: 512 }
  for (const [prefix, opts] of Object.entries(LEGACY)) {
    if (stored.startsWith(prefix)) {
      stored = stored.slice(prefix.length)
      p = opts
    }
  }
  const key = await pbkdf2(password, doc.salt, p.iterations, p.keyLength).catch(() => null)
  const want = Buffer.from(stored, 'hex')
  return Boolean(key && want.length === key.length && crypto.timingSafeEqual(key, want))
}


/**
 * Pierwszy superadministrator Pulsu na pustej bazie: PULS_ADMIN_EMAIL w zmiennych serwera.
 * Gdy nie ma jeszcze żadnego superadministratora, zakładamy konto i wypisujemy do logów
 * jednorazowy link do ustawienia hasła („PULS SETUP LINK”, 24 h).
 */
export async function ensurePulsAdmin(payload: Payload, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const email = env.PULS_ADMIN_EMAIL?.trim().toLowerCase()
  if (!email) return
  const admins = await payload.count({ collection: 'puls-accounts', where: { superadmin: { equals: true } }, overrideAccess: true })
  if (admins.totalDocs > 0) return
  const found = await payload.find({ collection: 'puls-accounts', where: { email: { equals: email } }, limit: 1, depth: 0, overrideAccess: true })
  const token = crypto.randomBytes(32).toString('base64url')
  const data = {
    superadmin: true,
    resetHash: crypto.createHash('sha256').update(`puls:reset:${token}`).digest('hex'),
    resetExpires: new Date(Date.now() + 24 * 3600_000).toISOString(),
  }
  if (found.docs[0]) await payload.update({ collection: 'puls-accounts', id: found.docs[0].id, data, overrideAccess: true })
  else await payload.create({ collection: 'puls-accounts', data: { email, ...(await hashPassword(crypto.randomBytes(32).toString('base64url'))), ...data }, overrideAccess: true })
  const base = (env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000').replace(/\/$/, '')
  payload.logger.info(`PULS SETUP LINK (superadministrator Pulsu ${email}, 24 h): ${base}/puls/ustaw-haslo?token=${token}`)
}
