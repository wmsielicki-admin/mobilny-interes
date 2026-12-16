import type { Payload } from 'payload'

/**
 * Prawa z RODO: zgoda marketingowa (art. 7), eksport danych (art. 15 i 20), usunięcie konta (art. 17).
 * Wszystkie operacje działają z overrideAccess, więc wywołujący musi wcześniej sprawdzić, kto o nie prosi.
 */

type ConsentSource = 'register' | 'calculator' | 'account' | 'unsubscribe_link' | 'admin'

/** Ustawia zgodę marketingową na koncie (jeśli istnieje) i w CRM. Wycofanie zapisuje datę wypisu. */
export async function setMarketingConsent(
  payload: Payload,
  { userId, email, granted, source, name }: { userId?: number; email: string; granted: boolean; source: ConsentSource; name?: string },
) {
  const now = new Date().toISOString()
  const normalized = email.trim().toLowerCase()
  let uid = userId
  if (!uid) {
    const u = await payload.find({ collection: 'users', where: { email: { equals: normalized } }, limit: 1, depth: 0, overrideAccess: true })
    uid = u.docs[0]?.id
  }
  if (uid) {
    await payload.update({ collection: 'users', id: uid, data: { consents: { marketing: granted, marketingAt: now } }, overrideAccess: true, context: { trusted: true } })
  }
  const consentData = granted
    ? { marketingConsent: true, marketingConsentAt: now, marketingConsentSource: source, unsubscribedAt: null }
    : { marketingConsent: false, unsubscribedAt: now }
  const contacts = await payload.find({ collection: 'contacts', where: { email: { equals: normalized } }, limit: 20, depth: 0, overrideAccess: true })
  for (const c of contacts.docs) {
    await payload.update({ collection: 'contacts', id: c.id, data: consentData, overrideAccess: true })
  }
  if (!contacts.docs.length && granted) {
    await payload.create({
      collection: 'contacts',
      data: { name: name || normalized, email: normalized, type: 'person', lifecycle: 'lead', source, linkedUser: uid, lastActivityAt: now, ...consentData },
      overrideAccess: true,
    })
  }
}

/** Wszystkie dane powiązane z kontem, w czytelnej formie (bez hasła i tokenów). */
export async function exportUserData(payload: Payload, userId: number) {
  const user = await payload.findByID({ collection: 'users', id: userId, depth: 0, overrideAccess: true })
  const email = user.email.toLowerCase()
  const find = async <T extends 'listings' | 'inquiries' | 'buyer-leads' | 'reports' | 'contacts'>(collection: T, where: Parameters<Payload['find']>[0]['where']) =>
    (await payload.find({ collection, where, depth: 0, limit: 1000, overrideAccess: true, pagination: false })).docs
  const [listings, inquiries, buyerLeads, reports, contacts] = await Promise.all([
    find('listings', { owner: { equals: userId } }),
    find('inquiries', { or: [{ buyer: { equals: userId } }, { email: { equals: email } }] }),
    find('buyer-leads', { or: [{ user: { equals: userId } }, { email: { equals: email } }] }),
    find('reports', { reporter: { equals: userId } }),
    find('contacts', { or: [{ linkedUser: { equals: userId } }, { email: { equals: email } }] }),
  ])
  const { salt: _s, hash: _h, resetPasswordToken: _r, resetPasswordExpiration: _e, loginAttempts: _a, lockUntil: _l, sessions: _ss, ...profile } = user as typeof user & Record<string, unknown>
  return {
    exportedAt: new Date().toISOString(),
    profile,
    listings,
    inquiriesSent: inquiries,
    calculatorResults: buyerLeads,
    reportsFiled: reports,
    crmRecords: contacts.map(({ notes: _n, owner: _o, ...c }) => c),
  }
}

/**
 * Usuwa konto i dane użytkownika. Faktury (obowiązek podatkowy) zostają, a kontakt w CRM, do którego
 * są przypięte, zostaje zanonimizowany w zakresie zgód i powiązania z kontem.
 */
export async function deleteUserData(payload: Payload, userId: number) {
  const user = await payload.findByID({ collection: 'users', id: userId, depth: 0, overrideAccess: true })
  const email = user.email.toLowerCase()

  // 1. Ogłoszenia i ich zdjęcia (zdjęcie zostaje, jeśli używa go inne ogłoszenie)
  const listings = await payload.find({ collection: 'listings', where: { owner: { equals: userId } }, depth: 0, limit: 1000, overrideAccess: true, pagination: false })
  const mediaIds = new Set<number>()
  for (const l of listings.docs) for (const img of l.images ?? []) mediaIds.add(typeof img === 'object' ? img.id : img)
  if (listings.docs.length) await payload.delete({ collection: 'listings', where: { owner: { equals: userId } }, overrideAccess: true })
  for (const id of mediaIds) {
    const used = await payload.count({ collection: 'listings', where: { images: { in: [id] } }, overrideAccess: true })
    if (!used.totalDocs) await payload.delete({ collection: 'media', id, overrideAccess: true }).catch(() => undefined)
  }

  // 2. Zapytania wysłane przez użytkownika i wyniki kalkulatora
  await payload.delete({ collection: 'inquiries', where: { or: [{ buyer: { equals: userId } }, { email: { equals: email } }] }, overrideAccess: true })
  await payload.delete({ collection: 'buyer-leads', where: { or: [{ user: { equals: userId } }, { email: { equals: email } }] }, overrideAccess: true })

  // 3. Zgłoszenia: zostają dla moderacji, ale bez danych zgłaszającego
  await payload.update({ collection: 'reports', where: { reporter: { equals: userId } }, data: { reporter: null, email: null }, overrideAccess: true })

  // 4. CRM: kontakt z fakturami zostaje (bez zgód i powiązania), pozostałe usuwamy
  const contacts = await payload.find({ collection: 'contacts', where: { or: [{ linkedUser: { equals: userId } }, { email: { equals: email } }] }, depth: 0, limit: 100, overrideAccess: true })
  for (const c of contacts.docs) {
    const invoices = await payload.count({ collection: 'invoices', where: { customer: { equals: c.id } }, overrideAccess: true })
    if (invoices.totalDocs) {
      await payload.update({
        collection: 'contacts',
        id: c.id,
        data: { linkedUser: null, phone: null, marketingConsent: false, unsubscribedAt: new Date().toISOString(), tags: ['konto-usunięte'], notes: null },
        overrideAccess: true,
      })
    } else {
      await payload.delete({ collection: 'contacts', id: c.id, overrideAccess: true })
    }
  }

  // 4a. Historia logowań konta (wpisy po adresie także, np. nieudane próby)
  await payload.delete({ collection: 'login-events', where: { or: [{ user: { equals: userId } }, { email: { equals: email } }] }, overrideAccess: true })

  // 5. Polecenia i brokerzy: odpinamy, nie usuwamy cudzych danych
  await payload.update({ collection: 'users', where: { referredBy: { equals: userId } }, data: { referredBy: null }, overrideAccess: true, context: { trusted: true } })
  await payload.update({ collection: 'listings', where: { broker: { equals: userId } }, data: { broker: null }, overrideAccess: true, context: { trusted: true } })

  // 6. Konto
  await payload.delete({ collection: 'users', id: userId, overrideAccess: true })
}
