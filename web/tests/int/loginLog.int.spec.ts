import type { Payload } from 'payload'
import { getPayload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { clientMeta, maskIp, parseUserAgent, purgeOldLoginEvents, recordFailedLogin, recordLogin } from '@/lib/loginLog'
import { loadStats, loginSummary } from '@/lib/stats'

const headers = (h: Record<string, string>) => new Headers(h)
const EMAIL = 'loginlog-test@example.com'

describe('historia logowań: dane klienta', () => {
  it('skraca adres IP (RODO)', () => {
    expect(maskIp('83.21.104.77')).toBe('83.21.104.0')
    expect(maskIp('2a02:a311:1234:5678:9abc::1')).toBe('2a02:a311:1234::')
    expect(maskIp('')).toBe('')
  })
  it('rozpoznaje przeglądarkę, system i urządzenie', () => {
    expect(parseUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')).toEqual({ browser: 'Safari 17', os: 'iOS 17', device: 'mobile' })
    expect(parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0')).toEqual({ browser: 'Edge 131', os: 'Windows', device: 'desktop' })
    expect(parseUserAgent('Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36').device).toBe('tablet')
    expect(parseUserAgent('curl/8.5.0').device).toBe('bot')
  })
  it('nie zapisuje pełnego adresu, tylko skrót i wersję skróconą', () => {
    const m = clientMeta(headers({ 'x-forwarded-for': '83.21.104.77, 10.0.0.1', 'user-agent': 'curl/8' }))
    expect(m.ipMasked).toBe('83.21.104.0')
    expect(m.ipHash).toMatch(/^[0-9a-f]{16}$/)
    expect(JSON.stringify(m)).not.toContain('83.21.104.77')
  })
})

describe('historia logowań: zapis, nowe urządzenie, retencja, statystyki', () => {
  let payload: Payload
  let userId: number
  beforeAll(async () => {
    payload = await getPayload({ config })
    await payload.delete({ collection: 'login-events', where: { email: { equals: EMAIL } }, overrideAccess: true })
    await payload.delete({ collection: 'users', where: { email: { equals: EMAIL } }, overrideAccess: true })
    const u = await payload.create({ collection: 'users', overrideAccess: true, context: { skipEmail: true, publicSignup: true }, data: { email: EMAIL, password: 'Haslo-testowe-1', roles: ['buyer'] } })
    userId = u.id
  })
  afterAll(async () => {
    await payload.delete({ collection: 'login-events', where: { email: { equals: EMAIL } }, overrideAccess: true })
    await payload.delete({ collection: 'users', where: { email: { equals: EMAIL } }, overrideAccess: true })
  })

  it('oznacza drugie urządzenie jako nowe, pierwsze i powtórne nie', async () => {
    const pc = clientMeta(headers({ 'x-forwarded-for': '83.21.104.77', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36' }))
    const phone = clientMeta(headers({ 'x-forwarded-for': '91.1.1.1', 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile Safari/604.1' }))
    await recordLogin(payload, { outcome: 'success', source: 'site', email: EMAIL, userId, meta: pc })
    await recordLogin(payload, { outcome: 'success', source: 'site', email: EMAIL, userId, meta: pc })
    await recordLogin(payload, { outcome: 'success', source: 'site', email: EMAIL, userId, meta: phone })
    const res = await payload.find({ collection: 'login-events', where: { user: { equals: userId } }, sort: 'createdAt', overrideAccess: true })
    expect(res.docs.map((d) => d.newDevice)).toEqual([false, false, true])
  })

  it('rozróżnia złe hasło i nieznany adres', async () => {
    await recordFailedLogin(payload, { email: EMAIL.toUpperCase(), source: 'panel' })
    const failed = await payload.find({ collection: 'login-events', where: { and: [{ email: { equals: EMAIL } }, { outcome: { equals: 'failed' } }] }, overrideAccess: true })
    expect(failed.docs[0]?.user).toBeTruthy()
    await recordFailedLogin(payload, { email: 'nie-ma-takiego@example.com', source: 'panel' })
    const unknown = await payload.find({ collection: 'login-events', where: { email: { equals: 'nie-ma-takiego@example.com' } }, overrideAccess: true })
    expect(unknown.docs[0]?.outcome).toBe('unknown_email')
    await payload.delete({ collection: 'login-events', where: { email: { equals: 'nie-ma-takiego@example.com' } }, overrideAccess: true })
  })

  it('logowanie przez API zapisuje wpis bez blokowania logowania', async () => {
    const res = await payload.login({ collection: 'users', data: { email: EMAIL, password: 'Haslo-testowe-1' }, context: { loginSource: 'site' } })
    expect(res.token).toBeTruthy()
    await new Promise((r) => setTimeout(r, 500))
    const c = await payload.count({ collection: 'login-events', where: { and: [{ user: { equals: userId } }, { outcome: { equals: 'success' } }] }, overrideAccess: true })
    expect(c.totalDocs).toBe(4)
  })

  it('usuwa wpisy starsze niż 90 dni', async () => {
    const old = await payload.create({ collection: 'login-events', overrideAccess: true, data: { outcome: 'success', email: EMAIL, user: userId } })
    await payload.db.drizzle.execute(`UPDATE login_events SET created_at = now() - interval '91 days' WHERE id = ${Number(old.id)}`)
    await purgeOldLoginEvents(payload)
    const left = await payload.count({ collection: 'login-events', where: { id: { equals: old.id } }, overrideAccess: true })
    expect(left.totalDocs).toBe(0)
  })

  it('liczy statystyki dzień po dniu', async () => {
    const stats = await loadStats(payload, 7)
    const logins = stats.find((s) => s.key === 'logins')!
    expect(logins.days).toHaveLength(7)
    expect(logins.total).toBeGreaterThanOrEqual(4)
    expect(stats.find((s) => s.key === 'activeUsers')!.total).toBeGreaterThanOrEqual(1)
    const sum = await loginSummary(payload, 24)
    expect(sum.ok).toBeGreaterThanOrEqual(4)
    expect(sum.fresh).toBeGreaterThanOrEqual(1)
  })

  it('tylko administrator widzi historię logowań', async () => {
    const buyer = await payload.findByID({ collection: 'users', id: userId, overrideAccess: true })
    await expect(payload.find({ collection: 'login-events', overrideAccess: false, user: { ...buyer, collection: 'users' } })).rejects.toThrow()
  })
})
