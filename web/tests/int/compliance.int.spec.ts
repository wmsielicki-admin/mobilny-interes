import type { Payload } from 'payload'
import { getPayload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'
import { attributionFromParams } from '@/lib/consent'
import { unsubscribeToken, verifyUnsubscribeToken } from '@/lib/legal'
import { legalDoc } from '@/lib/legalText'
import { DEFAULT_PRICING } from '@/lib/pricing'
import { deleteUserData, exportUserData, setMarketingConsent } from '@/lib/privacy'

let payload: Payload
let admin: User
let seller: User

const asUser = (u: User) => ({ ...u, collection: 'users' as const })
const COLLECTIONS = ['reports', 'inquiries', 'buyer-leads', 'invoices', 'contacts', 'listings', 'users'] as const

const wipe = async () => {
  for (const collection of COLLECTIONS) await payload.delete({ collection, where: { id: { exists: true } }, overrideAccess: true })
  await payload.updateGlobal({ slug: 'company-details', data: { legalName: null, address: null, taxId: null, registrationNumber: null }, overrideAccess: true })
}

const listingData = (title: string) => ({
  title,
  industry: 'hospitality' as const,
  country: 'PL' as const,
  city: 'Kraków',
  askingPrice: 100000,
  currency: 'PLN' as const,
  status: 'pending' as const,
})

beforeAll(async () => {
  payload = await getPayload({ config })
  await wipe()
  admin = await payload.create({ collection: 'users', data: { email: 'c-admin@test.local', password: 'password123' } })
  seller = await payload.create({ collection: 'users', data: { email: 'c-seller@test.local', password: 'password123', roles: ['seller'] } })
})

afterAll(async () => {
  await wipe()
})

describe('cookies and attribution', () => {
  it('reads campaign and referral values only when present', () => {
    expect(attributionFromParams(new URLSearchParams(''), '/')).toEqual({})
    const v = attributionFromParams(new URLSearchParams('utm_source=fb&utm_campaign=wiosna&ref=ABC'), '/en/listings')
    expect(v).toEqual({ mi_utm_source: 'fb', mi_utm_campaign: 'wiosna', mi_ref: 'ABC', mi_landing: '/en/listings' })
  })
})

describe('legal documents', () => {
  it('fills operator details from the panel and falls back without them', () => {
    const empty = { legalName: '', address: '', registrationNumber: '', taxId: '', email: '' }
    expect(JSON.stringify(legalDoc('privacy', 'pl', empty))).toContain('Mobilny Interes')
    const full = { legalName: 'Mobilny Interes Ltd', address: 'Triq X 1\nSliema', registrationNumber: 'C 12345', taxId: 'MT12345678', email: 'privacy@example.com' }
    const terms = JSON.stringify(legalDoc('terms', 'en', full))
    expect(terms).toContain('Mobilny Interes Ltd, Triq X 1, Sliema, company registration no. C 12345, VAT no. MT12345678')
    expect(terms).toContain('privacy@example.com')
  })

  it('states the messenger filter, success fee and protection period from the pricing', () => {
    const empty = { legalName: '', address: '', registrationNumber: '', taxId: '', email: '' }
    const pricing = { ...DEFAULT_PRICING, protectionMonths: 18, minimum: 7000 }
    const pl = JSON.stringify(legalDoc('terms', 'pl', empty, pricing)).replace(/\u00a0|\u202f/g, ' ')
    expect(pl).toContain('Okres ochronny: 18 miesięcy')
    expect(JSON.stringify(legalDoc('terms', 'pl', empty))).toContain('Okres ochronny: 24 miesiące')
    expect(pl).toMatch(/nie mniej niż 7 ?000 zł/)
    expect(pl).toMatch(/5% od części ceny do 1 000 000 zł/)
    expect(pl).toContain('bez dodatkowej kary umownej')
    expect(pl).toContain('Automatyczny filtr sprawdza każdą wiadomość')
    const privacy = JSON.stringify(legalDoc('privacy', 'en', empty, pricing))
    expect(privacy).toContain('up to 18 months after the last message')
  })
})

describe('marketing consent and unsubscribe', () => {
  it('signs unsubscribe links so they cannot be forged', () => {
    const t = unsubscribeToken(7, 'A@Example.com')
    expect(verifyUnsubscribeToken(7, 'a@example.com', t)).toBe(true)
    expect(verifyUnsubscribeToken(8, 'a@example.com', t)).toBe(false)
    expect(verifyUnsubscribeToken(7, 'a@example.com', 'x')).toBe(false)
  })

  it('records consent on the account and in the CRM, and withdrawal with a date', async () => {
    await setMarketingConsent(payload, { email: seller.email, granted: true, source: 'register', name: 'Seller' })
    let contact = (await payload.find({ collection: 'contacts', where: { email: { equals: seller.email } }, overrideAccess: true })).docs[0]
    expect(contact.marketingConsent).toBe(true)
    expect(contact.marketingConsentSource).toBe('register')
    expect(contact.unsubscribeLink).toMatch(/\/unsubscribe\?c=\d+&t=/)
    let user = await payload.findByID({ collection: 'users', id: seller.id, overrideAccess: true })
    expect(user.consents?.marketing).toBe(true)

    await setMarketingConsent(payload, { email: seller.email, granted: false, source: 'unsubscribe_link' })
    contact = await payload.findByID({ collection: 'contacts', id: contact.id, overrideAccess: true })
    expect(contact.marketingConsent).toBe(false)
    expect(contact.unsubscribedAt).toBeTruthy()
    user = await payload.findByID({ collection: 'users', id: seller.id, overrideAccess: true })
    expect(user.consents?.marketing).toBe(false)
  })

  it('does not let a user grant themselves consent fields through the API', async () => {
    const updated = await payload.update({ collection: 'users', id: seller.id, data: { consents: { termsVersion: 'forged' } }, user: asUser(seller), overrideAccess: false })
    expect(updated.consents?.termsVersion).not.toBe('forged')
  })
})

describe('moderation: statement of reasons (DSA Art. 17)', () => {
  it('requires a reason and explanation when a moderator rejects a listing', async () => {
    const l = await payload.create({ collection: 'listings', data: listingData('Piekarnia testowa'), user: asUser(seller), overrideAccess: false })
    await expect(payload.update({ collection: 'listings', id: l.id, data: { status: 'rejected' }, user: asUser(admin), overrideAccess: false })).rejects.toThrow()
    const rejected = await payload.update({
      collection: 'listings',
      id: l.id,
      data: { status: 'rejected', rejectionReason: 'incomplete', rejectionMessage: 'Brakuje zdjęć sali i wyników za 2025 rok.' },
      user: asUser(admin),
      overrideAccess: false,
    })
    expect(rejected.rejectedAt).toBeTruthy()
    // Sprzedający widzi uzasadnienie, ale nie może go zmienić
    const seen = await payload.findByID({ collection: 'listings', id: l.id, user: asUser(seller), overrideAccess: false })
    expect(seen.rejectionReason).toBe('incomplete')
    expect(seen.rejectionMessage).toContain('Brakuje zdjęć')
    const resent = await payload.update({ collection: 'listings', id: l.id, data: { rejectionMessage: 'nic', summary: 'Poprawione' }, user: asUser(seller), overrideAccess: false })
    expect(resent.status).toBe('pending')
    expect(resent.rejectionMessage).toContain('Brakuje zdjęć')
  })
})

describe('invoices: VAT for a Malta-based operator', () => {
  it('applies reverse charge for EU businesses and blocks issuing without company details', async () => {
    const customer = await payload.create({ collection: 'contacts', data: { name: 'Broker GmbH', type: 'company', taxId: 'ATU12345678' }, overrideAccess: true })
    const base = { customer: customer.id, currency: 'EUR' as const, issueDate: '2026-12-01T00:00:00.000Z' }
    const rc = await payload.create({
      collection: 'invoices',
      data: { ...base, vatTreatment: 'eu_b2b', items: [{ description: 'Broker plan', quantity: 1, unitPrice: 100, vatRate: 18 }] },
      overrideAccess: true,
    })
    expect(rc.items?.[0].vatRate).toBe(0)
    expect(rc.totalVat).toBe(0)
    expect(rc.customerVatId).toBe('ATU12345678')
    expect(rc.vatNote).toContain('Reverse charge')

    const domestic = await payload.create({ collection: 'invoices', data: { ...base, items: [{ description: 'Verification', quantity: 1, unitPrice: 100 }] }, overrideAccess: true })
    expect(domestic.items?.[0].vatRate).toBe(18)
    expect(domestic.totalGross).toBe(118)

    await expect(payload.update({ collection: 'invoices', id: domestic.id, data: { status: 'issued' }, overrideAccess: true })).rejects.toThrow(/Dane firmy/)
    await payload.updateGlobal({ slug: 'company-details', data: { legalName: 'Mobilny Interes Ltd', address: 'Sliema, Malta', taxId: 'MT12345678' }, overrideAccess: true })
    const issued = await payload.update({ collection: 'invoices', id: domestic.id, data: { status: 'issued' }, overrideAccess: true })
    expect(issued.status).toBe('issued')
  })
})

describe('GDPR: export and deletion', () => {
  it('exports account data without secrets and deletes the account with its data', async () => {
    const buyer = await payload.create({ collection: 'users', data: { email: 'c-buyer@test.local', password: 'password123', roles: ['seller'] } })
    const listing = await payload.create({ collection: 'listings', data: listingData('Kawiarnia do usunięcia'), user: asUser(buyer), overrideAccess: false })
    await payload.create({ collection: 'inquiries', data: { name: 'B', email: 'c-buyer@test.local', message: 'Hello' }, overrideAccess: true })
    await payload.create({ collection: 'reports', data: { listing: listing.id, reason: 'fake', email: 'c-buyer@test.local' }, user: asUser(buyer), overrideAccess: false, context: { publicForm: true } })
    const kept = await payload.create({ collection: 'contacts', data: { name: 'B', email: 'c-buyer@test.local', type: 'person', marketingConsent: true }, overrideAccess: true })
    await payload.create({ collection: 'invoices', data: { customer: kept.id, currency: 'EUR', issueDate: '2026-12-01T00:00:00.000Z', items: [{ description: 'Pass', quantity: 1, unitPrice: 10 }] }, overrideAccess: true })

    const exported = await exportUserData(payload, buyer.id)
    expect(exported.profile.email).toBe('c-buyer@test.local')
    expect(JSON.stringify(exported)).not.toMatch(/"hash"|"salt"/)
    expect(exported.listings).toHaveLength(1)
    expect(exported.inquiriesSent).toHaveLength(1)

    await deleteUserData(payload, buyer.id)
    await expect(payload.findByID({ collection: 'users', id: buyer.id, overrideAccess: true })).rejects.toThrow()
    expect((await payload.count({ collection: 'listings', where: { owner: { equals: buyer.id } }, overrideAccess: true })).totalDocs).toBe(0)
    expect((await payload.count({ collection: 'inquiries', where: { email: { equals: 'c-buyer@test.local' } }, overrideAccess: true })).totalDocs).toBe(0)
    // Kontakt z fakturą zostaje (obowiązek podatkowy), ale bez zgody i powiązania z kontem
    const contact = await payload.findByID({ collection: 'contacts', id: kept.id, overrideAccess: true })
    expect(contact.marketingConsent).toBe(false)
    expect(contact.linkedUser).toBeFalsy()
  })
})
