import type { CollectionConfig, FieldAccess, Where } from 'payload'

import { hasRole, isStaffUser, roles } from '../access/roles'
import { inBackground, sendSafe } from '../lib/email'
import { inquiryReceiptEmail, notifyTeam, type MailLocale } from '../lib/notify'
import { maskContacts } from '../lib/contactFilter'

/**
 * Dane kontaktowe autora zapytania widzi zespół i sam autor, ale nie właściciel ogłoszenia:
 * sprzedający rozmawia z kupującym przez komunikator portalu (ochrona przed omijaniem portalu).
 */
const authorOrStaff: FieldAccess = ({ req, doc }) => {
  // Żądanie z formularza, które właśnie tworzy zapytanie (hooki CRM i e-maili potrzebują tych pól)
  if (isStaffUser(req.user) || req.context?.publicForm === true) return true
  if (!req.user || !doc) return false
  const buyer = (doc as { buyer?: number | { id: number } | null }).buyer
  return (typeof buyer === 'object' && buyer ? buyer.id : buyer) === req.user.id
}

export const Inquiries: CollectionConfig = {
  slug: 'inquiries',
  labels: { singular: { pl: 'Zapytanie', en: 'Inquiry' }, plural: { pl: 'Zapytania (leady)', en: 'Inquiries (leads)' } },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'email', 'listing', 'type', 'status', 'createdAt'],
    group: { pl: 'Giełda firm', en: 'Marketplace' },
  },
  access: {
    // Tylko przez formularz na stronie (z ochroną antyspamową), nie bezpośrednio przez API
    create: ({ req }) => isStaffUser(req.user) || req.context?.publicForm === true,
    read: ({ req }) => {
      if (hasRole(req.user, 'moderator')) return true
      if (req.user) {
        const mine: Where[] = [{ buyer: { equals: req.user.id } }, { 'listing.owner': { equals: req.user.id } }]
        return { or: mine }
      }
      return false
    },
    update: roles('moderator'),
    delete: roles('admin'),
  },
  hooks: {
    beforeChange: [
      ({ data, operation, req }) => {
        if (operation === 'create' && !isStaffUser(req.user)) {
          data.status = req.context?.spam === true ? 'spam' : 'new'
          data.assignedTo = undefined
          if (req.user) data.buyer = req.user.id
        }
        return data
      },
    ],
    afterChange: [
      // Każde zapytanie zakłada/aktualizuje kontakt w CRM
      async ({ doc, operation, req }) => {
        if (operation !== 'create' || !doc.email || doc.status === 'spam') return doc
        const existing = await req.payload.find({
          collection: 'contacts',
          where: { email: { equals: doc.email } },
          limit: 1,
          req,
          overrideAccess: true,
        })
        if (existing.docs.length) {
          await req.payload.update({
            collection: 'contacts',
            id: existing.docs[0].id,
            data: { lastActivityAt: new Date().toISOString() },
            req,
            overrideAccess: true,
          })
        } else {
          await req.payload.create({
            collection: 'contacts',
            data: {
              name: doc.name,
              email: doc.email,
              phone: doc.phone,
              type: 'person',
              lifecycle: 'lead',
              source: doc.source?.utmSource || 'inquiry',
              lastActivityAt: new Date().toISOString(),
            },
            req,
            overrideAccess: true,
          })
        }
        return doc
      },
      // E-maile: powiadomienie dla zespołu i potwierdzenie dla osoby, która napisała
      async ({ doc, operation, req, context }) => {
        if (operation !== 'create' || isStaffUser(req.user) || context?.skipEmail || doc.status === 'spam') return doc
        const listingId = typeof doc.listing === 'object' ? doc.listing?.id : doc.listing
        let listingTitle: string | null = null
        let listingRef: string | null = null
        if (listingId) {
          const l = await req.payload
            .findByID({ collection: 'listings', id: listingId, depth: 0, overrideAccess: true, req, locale: 'pl' })
            .catch(() => null)
          listingTitle = l?.title ?? null
          listingRef = l?.ref ?? null
        }
        const TYPES: Record<string, string> = { listing: 'Zapytanie o ofertę', sell: 'Chce sprzedać firmę', general: 'Kontakt ogólny', partner: 'Partner / broker' }
        inBackground(() => notifyTeam(req.payload, {
          subject: `Nowe zapytanie: ${doc.name}${listingTitle ? ` (${listingTitle})` : ''}`,
          intro: 'Na stronie pojawiło się nowe zapytanie. Odpowiedz z panelu albo bezpośrednio na tego maila (odpowiedź trafi do autora).',
          rows: [
            ['Typ', TYPES[doc.type as string] ?? doc.type],
            ['Ogłoszenie', listingTitle ? `${listingTitle}${listingRef ? ` · ${listingRef}` : ''}` : null],
            ['Imię i nazwisko', doc.name],
            ['E-mail', doc.email],
            ['Telefon', doc.phone],
            ['Wiadomość', doc.message],
          ],
          adminPath: `/admin/collections/inquiries/${doc.id}`,
          replyTo: doc.email,
        }))
        const locale: MailLocale = context?.locale === 'en' ? 'en' : 'pl'
        const receipt = inquiryReceiptEmail(doc.name, listingTitle, locale)
        inBackground(() => sendSafe(req.payload, { to: doc.email, ...receipt }))
        return doc
      },
    ],
  },
  fields: [
    {
      name: 'type',
      type: 'select',
      defaultValue: 'listing',
      options: [
        { label: { pl: 'Zapytanie o ofertę', en: 'Listing inquiry' }, value: 'listing' },
        { label: { pl: 'Chcę sprzedać firmę', en: 'Wants to sell' }, value: 'sell' },
        { label: { pl: 'Kontakt ogólny', en: 'General contact' }, value: 'general' },
        { label: { pl: 'Partner / broker', en: 'Partner / broker' }, value: 'partner' },
      ],
      label: { pl: 'Typ', en: 'Type' },
    },
    { name: 'listing', type: 'relationship', relationTo: 'listings', label: { pl: 'Ogłoszenie', en: 'Listing' } },
    { type: 'row', fields: [
      { name: 'name', type: 'text', required: true, label: { pl: 'Imię i nazwisko', en: 'Name' } },
      { name: 'email', type: 'email', required: true, access: { read: authorOrStaff }, label: { pl: 'E-mail', en: 'Email' } },
      { name: 'phone', type: 'text', access: { read: authorOrStaff }, label: { pl: 'Telefon', en: 'Phone' } },
    ] },
    {
      name: 'message',
      type: 'textarea',
      required: true,
      label: { pl: 'Wiadomość', en: 'Message' },
      hooks: {
        // Właściciel ogłoszenia widzi treść bez numerów, e-maili i linków
        afterRead: [({ value, req, siblingData }) => {
          if (typeof value !== 'string' || isStaffUser(req.user)) return value
          if (authorOrStaff({ req, doc: siblingData, siblingData, data: siblingData } as Parameters<FieldAccess>[0])) return value
          return maskContacts(value)
        }],
      },
    },
    { name: 'buyer', type: 'relationship', relationTo: 'users', admin: { readOnly: true }, label: { pl: 'Konto kupującego', en: 'Buyer account' } },
    {
      name: 'source',
      type: 'group',
      label: { pl: 'Źródło', en: 'Source' },
      admin: { readOnly: true },
      fields: [
        { type: 'row', fields: [
          { name: 'utmSource', type: 'text' },
          { name: 'utmMedium', type: 'text' },
          { name: 'utmCampaign', type: 'text' },
          { name: 'ref', type: 'text', label: { pl: 'Kod polecający', en: 'Referral code' } },
        ] },
      ],
    },
    { name: 'status', type: 'select', defaultValue: 'new', index: true, admin: { position: 'sidebar', components: { Cell: '/components/admin/StatusCell' } }, options: [
      { label: { pl: 'Nowe', en: 'New' }, value: 'new' },
      { label: { pl: 'W toku', en: 'In progress' }, value: 'in_progress' },
      { label: { pl: 'Przekazane sprzedającemu', en: 'Forwarded to seller' }, value: 'forwarded' },
      { label: { pl: 'Zamknięte', en: 'Closed' }, value: 'closed' },
      { label: { pl: 'Spam', en: 'Spam' }, value: 'spam' },
    ], label: { pl: 'Status', en: 'Status' } },
    { name: 'assignedTo', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar' }, label: { pl: 'Opiekun', en: 'Assigned to' } },
    { name: 'internalNotes', type: 'textarea', admin: { position: 'sidebar' }, label: { pl: 'Notatki wewnętrzne', en: 'Internal notes' } },
  ],
}
