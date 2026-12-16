import type { Payload } from 'payload'
import { getPayload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'

let payload: Payload
let admin: User
let seller: User
let otherSeller: User
let marketer: User
let listingId: number
let publicFirstRoles: string[] = []

const asUser = (u: User) => ({ ...u, collection: 'users' as const })

const wipe = async () => {
  for (const collection of ['reports', 'inquiries', 'invoices', 'expenses', 'campaigns', 'channels', 'contacts', 'listings', 'users'] as const) {
    await payload.delete({ collection, where: { id: { exists: true } }, overrideAccess: true })
  }
}

beforeAll(async () => {
  payload = await getPayload({ config })
  await wipe()
  // Rejestracja ze strony na pustej bazie nie daje ról zespołu
  const publicFirst = await payload.create({
    collection: 'users',
    overrideAccess: true,
    context: { publicSignup: true },
    data: { email: 'public-first@test.local', password: 'password123', roles: ['admin' as never] },
  })
  publicFirstRoles = publicFirst.roles ?? []
  await payload.delete({ collection: 'users', id: publicFirst.id, overrideAccess: true })
  // Pierwsze konto zostaje administratorem
  admin = await payload.create({ collection: 'users', data: { email: 'admin@test.local', password: 'password123' } })
  seller = await payload.create({ collection: 'users', data: { email: 'seller@test.local', password: 'password123', roles: ['seller'] } })
  otherSeller = await payload.create({ collection: 'users', data: { email: 'seller2@test.local', password: 'password123', roles: ['seller'] } })
  marketer = await payload.create({ collection: 'users', data: { email: 'mkt@test.local', password: 'password123', roles: ['marketing'] }, user: asUser(admin), overrideAccess: false })
})

afterAll(async () => {
  await wipe()
})

describe('users and roles', () => {
  it('never gives staff roles to a website signup, even on an empty database', () => {
    expect(publicFirstRoles).toEqual(['buyer'])
  })

  it('makes the very first account the platform owner', () => {
    expect(admin.roles).toEqual(['superadmin', 'admin', 'moderator', 'editor'])
  })

  it('lets only a super admin grant the super admin role', async () => {
    const plainAdmin = await payload.create({ collection: 'users', data: { email: 'plain-admin@test.local', password: 'password123', roles: ['admin'] }, user: asUser(admin), overrideAccess: false })
    expect(plainAdmin.roles).toEqual(['admin'])
    const attempt = await payload.create({ collection: 'users', data: { email: 'escalate@test.local', password: 'password123', roles: ['superadmin', 'editor'] }, user: asUser(plainAdmin), overrideAccess: false })
    expect(attempt.roles).toEqual(['editor'])
    const granted = await payload.update({ collection: 'users', id: attempt.id, data: { roles: ['superadmin'] }, user: asUser(admin), overrideAccess: false })
    expect(granted.roles).toEqual(['superadmin'])
  })

  it('lets a moderator approve listings', async () => {
    const mod = await payload.create({ collection: 'users', data: { email: 'mod@test.local', password: 'password123', roles: ['moderator'] }, user: asUser(admin), overrideAccess: false })
    const l = await payload.create({ collection: 'listings', data: { title: 'Mod test', industry: 'services', country: 'AT' } as never, user: asUser(seller), overrideAccess: false })
    const approved = await payload.update({ collection: 'listings', id: l.id, data: { status: 'published' }, user: asUser(mod), overrideAccess: false })
    expect(approved.status).toBe('published')
  })

  it('orders yearly results and uses the latest year as annual figures', async () => {
    const l = await payload.create({
      collection: 'listings',
      data: {
        title: 'History test',
        industry: 'services',
        country: 'PL',
        annualRevenue: 1,
        financialHistory: [
          { year: 2023, revenue: 100000, profit: 10000 },
          { year: 2025, revenue: 140000, profit: 21000 },
          { year: 2024, revenue: 120000 },
        ],
      } as never,
      user: asUser(seller),
      overrideAccess: false,
    })
    expect(l.financialHistory?.map((r) => r.year)).toEqual([2025, 2024, 2023])
    expect(l.annualRevenue).toBe(140000)
    expect(l.annualProfit).toBe(21000)
  })

  it('does not let public sign-up grant staff roles', async () => {
    const u = await payload.create({ collection: 'users', data: { email: 'sneaky@test.local', password: 'password123', roles: ['admin', 'finance'] }, context: { publicSignup: true }, overrideAccess: false })
    expect(u.roles).toEqual(['buyer'])
    expect(u.referralCode).toMatch(/^[A-Z0-9]{8}$/)
  })

  it('lets an admin grant staff roles', () => {
    expect(marketer.roles).toEqual(['marketing'])
  })

  it('does not let users escalate their own role', async () => {
    const updated = await payload.update({ collection: 'users', id: seller.id, data: { roles: ['admin'] }, user: asUser(seller), overrideAccess: false })
    expect(updated.roles).toEqual(['seller'])
  })

  it('hides other users from non-staff', async () => {
    const res = await payload.find({ collection: 'users', user: asUser(seller), overrideAccess: false })
    expect(res.docs.map((d) => d.id)).toEqual([seller.id])
  })
})

describe('listings', () => {
  it('forces seller-submitted listings into moderation', async () => {
    const l = await payload.create({
      collection: 'listings',
      data: { title: 'Test bakery', industry: 'hospitality', country: 'PT', status: 'published', featured: true },
      user: asUser(seller),
      overrideAccess: false,
    })
    listingId = l.id
    expect(l.status).toBe('pending')
    expect(l.featured).toBe(false)
    expect(typeof l.owner === 'object' ? l.owner?.id : l.owner).toBe(seller.id)
    expect(l.ref).toMatch(/^MI-/)
    expect(l.slug).toContain('test-bakery')
  })

  it('hides pending listings from the public and from other sellers', async () => {
    const anon = await payload.find({ collection: 'listings', overrideAccess: false })
    expect(anon.docs.find((d) => d.id === listingId)).toBeUndefined()
    const other = await payload.find({ collection: 'listings', user: asUser(otherSeller), overrideAccess: false })
    expect(other.docs.find((d) => d.id === listingId)).toBeUndefined()
    const own = await payload.find({ collection: 'listings', user: asUser(seller), overrideAccess: false })
    expect(own.docs.find((d) => d.id === listingId)).toBeDefined()
  })

  it('publishes when staff approves, and shows it publicly', async () => {
    const l = await payload.update({ collection: 'listings', id: listingId, data: { status: 'published' }, user: asUser(admin), overrideAccess: false })
    expect(l.status).toBe('published')
    expect(l.publishedAt).toBeTruthy()
    const anon = await payload.find({ collection: 'listings', overrideAccess: false })
    expect(anon.docs.find((d) => d.id === listingId)).toBeDefined()
  })

  it('sends an owner edit back to moderation', async () => {
    const l = await payload.update({ collection: 'listings', id: listingId, data: { title: 'Test bakery & café' }, user: asUser(seller), overrideAccess: false })
    expect(l.status).toBe('pending')
  })

  it('does not let another seller edit the listing', async () => {
    await expect(
      payload.update({ collection: 'listings', id: listingId, data: { title: 'Hijacked' }, user: asUser(otherSeller), overrideAccess: false }),
    ).rejects.toThrow()
  })

  it('never exposes the moderation note to the owner', async () => {
    await payload.update({ collection: 'listings', id: listingId, data: { moderationNote: 'internal' }, user: asUser(admin), overrideAccess: false })
    const l = await payload.findByID({ collection: 'listings', id: listingId, user: asUser(seller), overrideAccess: false })
    expect(l.moderationNote).toBeUndefined()
  })

  it('keeps contact details and the tax number private', async () => {
    await payload.update({
      collection: 'listings',
      id: listingId,
      data: { contactEmail: 'owner@test.local', contactPhone: '+48 600 000 000', registrationNumber: '5260250274', status: 'published' },
      user: asUser(admin),
      overrideAccess: false,
    })
    const anon = await payload.findByID({ collection: 'listings', id: listingId, overrideAccess: false })
    expect(anon.contactEmail).toBeUndefined()
    expect(anon.contactPhone).toBeUndefined()
    expect(anon.registrationNumber).toBeUndefined()
    const other = await payload.findByID({ collection: 'listings', id: listingId, user: asUser(otherSeller), overrideAccess: false })
    expect(other.registrationNumber).toBeUndefined()
    const own = await payload.findByID({ collection: 'listings', id: listingId, user: asUser(seller), overrideAccess: false })
    expect(own.registrationNumber).toBe('5260250274')
  })

  it('lets only staff mark a listing as verified', async () => {
    const bySeller = await payload.update({ collection: 'listings', id: listingId, data: { verified: true }, user: asUser(seller), overrideAccess: false })
    expect(bySeller.verified).toBeFalsy()
    const byAdmin = await payload.update({ collection: 'listings', id: listingId, data: { verified: true }, user: asUser(admin), overrideAccess: false })
    expect(byAdmin.verified).toBe(true)
    expect(byAdmin.verifiedAt).toBeTruthy()
  })

  it('computes a completeness score', async () => {
    const l = await payload.findByID({ collection: 'listings', id: listingId, overrideAccess: true })
    expect(typeof l.completeness).toBe('number')
    expect(l.completeness).toBeGreaterThan(0)
    expect(l.completeness).toBeLessThan(50)
  })

  it('flags a listing when someone reports it, and hides reports from the public', async () => {
    await payload.create({ collection: 'reports', data: { listing: listingId, reason: 'fake', message: 'test' }, context: { publicForm: true }, overrideAccess: false })
    const l = await payload.findByID({ collection: 'listings', id: listingId, user: asUser(admin), overrideAccess: false })
    expect(l.flags).toContain('reported')
    await expect(payload.find({ collection: 'reports', overrideAccess: false })).rejects.toThrow()
    const seen = await payload.findByID({ collection: 'listings', id: listingId, user: asUser(seller), overrideAccess: false })
    expect(seen.flags).toBeUndefined()
  })
})

describe('listing rules', () => {
  it('validates Polish NIP numbers and foreign registration numbers', async () => {
    const { isValidNip, isValidRegistration } = await import('@/lib/completeness')
    expect(isValidNip('526-025-02-74')).toBe(true)
    expect(isValidNip('PL5260250274')).toBe(true)
    expect(isValidNip('5260250275')).toBe(false)
    expect(isValidNip('123')).toBe(false)
    expect(isValidRegistration('HE 123456', 'CY')).toBe(true)
    expect(isValidRegistration('abc', 'DE')).toBe(false)
    expect(isValidRegistration('1234567890', 'PL')).toBe(false)
  })

  it('scores a complete listing at 100%', async () => {
    const { completenessOf } = await import('@/lib/completeness')
    expect(
      completenessOf({
        title: 'x', summary: 'x', description: 'x'.repeat(300), imageCount: 4, city: 'x', askingPrice: 1,
        financialHistory: [{ revenue: 1, profit: 1 }, { revenue: 1, profit: 1 }, { revenue: 1, profit: 1 }],
        employees: 2, employeeCostsMonthly: 1, rentMonthly: 1, yearFounded: 2000, legalForm: 'llc', dealType: 'shares',
        premisesType: 'leased', premisesArea: 50, equipment: 'x', customerBase: 'x', reasonForSale: 'other', handoverWeeks: 4,
        documents: ['tax', 'lease'],
      }),
    ).toBe(100)
    expect(completenessOf({})).toBe(0)
  })
})

describe('inquiries and CRM', () => {
  it('accepts public inquiries, resets status and creates a CRM contact', async () => {
    const i = await payload.create({
      collection: 'inquiries',
      data: { name: 'Ana Buyer', email: 'ana@test.local', message: 'Interested', listing: listingId, status: 'closed' },
      context: { publicForm: true },
      overrideAccess: false,
    })
    expect(i.status).toBe('new')
    const contacts = await payload.find({ collection: 'contacts', where: { email: { equals: 'ana@test.local' } }, overrideAccess: true })
    expect(contacts.docs).toHaveLength(1)
    expect(contacts.docs[0].lifecycle).toBe('lead')
  })

  it('does not duplicate a contact for a repeat inquiry', async () => {
    await payload.create({ collection: 'inquiries', data: { name: 'Ana Buyer', email: 'ana@test.local', message: 'Again' }, context: { publicForm: true }, overrideAccess: false })
    const contacts = await payload.find({ collection: 'contacts', where: { email: { equals: 'ana@test.local' } }, overrideAccess: true })
    expect(contacts.docs).toHaveLength(1)
  })

  it('saves spam with the spam status, without a CRM contact', async () => {
    const i = await payload.create({
      collection: 'inquiries',
      data: { name: 'Bot', email: 'bot@spam.local', message: 'SEO' },
      context: { publicForm: true, spam: true, skipEmail: true },
      overrideAccess: false,
    })
    expect(i.status).toBe('spam')
    const contacts = await payload.find({ collection: 'contacts', where: { email: { equals: 'bot@spam.local' } }, overrideAccess: true })
    expect(contacts.docs).toHaveLength(0)
  })

  it('refuses public creates that bypass the website forms (REST/GraphQL)', async () => {
    const anon = { overrideAccess: false } as const
    await expect(payload.create({ collection: 'inquiries', data: { name: 'x', email: 'x@x.pl', message: 'x' }, ...anon })).rejects.toThrow()
    await expect(payload.create({ collection: 'reports', data: { listing: listingId, reason: 'fake' }, ...anon })).rejects.toThrow()
    await expect(
      payload.create({ collection: 'buyer-leads', data: { name: 'x', email: 'x@x.pl' } as never, ...anon }),
    ).rejects.toThrow()
    await expect(payload.create({ collection: 'users', data: { email: 'api-signup@test.local', password: 'password123' }, ...anon })).rejects.toThrow()
  })

  it('lets the listing owner see inquiries for their listing, but not others', async () => {
    const own = await payload.find({ collection: 'inquiries', user: asUser(seller), overrideAccess: false })
    expect(own.docs.length).toBeGreaterThan(0)
    const other = await payload.find({ collection: 'inquiries', user: asUser(otherSeller), overrideAccess: false })
    expect(other.docs).toHaveLength(0)
    await expect(payload.find({ collection: 'contacts', user: asUser(seller), overrideAccess: false })).rejects.toThrow()
  })
})

describe('staff roles see only their part of the panel', () => {
  it('limits personal data and finance by role', async () => {
    const editor = await payload.create({ collection: 'users', data: { email: 'editor-scope@test.local', password: 'password123', roles: ['editor'] }, user: asUser(admin), overrideAccess: false })
    const finance = await payload.create({ collection: 'users', data: { email: 'finance-scope@test.local', password: 'password123', roles: ['finance'] }, user: asUser(admin), overrideAccess: false })
    const moderator = await payload.create({ collection: 'users', data: { email: 'mod-scope@test.local', password: 'password123', roles: ['moderator'] }, user: asUser(admin), overrideAccess: false })
    const count = async (u: User, collection: 'users' | 'inquiries' | 'contacts' | 'reports' | 'documents' | 'buyer-leads') =>
      (await payload.find({ collection, user: asUser(u), overrideAccess: false, limit: 100 })).totalDocs
    // Redaktor widzi tylko własne konto, bez zapytań, kontaktów i zgłoszeń
    expect(await count(editor, 'users')).toBe(1)
    await expect(payload.find({ collection: 'contacts', user: asUser(editor), overrideAccess: false })).rejects.toThrow()
    await expect(payload.find({ collection: 'reports', user: asUser(editor), overrideAccess: false })).rejects.toThrow()
    await expect(payload.find({ collection: 'documents', user: asUser(editor), overrideAccess: false })).rejects.toThrow()
    await expect(payload.find({ collection: 'buyer-leads', user: asUser(finance), overrideAccess: false })).rejects.toThrow()
    // Finanse widzą kontakty (nabywca na fakturze), ale ich nie zmieniają
    expect(await count(finance, 'contacts')).toBeGreaterThanOrEqual(0)
    await expect(payload.create({ collection: 'contacts', data: { name: 'X' }, user: asUser(finance), overrideAccess: false })).rejects.toThrow()
    // Moderator pracuje z klientami: widzi konta, zapytania i zgłoszenia, ale nie finanse
    expect(await count(moderator, 'users')).toBeGreaterThan(1)
    expect(await count(moderator, 'inquiries')).toBeGreaterThan(0)
    await expect(payload.find({ collection: 'invoices', user: asUser(moderator), overrideAccess: false })).rejects.toThrow()
    await expect(payload.find({ collection: 'documents', user: asUser(moderator), overrideAccess: false })).rejects.toThrow()
    expect(await count(finance, 'documents')).toBeGreaterThanOrEqual(0)
  })
})

describe('finance', () => {
  it('numbers invoices per year and computes totals', async () => {
    const customer = await payload.create({ collection: 'contacts', data: { name: 'Broker GmbH', type: 'company' }, overrideAccess: true })
    const mk = () =>
      payload.create({
        collection: 'invoices',
        data: {
          customer: customer.id,
          currency: 'EUR',
          issueDate: '2026-03-01T00:00:00.000Z',
          items: [
            { description: 'Broker subscription', quantity: 2, unitPrice: 100, vatRate: 20 },
            { description: 'Featured listing', quantity: 1, unitPrice: 49.99, vatRate: 20 },
          ],
        },
        user: asUser(admin),
        overrideAccess: false,
      })
    const a = await mk()
    const b = await mk()
    expect(a.number).toBe('FV/2026/0001')
    expect(b.number).toBe('FV/2026/0002')
    expect(a.totalNet).toBe(249.99)
    expect(a.totalVat).toBe(50)
    expect(a.totalGross).toBe(299.99)
  })

  it('keeps finance hidden from sellers and marketing', async () => {
    await expect(payload.find({ collection: 'invoices', user: asUser(seller), overrideAccess: false })).rejects.toThrow()
    await expect(payload.find({ collection: 'invoices', user: asUser(marketer), overrideAccess: false })).rejects.toThrow()
  })

  it('computes gross amount of expenses', async () => {
    const e = await payload.create({ collection: 'expenses', data: { date: '2026-03-01T00:00:00.000Z', description: 'Hosting', category: 'software', amountNet: 20, vatAmount: 4 }, user: asUser(admin), overrideAccess: false })
    expect(e.amountGross).toBe(24)
  })
})

describe('marketing', () => {
  it('builds a UTM tracking link for a campaign', async () => {
    const ch = await payload.create({ collection: 'channels', data: { name: 'LinkedIn', type: 'social', platform: 'linkedin' }, user: asUser(marketer), overrideAccess: false })
    const c = await payload.create({
      collection: 'campaigns',
      data: { name: 'Spring buyers PT', channel: ch.id, landingUrl: '/listings?country=Portugal' },
      user: asUser(marketer),
      overrideAccess: false,
    })
    const url = new URL(c.trackingUrl!)
    expect(url.pathname).toBe('/listings')
    expect(url.searchParams.get('country')).toBe('Portugal')
    expect(url.searchParams.get('utm_source')).toBe('linkedin')
    expect(url.searchParams.get('utm_campaign')).toBe('spring-buyers-pt')
  })
})
