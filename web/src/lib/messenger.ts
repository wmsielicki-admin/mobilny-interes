import type { Payload } from 'payload'

import type { Conversation, User } from '@/payload-types'
import { checkMessage, type ContactFlag } from './contactFilter'
import { emailLayout, emailText, sendSafe, siteUrl } from './email'
import { notifyTeam } from './notify'

/**
 * Logika komunikatora po stronie serwera. Strona woła tylko te funkcje; kolekcje `conversations`
 * i `messages` przyjmują zapisy wyłącznie z kontekstem `messenger`, więc filtra nie da się ominąć przez API.
 */

export const MAX_MESSAGE = 4000
/** Ile wiadomości na godzinę może wysłać jedno konto (ochrona przed spamem). */
export const HOURLY_LIMIT = 40
/** Po tylu zatrzymanych wiadomościach rozmowa trafia do moderatora. */
export const REVIEW_AFTER = 3

export type SendResult =
  | { ok: true; conversationId: number }
  | { ok: false; error: 'empty' | 'tooLong' | 'notAllowed' | 'notFound' | 'closed' | 'rateLimit' | 'ownListing' }
  | { ok: false; error: 'blocked'; flags: ContactFlag[] }

const ctx = { messenger: true }
const idOf = (v: unknown): number | null => (typeof v === 'object' && v !== null ? (v as { id: number }).id : (v as number | null))

export type Role = 'buyer' | 'seller'
export const roleIn = (c: Pick<Conversation, 'buyer' | 'seller'>, userId: number): Role | null =>
  idOf(c.buyer) === userId ? 'buyer' : idOf(c.seller) === userId ? 'seller' : null

async function overLimit(payload: Payload, userId: number) {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const { totalDocs } = await payload.count({
    collection: 'messages',
    where: { and: [{ sender: { equals: userId } }, { createdAt: { greater_than: since } }] },
    overrideAccess: true,
  })
  return totalDocs >= HOURLY_LIMIT
}

/** Konto właściciela platformy (OWNER_EMAIL, a bez niego najstarszy superadministrator). */
async function platformAccountId(payload: Payload): Promise<number | null> {
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase()
  const res = await payload.find({
    collection: 'users',
    where: owner ? { email: { equals: owner } } : { roles: { contains: 'superadmin' } },
    sort: 'createdAt',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return res.docs[0]?.id ?? null
}

/** Istniejąca rozmowa kupującego o tym ogłoszeniu (jedna na parę). */
export async function findConversation(payload: Payload, listingId: number, buyerId: number) {
  const res = await payload.find({
    collection: 'conversations',
    where: { and: [{ listing: { equals: listingId } }, { buyer: { equals: buyerId } }] },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return res.docs[0] ?? null
}

/** Pierwsza wiadomość z ogłoszenia: zakłada rozmowę (jeśli nie istnieje) i wysyła treść przez filtr. */
export async function startConversation(payload: Payload, user: User, listingId: number, body: string): Promise<SendResult> {
  const listing = await payload.findByID({ collection: 'listings', id: listingId, depth: 0, overrideAccess: true, locale: 'pl' }).catch(() => null)
  if (!listing || !['published', 'under_offer'].includes(listing.status)) return { ok: false, error: 'notAllowed' }
  // Ogłoszenie bez właściciela (np. dodane przez zespół za brokera): rozmowę prowadzi konto właściciela platformy
  const sellerId = idOf(listing.owner) ?? (await platformAccountId(payload))
  if (!sellerId) return { ok: false, error: 'notAllowed' }
  if (sellerId === user.id) return { ok: false, error: 'ownListing' }
  // Najpierw sprawdzamy treść: rozmowy nie zakładamy dla wiadomości, która i tak nie przejdzie
  const text = body.trim()
  if (!text) return { ok: false, error: 'empty' }
  let conv = await findConversation(payload, listingId, user.id)
  if (!conv) {
    conv = await payload.create({
      collection: 'conversations',
      data: {
        title: `${listing.title}${listing.ref ? ` · ${listing.ref}` : ''}`,
        listing: listingId,
        buyer: user.id,
        seller: sellerId,
        status: 'open',
        lastMessageAt: new Date().toISOString(),
      },
      overrideAccess: true,
      context: ctx,
    })
  }
  return sendMessage(payload, user, conv.id, text)
}

/** Wiadomość w istniejącej rozmowie. Treść z kontaktem jest zatrzymywana, dopóki moderator nie odblokuje kontaktu. */
export async function sendMessage(payload: Payload, user: User, conversationId: number, body: string): Promise<SendResult> {
  const text = body.replace(/\r\n/g, '\n').trim()
  if (!text) return { ok: false, error: 'empty' }
  if (text.length > MAX_MESSAGE) return { ok: false, error: 'tooLong' }
  const conv = await payload.findByID({ collection: 'conversations', id: conversationId, depth: 0, overrideAccess: true }).catch(() => null)
  if (!conv) return { ok: false, error: 'notAllowed' }
  const role = roleIn(conv, user.id)
  if (!role) return { ok: false, error: 'notAllowed' }
  if (conv.status === 'closed') return { ok: false, error: 'closed' }
  if (await overLimit(payload, user.id)) return { ok: false, error: 'rateLimit' }

  const verdict = conv.contactUnlocked ? { blocked: false, flags: [] as ContactFlag[] } : checkMessage(text)
  if (verdict.blocked) {
    // Ślad dla moderatora; odbiorca tej wiadomości nie zobaczy
    await payload.create({
      collection: 'messages',
      data: { conversation: conv.id, sender: user.id, kind: 'text', body: text, status: 'blocked', flags: verdict.flags },
      overrideAccess: true,
      context: ctx,
    })
    const attempts = (conv.blockedAttempts ?? 0) + 1
    const toReview = attempts >= REVIEW_AFTER && conv.status === 'open'
    await payload.update({
      collection: 'conversations',
      id: conv.id,
      data: { blockedAttempts: attempts, ...(toReview ? { status: 'review' as const } : {}) },
      overrideAccess: true,
      context: ctx,
    })
    payload.logger.info(`MESSENGER: zatrzymano wiadomość w rozmowie ${conv.id} (${verdict.flags.join(', ')}), próba ${attempts}`)
    if (toReview) {
      await notifyTeam(payload, {
        subject: `Komunikator: powtarzane próby podania kontaktu (${conv.title ?? `rozmowa ${conv.id}`})`,
        intro: `W tej rozmowie zatrzymaliśmy już ${attempts} wiadomości z danymi kontaktowymi lub propozycją kontaktu poza portalem. Rozmowa ma status „Do sprawdzenia”.`,
        rows: [
          ['Rozmowa', conv.title],
          ['Kto pisał', `${role === 'buyer' ? 'Kupujący' : 'Sprzedający'}: ${user.name || user.email}`],
        ],
        adminPath: `/admin/collections/conversations/${conv.id}`,
      })
    }
    return { ok: false, error: 'blocked', flags: verdict.flags }
  }

  await payload.create({
    collection: 'messages',
    data: { conversation: conv.id, sender: user.id, kind: 'text', body: text, status: 'delivered' },
    overrideAccess: true,
    context: ctx,
  })
  await afterDelivered(payload, conv, role)
  return { ok: true, conversationId: conv.id }
}

/** Liczniki nieprzeczytanych i e-mail do odbiorcy (bez treści: odpowiedź tylko przez portal). */
async function afterDelivered(payload: Payload, conv: Conversation, from: Role) {
  const other: Role = from === 'buyer' ? 'seller' : 'buyer'
  const unreadKey = other === 'buyer' ? 'buyerUnread' : 'sellerUnread'
  const prevUnread = (conv[unreadKey] as number | null | undefined) ?? 0
  await payload.update({
    collection: 'conversations',
    id: conv.id,
    data: { lastMessageAt: new Date().toISOString(), [unreadKey]: prevUnread + 1, [from === 'buyer' ? 'buyerUnread' : 'sellerUnread']: 0 },
    overrideAccess: true,
    context: ctx,
  })
  // Jeden mail na serię: tylko gdy odbiorca przeczytał wszystko wcześniej
  if (prevUnread > 0) return
  const recipientId = idOf(conv[other])
  if (!recipientId) return
  const recipient = await payload.findByID({ collection: 'users', id: recipientId, depth: 0, overrideAccess: true }).catch(() => null)
  if (!recipient?.email) return
  const content = {
    title: 'Nowa wiadomość w Mobilny Interes',
    paragraphs: [
      `${from === 'buyer' ? 'Kupujący' : 'Sprzedający'} napisał(a) w sprawie ogłoszenia „${conv.title ?? ''}”.`,
      'Treść przeczytasz i odpowiesz w komunikatorze na stronie. Dla bezpieczeństwa obu stron nie przesyłamy treści wiadomości e-mailem.',
    ],
    button: { label: 'Otwórz rozmowę', href: `${siteUrl()}/messages/${conv.id}` },
  }
  await sendSafe(payload, {
    to: recipient.email,
    subject: `Nowa wiadomość: ${conv.title ?? 'ogłoszenie'}`,
    html: emailLayout({ ...content, footer: 'Wiadomość z komunikatora mobilny-interes.com.' }),
    text: emailText(content),
  })
}

/** Prośba o spotkanie lub rozmowę: organizuje je zespół portalu, więc ustalenia zostają u nas. */
export async function requestMeeting(payload: Payload, user: User, conversationId: number, note: string): Promise<SendResult> {
  const conv = await payload.findByID({ collection: 'conversations', id: conversationId, depth: 0, overrideAccess: true }).catch(() => null)
  if (!conv) return { ok: false, error: 'notAllowed' }
  const role = roleIn(conv, user.id)
  if (!role) return { ok: false, error: 'notAllowed' }
  if (conv.status === 'closed') return { ok: false, error: 'closed' }
  if (await overLimit(payload, user.id)) return { ok: false, error: 'rateLimit' }
  const extra = note.trim().slice(0, 500)
  // Uwagi do spotkania też przechodzą przez filtr (np. „dzwoń pod…”)
  if (extra && !conv.contactUnlocked) {
    const v = checkMessage(extra)
    const contactFlags = v.flags.filter((f) => f !== 'meeting')
    if (contactFlags.length) return { ok: false, error: 'blocked', flags: contactFlags }
  }
  const who = role === 'buyer' ? 'Kupujący' : 'Sprzedający'
  await payload.create({
    collection: 'messages',
    data: {
      conversation: conv.id,
      sender: user.id,
      kind: 'meeting',
      status: 'delivered',
      body: `${who} prosi o spotkanie lub rozmowę. Termin i formę ustali zespół portalu z obiema stronami.${extra ? `\n\nUwagi: ${extra}` : ''}`,
    },
    overrideAccess: true,
    context: ctx,
  })
  await payload.update({ collection: 'conversations', id: conv.id, data: { meetingRequestedAt: new Date().toISOString() }, overrideAccess: true, context: ctx })
  await afterDelivered(payload, { ...conv }, role)
  await notifyTeam(payload, {
    subject: `Prośba o spotkanie: ${conv.title ?? `rozmowa ${conv.id}`}`,
    intro: 'Strona rozmowy prosi o spotkanie lub rozmowę. Ustal termin z obiema stronami (np. wideorozmowa przez portal lub spotkanie z udziałem zespołu). Przed przekazaniem danych kontaktowych sprzedający powinien podpisać potwierdzenie przedstawienia kupującego.',
    rows: [
      ['Rozmowa', conv.title],
      ['Kto prosi', `${who}: ${user.name || user.email}`],
      ['Uwagi', extra || null],
    ],
    adminPath: `/admin/collections/conversations/${conv.id}`,
  })
  return { ok: true, conversationId: conv.id }
}

/** Oznacza rozmowę jako przeczytaną przez tę stronę. */
export async function markRead(payload: Payload, conv: Conversation, role: Role) {
  const key = role === 'buyer' ? 'buyerUnread' : 'sellerUnread'
  if (!conv[key]) return
  await payload.update({ collection: 'conversations', id: conv.id, data: { [key]: 0 }, overrideAccess: true, context: ctx })
}

/** Liczba rozmów z nieprzeczytanymi wiadomościami (do menu). */
export async function unreadCount(payload: Payload, userId: number) {
  const { totalDocs } = await payload.count({
    collection: 'conversations',
    where: {
      or: [
        { and: [{ buyer: { equals: userId } }, { buyerUnread: { greater_than: 0 } }] },
        { and: [{ seller: { equals: userId } }, { sellerUnread: { greater_than: 0 } }] },
      ],
    },
    overrideAccess: true,
  })
  return totalDocs
}

/**
 * Wiadomość zespołu portalu w rozmowie (z panelu, komunikator moderatora).
 * Bez filtra kontaktów: pisze zespół. Widzą ją obie strony jako komunikat portalu.
 */
export async function postTeamMessage(payload: Payload, staff: User, conversationId: number, body: string): Promise<SendResult> {
  const text = body.trim()
  if (!text) return { ok: false, error: 'empty' }
  if (text.length > MAX_MESSAGE) return { ok: false, error: 'tooLong' }
  const conv = await payload.findByID({ collection: 'conversations', id: conversationId, depth: 0, overrideAccess: true, joins: { messages: false } }).catch(() => null)
  if (!conv) return { ok: false, error: 'notFound' }
  await payload.create({
    collection: 'messages',
    data: { conversation: conv.id, sender: staff.id, kind: 'system', status: 'delivered', body: text },
    overrideAccess: true,
    context: ctx,
  })
  await payload.update({
    collection: 'conversations',
    id: conv.id,
    data: { lastMessageAt: new Date().toISOString(), buyerUnread: (conv.buyerUnread ?? 0) + 1, sellerUnread: (conv.sellerUnread ?? 0) + 1 },
    overrideAccess: true,
    context: ctx,
  })
  return { ok: true, conversationId: conv.id }
}
