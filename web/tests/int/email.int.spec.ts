import type { Payload } from 'payload'
import { getPayload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { COMPANY_MARK, emailLayout, flushEmails, fromAddress, resetCompanyCache, smtpSettings } from '@/lib/email'
import { confirmEmailToken } from '@/lib/verifyEmailServer'

type Sent = { to: string | string[]; subject: string; html: string; text: string; replyTo?: string }

let payload: Payload
let sent: Sent[] = []
const buyer = 'kupujacy@test.local'
const team = 'zespol@test.local'

beforeAll(async () => {
  payload = await getPayload({ config })
  // Wysyłka „włączona”, ale zamiast serwera SMTP zbieramy wiadomości w tablicy
  process.env.RESEND_API_KEY = 're_test'
  const capture = (async (msg: Sent) => {
    sent.push(msg)
  }) as never
  payload.sendEmail = capture
  ;(payload.email as { sendEmail: unknown }).sendEmail = capture
  await payload.updateGlobal({ slug: 'site-settings', data: { notificationEmails: [team] }, overrideAccess: true })
})

beforeEach(() => {
  sent = []
})

afterAll(async () => {
  delete process.env.RESEND_API_KEY
  await payload.updateGlobal({ slug: 'site-settings', data: { notificationEmails: [] }, overrideAccess: true })
  await payload.delete({ collection: 'inquiries', where: { email: { equals: buyer } }, overrideAccess: true })
  await payload.delete({ collection: 'contacts', where: { email: { equals: buyer } }, overrideAccess: true })
  await payload.delete({ collection: 'users', where: { email: { like: '@test.local' } }, overrideAccess: true })
})

describe('email settings', () => {
  it('Resend key alone is enough', () => {
    expect(smtpSettings({ RESEND_API_KEY: ' re_123 ' } as never)).toEqual({ host: 'smtp.resend.com', port: 465, user: 'resend', pass: 're_123' })
  })
  it('falls back to a plain SMTP mailbox and sends as that mailbox', () => {
    const env = { SMTP_HOST: 'smtp.hostinger.com', SMTP_USER: 'kontakt@mobilny-interes.com', SMTP_PASS: 'x' } as never
    expect(smtpSettings(env)?.port).toBe(465)
    expect(fromAddress(env)).toEqual({ name: 'Mobilny Interes', address: 'kontakt@mobilny-interes.com' })
  })
  it('is off without settings', () => {
    expect(smtpSettings({} as never)).toBeNull()
  })
  it('parses a named sender', () => {
    expect(fromAddress({ EMAIL_FROM: 'Mobilny Interes <powiadomienia@mobilny-interes.com>' } as never)).toEqual({
      name: 'Mobilny Interes',
      address: 'powiadomienia@mobilny-interes.com',
    })
  })
  it('shows the MI logo from the site, with a text fallback', () => {
    const html = emailLayout({ title: 'T', paragraphs: [] })
    expect(html).toMatch(/<img src="https?:\/\/[^"]+\/mi\/brand\/logo\.png"/)
    expect(html).toContain('alt="Mobilny Interes"')
  })
  it('escapes user text in the template', () => {
    const html = emailLayout({ title: 'T', paragraphs: ['<script>alert(1)</script>'] })
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
  })
})

describe('emails sent by the platform', () => {
  it('a slow mail server does not hold up the form', async () => {
    const slow = payload.sendEmail
    payload.sendEmail = (async (msg: Sent) => {
      await new Promise((r) => setTimeout(r, 1500))
      sent.push(msg)
    }) as never
    const t0 = Date.now()
    await payload.create({
      collection: 'inquiries',
      overrideAccess: false,
      context: { publicForm: true },
      data: { type: 'general', name: 'Wolny Serwer', email: buyer, message: 'test' },
    })
    expect(Date.now() - t0).toBeLessThan(1000)
    expect(sent).toHaveLength(0)
    await flushEmails()
    expect(sent).toHaveLength(2)
    payload.sendEmail = slow
  })

  it('a public inquiry notifies the team and confirms to the sender', async () => {
    await payload.create({
      collection: 'inquiries',
      overrideAccess: false,
      context: { locale: 'pl', publicForm: true },
      data: { type: 'general', name: 'Jan Test', email: buyer, message: 'Dzień dobry <b>test</b>' },
    })
    // Maile idą w tle: zapis nie czeka na serwer pocztowy
    await flushEmails()
    const toTeam = sent.find((m) => [m.to].flat().includes(team))
    const toBuyer = sent.find((m) => m.to === buyer)
    expect(toTeam?.subject).toContain('Nowe zapytanie: Jan Test')
    expect(toTeam?.replyTo).toBe(buyer)
    expect(toTeam?.html).toContain('/admin/collections/inquiries/')
    expect(toTeam?.html).not.toContain('<b>test</b>')
    expect(toBuyer?.subject).toBe('Otrzymaliśmy Twoje zapytanie')
  })

  it('forgot password sends a link to the reset page in the right language', async () => {
    const email = 'reset@test.local'
    await payload.create({ collection: 'users', data: { email, password: 'old-password-123', roles: ['buyer'] }, overrideAccess: true })
    await payload.forgotPassword({ collection: 'users', data: { email }, overrideAccess: true, context: { locale: 'en' } })
    const msg = sent.find((m) => m.to === email)
    expect(msg?.subject).toBe('Set a new password')
    const token = msg?.html.match(/\/en\/reset-password\?token=([A-Za-z0-9]+)/)?.[1]
    expect(token).toBeTruthy()
    await payload.resetPassword({ collection: 'users', data: { token: token!, password: 'new-password-123' }, overrideAccess: true })
    const login = await payload.login({ collection: 'users', data: { email, password: 'new-password-123' } })
    expect(login.user?.email).toBe(email)
  })

  it('a listing sent to moderation by a user notifies the team', async () => {
    const seller = await payload.create({ collection: 'users', data: { email: 'seller@test.local', password: 'seller-password-1', roles: ['seller'] }, overrideAccess: true })
    const listing = await payload.create({
      collection: 'listings',
      user: { ...seller, collection: 'users' } as never,
      overrideAccess: true,
      data: { title: 'Piekarnia testowa', country: 'PT', industry: 'retail' } as never,
    })
    await flushEmails()
    expect(sent.some((m) => m.subject.includes('do moderacji: Piekarnia testowa'))).toBe(true)
    await payload.delete({ collection: 'listings', id: listing.id, overrideAccess: true })
  })

  it('every email has the company details in the footer and a text version', async () => {
    await payload.updateGlobal({ slug: 'company-details', data: { legalName: 'Testowa Firma Sp. z o.o.', taxId: 'PL1234567890' } as never, overrideAccess: true })
    resetCompanyCache()
    await payload.create({ collection: 'users', data: { email: 'stopka@test.local', password: 'stopka-haslo-123', roles: ['buyer'] }, overrideAccess: true })
    await payload.forgotPassword({ collection: 'users', data: { email: 'stopka@test.local' }, overrideAccess: true })
    await payload.create({ collection: 'inquiries', overrideAccess: true, context: { locale: 'pl', publicForm: true }, data: { type: 'general', name: 'Jan Stopka', email: buyer, message: 'Pytanie' } })
    await flushEmails()
    expect(sent.map((m) => m.subject).sort()).toEqual(['Nowe zapytanie: Jan Stopka', 'Otrzymaliśmy Twoje zapytanie', 'Ustaw nowe hasło'])
    for (const m of sent) {
      expect(m.html).toContain('Testowa Firma Sp. z o.o.')
      expect(m.html).not.toContain(COMPANY_MARK)
      if (m.text) expect(m.text).toContain('VAT/NIP: PL1234567890')
    }
    expect(sent.filter((m) => m.text).length).toBeGreaterThanOrEqual(2)
    await payload.updateGlobal({ slug: 'company-details', data: { legalName: null, taxId: null } as never, overrideAccess: true })
    resetCompanyCache()
  })
})

describe('account emails', () => {
  it('registration sends a welcome email with a working confirmation link', async () => {
    const email = 'nowy@test.local'
    const user = await payload.create({ collection: 'users', overrideAccess: true, context: { publicSignup: true, locale: 'pl' }, data: { email, password: 'haslo-nowe-123', roles: ['buyer'] } })
    expect(user.emailVerified).toBe(false)
    await flushEmails()
    const msg = sent.find((m) => m.to === email)
    expect(msg?.subject).toBe('Witamy w Mobilny Interes')
    expect(msg?.text).toContain('/verify-email?token=')
    const token = msg!.html.match(/verify-email\?token=([\w-]+)/)![1]
    expect(await confirmEmailToken('zly-token-zly-token-zly-token')).toBe(false)
    expect(await confirmEmailToken(token)).toBe(true)
    const after = await payload.findByID({ collection: 'users', id: user.id, overrideAccess: true })
    expect(after.emailVerified).toBe(true)
    // Skrót tokenu nie wychodzi przez API
    expect((after as unknown as Record<string, unknown>).emailVerifyHash).toBeUndefined()
  })

  it('a user cannot mark their own email as confirmed', async () => {
    const u = await payload.create({ collection: 'users', overrideAccess: true, context: { publicSignup: true }, data: { email: 'oszust@test.local', password: 'haslo-oszust-123', roles: ['buyer'] } })
    await payload.update({ collection: 'users', id: u.id, data: { emailVerified: true }, user: { ...u, collection: 'users' } as never, overrideAccess: false })
    expect((await payload.findByID({ collection: 'users', id: u.id, overrideAccess: true })).emailVerified).toBe(false)
  })

  it('changing the password or the email sends security notices', async () => {
    const u = await payload.create({ collection: 'users', overrideAccess: true, data: { email: 'zmiana@test.local', password: 'haslo-zmiana-123', roles: ['buyer'], preferredLanguage: 'pl' } })
    sent = []
    const asUser = { ...u, collection: 'users' } as never
    await payload.update({ collection: 'users', id: u.id, data: { password: 'nowe-haslo-456' }, user: asUser, overrideAccess: false })
    await flushEmails()
    expect(sent.find((m) => m.to === 'zmiana@test.local')?.subject).toBe('Hasło zostało zmienione')
    sent = []
    await payload.update({ collection: 'users', id: u.id, data: { email: 'zmiana2@test.local' }, user: asUser, overrideAccess: false })
    await flushEmails()
    expect(sent.find((m) => m.to === 'zmiana@test.local')?.subject).toBe('Adres e-mail konta został zmieniony')
    expect(sent.find((m) => m.to === 'zmiana@test.local')?.text).toContain('z***@test.local')
    expect(sent.find((m) => m.to === 'zmiana2@test.local')?.subject).toBe('Potwierdź nowy adres e-mail')
    expect((await payload.findByID({ collection: 'users', id: u.id, overrideAccess: true })).emailVerified).toBe(false)
  })

  it('the seller hears when the listing is published or needs changes', async () => {
    const seller = await payload.create({ collection: 'users', data: { email: 'sprzedawca@test.local', password: 'seller-password-2', roles: ['seller'], preferredLanguage: 'pl' }, overrideAccess: true })
    const mod = await payload.create({ collection: 'users', data: { email: 'moderator@test.local', password: 'moder-password-2', roles: ['moderator'] }, overrideAccess: true, context: { trusted: true } })
    const asMod = { ...mod, collection: 'users' } as never
    const listing = await payload.create({
      collection: 'listings',
      user: { ...seller, collection: 'users' } as never,
      overrideAccess: true,
      data: { title: 'Kwiaciarnia testowa', country: 'PT', industry: 'retail' } as never,
    })
    await flushEmails()
    expect(sent.find((m) => m.to === 'sprzedawca@test.local')?.subject).toBe('Otrzymaliśmy Twoje ogłoszenie: Kwiaciarnia testowa')
    sent = []
    await payload.update({ collection: 'listings', id: listing.id, user: asMod, overrideAccess: true, data: { status: 'rejected', rejectionReason: 'incomplete', sellerMessage: 'Dodaj zdjęcia wnętrza.', moderationNote: 'wewnętrzne' } as never })
    await flushEmails()
    const rejected = sent.find((m) => m.to === 'sprzedawca@test.local')
    expect(rejected?.subject).toBe('Ogłoszenie wymaga poprawek: Kwiaciarnia testowa')
    expect(rejected?.text).toContain('Dodaj zdjęcia wnętrza.')
    expect(rejected?.text).not.toContain('wewnętrzne')
    sent = []
    await payload.update({ collection: 'listings', id: listing.id, user: asMod, overrideAccess: true, data: { status: 'published' } as never })
    await flushEmails()
    expect(sent.find((m) => m.to === 'sprzedawca@test.local')?.subject).toBe('Twoje ogłoszenie jest online: Kwiaciarnia testowa')
    await payload.delete({ collection: 'listings', id: listing.id, overrideAccess: true })
  })
})
