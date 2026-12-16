import type { Payload } from 'payload'
import { getPayload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { ensureOwner, ownerEmails } from '@/lib/owner'
import { hasRole, isSuperAdmin } from '@/access/roles'

let payload: Payload
const email = 'owner@test.local'
const logged: string[] = []

const linkToken = () => logged.at(-1)?.split('/admin/reset/')[1]

beforeAll(async () => {
  payload = await getPayload({ config })
  await payload.delete({ collection: 'users', where: { email: { equals: email } }, overrideAccess: true })
  const info = payload.logger.info.bind(payload.logger)
  payload.logger.info = ((msg: unknown, ...rest: unknown[]) => {
    if (typeof msg === 'string' && msg.includes('OWNER SETUP LINK')) logged.push(msg)
    return (info as (...a: unknown[]) => void)(msg, ...rest)
  }) as typeof payload.logger.info
  process.env.OWNER_EMAIL = email
})

afterAll(async () => {
  delete process.env.OWNER_EMAIL
  delete process.env.OWNER_RESET
  await payload.delete({ collection: 'users', where: { email: { equals: email } }, overrideAccess: true })
})

describe('owner provisioning', () => {
  it('creates the owner with all staff roles and logs a setup link', async () => {
    await ensureOwner(payload)
    const { docs } = await payload.find({ collection: 'users', where: { email: { equals: email } }, overrideAccess: true })
    expect(docs[0].roles).toEqual(['superadmin', 'admin', 'moderator', 'editor'])
    expect(linkToken()).toBeTruthy()
  })

  it('keeps the same valid link across restarts when OWNER_RESET is on', async () => {
    const first = linkToken()
    process.env.OWNER_RESET = 'true'
    await ensureOwner(payload)
    await ensureOwner(payload)
    expect(logged).toHaveLength(3)
    expect(linkToken()).toBe(first)
  })

  it('the link sets a password once', async () => {
    const token = linkToken()!
    await payload.resetPassword({ collection: 'users', data: { token, password: 'a-new-password-123' }, overrideAccess: true })
    const login = await payload.login({ collection: 'users', data: { email, password: 'a-new-password-123' } })
    expect(login.user?.email).toBe(email)
    await expect(
      payload.resetPassword({ collection: 'users', data: { token, password: 'another-password-123' }, overrideAccess: true }),
    ).rejects.toThrow()
  })

  it('issues a fresh link after the old one was used', async () => {
    const used = linkToken()
    await ensureOwner(payload)
    expect(linkToken()).toBeTruthy()
    expect(linkToken()).not.toBe(used)
  })
})

describe('second owner', () => {
  const second = 'owner2@test.local'
  afterAll(async () => {
    process.env.OWNER_EMAIL = email
    await payload.delete({ collection: 'users', where: { email: { equals: second } }, overrideAccess: true })
  })

  it('reads several owner addresses from OWNER_EMAIL', () => {
    expect(ownerEmails({ OWNER_EMAIL: ' A@x.pl, b@y.com ;nie-mail ' } as unknown as NodeJS.ProcessEnv)).toEqual(['a@x.pl', 'b@y.com'])
  })

  it('creates a protected second owner who must turn on two-step verification first', async () => {
    process.env.OWNER_EMAIL = `${email},${second}`
    await ensureOwner(payload)
    const [owner] = (await payload.find({ collection: 'users', where: { email: { equals: email } }, overrideAccess: true })).docs
    const [other] = (await payload.find({ collection: 'users', where: { email: { equals: second } }, overrideAccess: true, showHiddenFields: true })).docs
    expect(other.roles).toEqual(['superadmin', 'admin', 'moderator', 'editor'])
    expect(other.twoFactorRequired).toBe(true)
    expect(owner.twoFactorRequired).toBeFalsy()
    // Bez włączonego kodu żadnych uprawnień zespołu
    const asOther = { ...other, collection: 'users' as const }
    expect(hasRole(asOther, 'admin')).toBe(false)
    expect(isSuperAdmin(asOther)).toBe(false)
    expect(hasRole({ ...asOther, twoFactorRequired: false }, 'admin')).toBe(true)
    // Ktoś odebrał role: przy starcie wracają
    await payload.update({ collection: 'users', id: other.id, data: { roles: ['buyer'] }, overrideAccess: true, context: { trusted: true } })
    await ensureOwner(payload)
    const again = await payload.findByID({ collection: 'users', id: other.id, overrideAccess: true })
    expect(again.roles).toEqual(expect.arrayContaining(['superadmin', 'admin']))
  })
})
