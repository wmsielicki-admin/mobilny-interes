import type { Payload } from 'payload'
import { getPayload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'
import { REVIEW_AFTER, markRead, postTeamMessage, requestMeeting, sendMessage, startConversation, unreadCount } from '@/lib/messenger'

let payload: Payload
let admin: User
let seller: User
let buyer: User
let stranger: User
let listingId: number
let conversationId: number

const asUser = (u: User) => ({ ...u, collection: 'users' as const })

const wipe = async () => {
  for (const collection of ['messages', 'conversations', 'inquiries', 'listings', 'users'] as const) {
    await payload.delete({ collection, where: { id: { exists: true } }, overrideAccess: true })
  }
}

beforeAll(async () => {
  payload = await getPayload({ config })
  await wipe()
  admin = await payload.create({ collection: 'users', data: { email: 'admin@msg.local', password: 'password123' } })
  seller = await payload.create({ collection: 'users', data: { email: 'seller@msg.local', password: 'password123', roles: ['seller'] } })
  buyer = await payload.create({ collection: 'users', data: { email: 'buyer@msg.local', password: 'password123', roles: ['buyer'] } })
  stranger = await payload.create({ collection: 'users', data: { email: 'stranger@msg.local', password: 'password123', roles: ['buyer'] } })
  const listing = await payload.create({
    collection: 'listings',
    overrideAccess: true,
    context: { trusted: true },
    data: { title: 'Kawiarnia testowa', slug: 'kawiarnia-testowa', status: 'published', owner: seller.id, industry: 'hospitality', country: 'PT', currency: 'EUR', askingPrice: 100000 } as never,
  })
  listingId = listing.id
})

afterAll(async () => {
  await wipe()
})

describe('messenger', () => {
  it('starts a conversation from a listing and delivers a clean message', async () => {
    const r = await startConversation(payload, buyer, listingId, 'Dzień dobry, jaki był obrót w 2023 roku?')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    conversationId = r.conversationId
    const conv = await payload.findByID({ collection: 'conversations', id: conversationId, overrideAccess: true, depth: 0 })
    expect(conv.seller).toBe(seller.id)
    expect(conv.sellerUnread).toBe(1)
    expect(await unreadCount(payload, seller.id)).toBe(1)
    // Druga wiadomość z ogłoszenia trafia do tej samej rozmowy
    const again = await startConversation(payload, buyer, listingId, 'I jeszcze pytanie o zespół.')
    expect(again.ok && again.conversationId).toBe(conversationId)
  })

  it('does not let a seller message their own listing', async () => {
    expect(await startConversation(payload, seller, listingId, 'test')).toEqual({ ok: false, error: 'ownListing' })
  })

  it('holds back messages with contact details and hides them from the other side', async () => {
    const r = await sendMessage(payload, seller, conversationId, 'Proszę dzwonić: 600 100 200')
    expect(r).toEqual({ ok: false, error: 'blocked', flags: ['phone', 'offPlatform'] })
    const seenByBuyer = await payload.find({ collection: 'messages', where: { conversation: { equals: conversationId } }, user: asUser(buyer), overrideAccess: false })
    expect(seenByBuyer.docs.some((m) => m.body.includes('600'))).toBe(false)
    const seenByAdmin = await payload.find({ collection: 'messages', where: { status: { equals: 'blocked' } }, user: asUser(admin), overrideAccess: false })
    expect(seenByAdmin.totalDocs).toBe(1)
  })

  it('flags the conversation for review after repeated attempts', async () => {
    for (let i = 1; i < REVIEW_AFTER; i++) await sendMessage(payload, seller, conversationId, `napisz na whatsapp ${i}`)
    const conv = await payload.findByID({ collection: 'conversations', id: conversationId, overrideAccess: true, depth: 0 })
    expect(conv.blockedAttempts).toBe(REVIEW_AFTER)
    expect(conv.status).toBe('review')
  })

  it('keeps conversations private to their two participants', async () => {
    const asStranger = await payload.find({ collection: 'conversations', user: asUser(stranger), overrideAccess: false })
    expect(asStranger.totalDocs).toBe(0)
    const msgs = await payload.find({ collection: 'messages', user: asUser(stranger), overrideAccess: false })
    expect(msgs.totalDocs).toBe(0)
    expect(await sendMessage(payload, stranger, conversationId, 'hej')).toEqual({ ok: false, error: 'notAllowed' })
  })

  it('blocks writing to conversations and messages through the API', async () => {
    await expect(
      payload.create({ collection: 'messages', data: { conversation: conversationId, body: 'jan@firma.pl', status: 'delivered' }, user: asUser(buyer), overrideAccess: false }),
    ).rejects.toThrow()
    await expect(
      payload.update({ collection: 'conversations', id: conversationId, data: { contactUnlocked: true }, user: asUser(buyer), overrideAccess: false }),
    ).rejects.toThrow()
  })

  it('sends a meeting request through the platform', async () => {
    const r = await requestMeeting(payload, buyer, conversationId, 'najlepiej we wtorek')
    expect(r.ok).toBe(true)
    const bad = await requestMeeting(payload, buyer, conversationId, 'mój numer 600 100 200')
    expect(bad.ok).toBe(false)
  })

  it('lets a moderator unlock contact, which turns the filter off and leaves a notice', async () => {
    await payload.update({ collection: 'conversations', id: conversationId, data: { contactUnlocked: true }, user: asUser(admin), overrideAccess: false })
    const conv = await payload.findByID({ collection: 'conversations', id: conversationId, overrideAccess: true, depth: 0 })
    expect(conv.unlockedBy).toBe(admin.id)
    expect(conv.unlockedAt).toBeTruthy()
    const r = await sendMessage(payload, seller, conversationId, 'Mój e-mail: sprzedawca@firma.pl')
    expect(r.ok).toBe(true)
    const notices = await payload.find({ collection: 'messages', where: { and: [{ conversation: { equals: conversationId } }, { kind: { equals: 'system' } }] }, overrideAccess: true })
    expect(notices.totalDocs).toBe(1)
  })

  it('clears the unread badge once read', async () => {
    const conv = await payload.findByID({ collection: 'conversations', id: conversationId, overrideAccess: true, depth: 0 })
    expect(conv.buyerUnread).toBeGreaterThan(0)
    await markRead(payload, conv, 'buyer')
    expect(await unreadCount(payload, buyer.id)).toBe(0)
  })

  it('lets the team write to both sides from the panel messenger', async () => {
    const before = await payload.findByID({ collection: 'conversations', id: conversationId, overrideAccess: true, depth: 0 })
    expect((await postTeamMessage(payload, admin, conversationId, '   ')).ok).toBe(false)
    const r = await postTeamMessage(payload, admin, conversationId, 'Spotkanie we wtorek o 10:00, link wyślemy tutaj.')
    expect(r.ok).toBe(true)
    const after = await payload.findByID({ collection: 'conversations', id: conversationId, overrideAccess: true, depth: 0 })
    expect(after.buyerUnread).toBe((before.buyerUnread ?? 0) + 1)
    expect(after.sellerUnread).toBe((before.sellerUnread ?? 0) + 1)
    const seen = await payload.find({ collection: 'messages', where: { conversation: { equals: conversationId } }, sort: '-createdAt', limit: 1, user: asUser(buyer), overrideAccess: false })
    expect(seen.docs[0]?.kind).toBe('system')
    expect(seen.docs[0]?.body).toContain('wtorek')
  })

  it('does not let staff create conversations by hand in the panel', async () => {
    await expect(
      payload.create({ collection: 'conversations', data: { title: 'Ręczna', listing: listingId, buyer: buyer.id, seller: seller.id }, user: asUser(admin), overrideAccess: false }),
    ).rejects.toThrow()
  })

  it('calculates the success fee for a closed deal and allows a manual, agreed amount', async () => {
    const finance = await payload.create({ collection: 'users', data: { email: 'finance@msg.local', password: 'password123', roles: ['finance'] }, user: asUser(admin), overrideAccess: false })
    // Oferta w EUR, cennik w PLN: 100 000 EUR po kursie daje minimum lub 5%
    const closed = await payload.update({ collection: 'conversations', id: conversationId, data: { deal: { status: 'closed', salePrice: 200000, saleCurrency: 'PLN' } }, user: asUser(finance), overrideAccess: false })
    expect(closed.deal?.commissionDue).toBe(10000)
    expect(closed.deal?.commissionCurrency).toBe('PLN')
    expect(closed.deal?.closedAt).toBeTruthy()
    // Warunki indywidualne z ogłoszenia: 3%
    await payload.update({ collection: 'listings', id: listingId, data: { feeMode: 'percent', customRate: 3 }, user: asUser(admin), overrideAccess: false })
    const custom = await payload.update({ collection: 'conversations', id: conversationId, data: { deal: { salePrice: 300000, saleCurrency: 'PLN' } }, user: asUser(finance), overrideAccess: false })
    expect(custom.deal?.commissionDue).toBe(9000)
    // Kwota ustalona ręcznie nie jest przeliczana
    const manual = await payload.update({ collection: 'conversations', id: conversationId, data: { deal: { commissionManual: true, commissionDue: 7500 } }, user: asUser(finance), overrideAccess: false })
    expect(manual.deal?.commissionDue).toBe(7500)
    expect(manual.deal?.commissionBasis).toBe('Ustalona ręcznie')
    // Strony rozmowy nie widzą prowizji; sprzedający widzi swoje warunki, ale ich nie zmieni
    const asBuyer = await payload.findByID({ collection: 'conversations', id: conversationId, user: asUser(buyer), overrideAccess: false })
    expect(asBuyer.deal).toBeUndefined()
    const own = await payload.findByID({ collection: 'listings', id: listingId, user: asUser(seller), overrideAccess: false })
    expect(own.customRate).toBe(3)
    const tried = await payload.update({ collection: 'listings', id: listingId, data: { customRate: 0.5 }, user: asUser(seller), overrideAccess: false })
    expect(tried.customRate).toBe(3)
    // Zmiana przez sprzedającego wraca do moderacji; publikujemy ponownie
    await payload.update({ collection: 'listings', id: listingId, data: { status: 'published' }, user: asUser(admin), overrideAccess: false })
    const asStranger = await payload.findByID({ collection: 'listings', id: listingId, user: asUser(stranger), overrideAccess: false })
    expect(asStranger.customRate).toBeUndefined()
  })

  it('hides a buyer’s email, phone and contact details in inquiries from the listing owner', async () => {
    const inq = await payload.create({
      collection: 'inquiries',
      overrideAccess: true,
      context: { skipEmail: true },
      data: { listing: listingId, name: 'Kupujący', email: 'kupujacy@example.com', phone: '+48 600 100 200', message: 'Proszę o telefon 600 100 200', buyer: buyer.id },
    })
    const asSeller = await payload.findByID({ collection: 'inquiries', id: inq.id, user: asUser(seller), overrideAccess: false })
    expect(asSeller.email).toBeUndefined()
    expect(asSeller.phone).toBeUndefined()
    expect(asSeller.message).toBe('Proszę o telefon •••')
    const asBuyer = await payload.findByID({ collection: 'inquiries', id: inq.id, user: asUser(buyer), overrideAccess: false })
    expect(asBuyer.email).toBe('kupujacy@example.com')
  })
})
