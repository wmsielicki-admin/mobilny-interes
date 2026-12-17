import crypto from 'node:crypto'

/**
 * Szyfrowanie tokenu API (AES-256-GCM) kluczem wyprowadzonym z sekretu aplikacji.
 * Token nie jest nigdzie wyświetlany: panel pokazuje tylko, że jest zapisany, i 4 ostatnie znaki.
 */
const key = (secret: string) => crypto.createHash('sha256').update(`puls:saldeo:${secret}`).digest()

export function encryptSecret(plain: string, secret: string): string {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', key(secret), iv)
  const data = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), data.toString('base64url')].join('.')
}

export function decryptSecret(box: string, secret: string): string | null {
  try {
    const [v, iv, tag, data] = box.split('.')
    if (v !== 'v1') return null
    const d = crypto.createDecipheriv('aes-256-gcm', key(secret), Buffer.from(iv, 'base64url'))
    d.setAuthTag(Buffer.from(tag, 'base64url'))
    return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8')
  } catch {
    return null
  }
}

export type SaldeoStored = { username?: string; companyId?: string; token?: string; tokenEnd?: string; savedAt?: string }
/** Co wolno pokazać w przeglądarce: bez tokenu. */
export type SaldeoPublic = { username: string; companyId: string; hasToken: boolean; tokenEnd: string; savedAt: string | null }

export function saldeoPublic(raw: unknown): SaldeoPublic {
  const s = (raw && typeof raw === 'object' ? raw : {}) as SaldeoStored
  return { username: s.username ?? '', companyId: s.companyId ?? '', hasToken: Boolean(s.token), tokenEnd: s.tokenEnd ?? '', savedAt: s.savedAt ?? null }
}

export type KsefStored = { nip?: string; token?: string; tokenEnd?: string; savedAt?: string }
export type KsefPublic = { nip: string; hasToken: boolean; tokenEnd: string; savedAt: string | null }

export function ksefPublic(raw: unknown): KsefPublic {
  const s = (raw && typeof raw === 'object' ? raw : {}) as KsefStored
  return { nip: s.nip ?? '', hasToken: Boolean(s.token), tokenEnd: s.tokenEnd ?? '', savedAt: s.savedAt ?? null }
}
