import { describe, expect, it } from 'vitest'

import { hasRole, isStaffUser, isSuperAdmin, twoFactorPending } from '@/access/roles'
import {
  base32Encode,
  generateBackupCodes,
  generateSecret,
  hashBackupCode,
  otpauthUri,
  totpAt,
  verifyTotp,
} from '@/lib/totp'

// Wektor testowy z RFC 6238 (SHA-1, sekret „12345678901234567890”)
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'))

describe('TOTP', () => {
  it('liczy kody zgodnie z RFC 6238', () => {
    expect(RFC_SECRET).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ')
    expect(totpAt(RFC_SECRET, Math.floor(59 / 30))).toBe('287082')
    expect(totpAt(RFC_SECRET, Math.floor(1111111109 / 30))).toBe('081804')
    expect(totpAt(RFC_SECRET, Math.floor(1234567890 / 30))).toBe('005924')
  })

  it('przyjmuje kod z bieżącego i sąsiedniego okna, odrzuca stare i powtórzone', () => {
    const secret = generateSecret()
    const now = 1_800_000_000_000
    const step = Math.floor(now / 30_000)
    expect(verifyTotp(secret, totpAt(secret, step), { now })).toBe(step)
    expect(verifyTotp(secret, totpAt(secret, step - 1), { now })).toBe(step - 1)
    expect(verifyTotp(secret, totpAt(secret, step - 3), { now })).toBeNull()
    // Ten sam kod drugi raz nie przejdzie
    expect(verifyTotp(secret, totpAt(secret, step), { now, lastStep: step })).toBeNull()
    expect(verifyTotp(secret, 'abcdef', { now })).toBeNull()
    expect(verifyTotp(secret, `${totpAt(secret, step).slice(0, 3)} ${totpAt(secret, step).slice(3)}`, { now })).toBe(step)
  })

  it('tworzy adres otpauth dla aplikacji', () => {
    const uri = otpauthUri('ABC', 'jan@firma.pl')
    expect(uri).toMatch(/^otpauth:\/\/totp\/Mobilny%20Interes%3Ajan%40firma\.pl\?/)
    expect(uri).toContain('secret=ABC')
    expect(uri).toContain('issuer=Mobilny+Interes')
  })

  it('generuje 10 różnych kodów zapasowych i porównuje je bez względu na zapis', () => {
    const codes = generateBackupCodes()
    expect(codes).toHaveLength(10)
    expect(new Set(codes).size).toBe(10)
    expect(codes[0]).toMatch(/^[a-z2-9]{5}-[a-z2-9]{5}$/)
    expect(hashBackupCode(codes[0]!.toUpperCase().replace('-', ' '))).toBe(hashBackupCode(codes[0]!))
  })
})

describe('uprawnienia przy włączonej weryfikacji dwuetapowej', () => {
  const admin = { id: 1, collection: 'users' as const, email: 'a@x.pl', roles: ['superadmin', 'admin'], twoFactorEnabled: true, _sid: 's1' }
  const future = Date.now() + 60_000

  it('bez potwierdzenia kodem konto nie ma żadnej roli zespołu', () => {
    const u = { ...admin, twoFactorSessions: [] }
    expect(twoFactorPending(u as never)).toBe(true)
    expect(hasRole(u as never, 'admin')).toBe(false)
    expect(isStaffUser(u as never)).toBe(false)
    expect(isSuperAdmin(u as never)).toBe(false)
  })

  it('potwierdzona sesja ma pełne uprawnienia, inna lub wygasła nie', () => {
    expect(isSuperAdmin({ ...admin, twoFactorSessions: [{ sid: 's1', exp: future }] } as never)).toBe(true)
    expect(isStaffUser({ ...admin, twoFactorSessions: [{ sid: 's2', exp: future }] } as never)).toBe(false)
    expect(isStaffUser({ ...admin, twoFactorSessions: [{ sid: 's1', exp: Date.now() - 1 }] } as never)).toBe(false)
    expect(isStaffUser({ ...admin, _sid: undefined, twoFactorSessions: [{ sid: 's1', exp: future }] } as never)).toBe(false)
  })

  it('konta bez weryfikacji dwuetapowej działają jak dotąd', () => {
    expect(isSuperAdmin({ ...admin, twoFactorEnabled: false } as never)).toBe(true)
  })
})
