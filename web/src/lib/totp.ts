import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * Kody jednorazowe TOTP (RFC 6238) zgodne z Google Authenticator, Microsoft Authenticator,
 * 1Password, Authy itd.: SHA-1, 6 cyfr, okno 30 s.
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export const STEP_SECONDS = 30
export const DIGITS = 6

export function base32Encode(buf: Buffer): string {
  let bits = 0
  let value = 0
  let out = ''
  for (const byte of buf) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31]
  return out
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '')
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const ch of clean) {
    value = (value << 5) | ALPHABET.indexOf(ch)
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

/** Nowy sekret: 160 bitów, jak zaleca RFC 4226. */
export const generateSecret = () => base32Encode(randomBytes(20))

export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS)

export function totpAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const hmac = createHmac('sha1', base32Decode(secret)).update(counter).digest()
  const offset = hmac[hmac.length - 1]! & 0x0f
  const bin = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS
  return String(bin).padStart(DIGITS, '0')
}

const safeEqual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

/**
 * Sprawdza kod z aplikacji. Akceptuje sąsiednie okna (±30 s na różnicę zegarów).
 * Zwraca numer okna, z którego pochodzi kod, albo null. Kodu z okna <= lastStep nie przyjmujemy
 * ponownie (ten sam kod nie zadziała drugi raz).
 */
export function verifyTotp(secret: string, code: string, opts: { lastStep?: number | null; now?: number } = {}): number | null {
  const digits = code.replace(/\s/g, '')
  if (!/^\d{6}$/.test(digits)) return null
  const now = currentStep(opts.now)
  for (const step of [now, now - 1, now + 1]) {
    if (opts.lastStep != null && step <= opts.lastStep) continue
    if (safeEqual(totpAt(secret, step), digits)) return step
  }
  return null
}

export function otpauthUri(secret: string, account: string, issuer = 'Mobilny Interes'): string {
  const label = encodeURIComponent(`${issuer}:${account}`)
  const params = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: String(DIGITS), period: String(STEP_SECONDS) })
  return `otpauth://totp/${label}?${params.toString()}`
}

// --- kody zapasowe ---
const BACKUP_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789' // bez znaków łatwych do pomylenia

export const normalizeBackupCode = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, '')

export const hashBackupCode = (code: string) => createHash('sha256').update(`mi-2fa-backup:${normalizeBackupCode(code)}`).digest('hex')

/** 10 kodów w formacie xxxxx-xxxxx; pokazujemy je raz, zapisujemy tylko skróty. */
export function generateBackupCodes(count = 10): string[] {
  return Array.from({ length: count }, () => {
    const bytes = randomBytes(10)
    const chars = [...bytes].map((b) => BACKUP_ALPHABET[b % BACKUP_ALPHABET.length]).join('')
    return `${chars.slice(0, 5)}-${chars.slice(5)}`
  })
}
