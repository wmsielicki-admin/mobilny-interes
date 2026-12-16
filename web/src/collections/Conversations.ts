import type { CollectionConfig, Where } from 'payload'

import { hasRole, isStaffUser, roles } from '../access/roles'
import { CURRENCIES } from '../lib/options'
import { commissionForDeal } from '../lib/pricingServer'
import type { FieldAccess } from 'payload'

const dealAccess: FieldAccess = ({ req }) => hasRole(req.user, 'moderator', 'finance')

/**
 * Rozmowy kupujący–sprzedający w komunikatorze portalu (jedna na parę ogłoszenie + kupujący).
 * Użytkownicy nie zapisują tu nic bezpośrednio: wszystko idzie przez src/lib/messenger.ts (filtr kontaktów).
 * Moderator może odblokować wymianę kontaktów, gdy sprzedający podpisze potwierdzenie,
 * że kupującego przedstawił portal (podstawa prowizji).
 */
export const Conversations: CollectionConfig = {
  slug: 'conversations',
  labels: { singular: { pl: 'Rozmowa', en: 'Conversation' }, plural: { pl: 'Komunikator', en: 'Messenger' } },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'buyer', 'seller', 'status', 'blockedAttempts', 'contactUnlocked', 'lastMessageAt'],
    group: { pl: 'Giełda firm', en: 'Marketplace' },
    // Zamiast tabeli: widok czatu (lista rozmów po lewej, rozmowa po prawej)
    components: { views: { list: { Component: '/components/admin/MessengerAdmin' } } },
    description: {
      pl: 'Rozmowy kupujących ze sprzedającymi. Wiadomości z danymi kontaktowymi są zatrzymywane. Status „Do sprawdzenia” = co najmniej 3 próby podania kontaktu.',
      en: 'Buyer–seller conversations. Messages with contact details are held back. “Needs review” = at least 3 attempts to share contact details.',
    },
  },
  access: {
    // Rozmowę zakłada tylko kupujący na stronie (przez komunikator), nie ręcznie w panelu
    create: ({ req }) => req.context?.messenger === true,
    read: ({ req }) => {
      if (hasRole(req.user, 'moderator', 'finance')) return true
      if (!req.user) return false
      const mine: Where = { or: [{ buyer: { equals: req.user.id } }, { seller: { equals: req.user.id } }] }
      return mine
    },
    update: ({ req }) => hasRole(req.user, 'moderator', 'finance') || req.context?.messenger === true,
    delete: roles('admin'),
  },
  hooks: {
    beforeChange: [
      ({ data, originalDoc, req }) => {
        // Odblokowanie kontaktu: kto i kiedy (dowód na potrzeby prowizji)
        if (data.contactUnlocked && !originalDoc?.contactUnlocked) {
          data.unlockedAt = new Date().toISOString()
          if (req.user) data.unlockedBy = req.user.id
        }
        if (data.contactUnlocked === false && originalDoc?.contactUnlocked) {
          data.unlockedAt = null
          data.unlockedBy = null
        }
        return data
      },
      // Transakcja: prowizja wyliczana z cennika lub warunków ogłoszenia, chyba że ustalono ją ręcznie
      async ({ data, originalDoc, req }) => {
        const deal = { ...(originalDoc?.deal ?? {}), ...(data.deal ?? {}) }
        if (!data.deal) return data
        if (deal.status === 'closed' && !deal.closedAt) deal.closedAt = new Date().toISOString()
        if (!deal.commissionManual) {
          const listingId = typeof (data.listing ?? originalDoc?.listing) === 'object' ? (data.listing ?? originalDoc?.listing)?.id : (data.listing ?? originalDoc?.listing)
          const listing = listingId ? await req.payload.findByID({ collection: 'listings', id: listingId, depth: 0, overrideAccess: true }).catch(() => null) : null
          const terms = listing ? { feeMode: listing.feeMode, customRate: listing.customRate, customMinimum: listing.customMinimum, customFixed: listing.customFixed } : null
          if (deal.salePrice > 0 || terms?.feeMode === 'fixed' || terms?.feeMode === 'none') {
            const c = await commissionForDeal(req.payload, deal.salePrice ?? 0, deal.saleCurrency || listing?.currency, terms)
            deal.commissionDue = c.amount
            deal.commissionCurrency = c.currency
            deal.commissionBasis = c.basis
          } else {
            deal.commissionDue = null
            deal.commissionBasis = null
          }
        } else if (!deal.commissionBasis?.startsWith('Ustalona ręcznie')) {
          deal.commissionBasis = 'Ustalona ręcznie'
        }
        data.deal = deal
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, operation, req }) => {
        if (operation !== 'update' || Boolean(doc.contactUnlocked) === Boolean(previousDoc?.contactUnlocked)) return doc
        await req.payload.create({
          collection: 'messages',
          data: {
            conversation: doc.id,
            kind: 'system',
            status: 'delivered',
            body: doc.contactUnlocked
              ? 'Portal odblokował wymianę danych kontaktowych w tej rozmowie. Ustalenia i prowizja wynikają z podpisanego potwierdzenia przedstawienia.'
              : 'Portal ponownie zablokował wymianę danych kontaktowych w tej rozmowie.',
          },
          overrideAccess: true,
          context: { messenger: true },
          req,
        })
        return doc
      },
    ],
  },
  fields: [
    { name: 'openInMessenger', type: 'ui', admin: { position: 'sidebar', components: { Field: '/components/admin/OpenInMessenger' } } },
    { name: 'title', type: 'text', admin: { readOnly: true }, label: { pl: 'Temat', en: 'Subject' } },
    { name: 'listing', type: 'relationship', relationTo: 'listings', required: true, index: true, admin: { readOnly: true }, label: { pl: 'Ogłoszenie', en: 'Listing' } },
    { type: 'row', fields: [
      { name: 'buyer', type: 'relationship', relationTo: 'users', required: true, index: true, admin: { readOnly: true }, label: { pl: 'Kupujący', en: 'Buyer' } },
      { name: 'seller', type: 'relationship', relationTo: 'users', required: true, index: true, admin: { readOnly: true }, label: { pl: 'Sprzedający', en: 'Seller' } },
    ] },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'open',
      index: true,
      options: [
        { label: { pl: 'Otwarta', en: 'Open' }, value: 'open' },
        { label: { pl: 'Do sprawdzenia', en: 'Needs review' }, value: 'review' },
        { label: { pl: 'Zamknięta', en: 'Closed' }, value: 'closed' },
      ],
      admin: { position: 'sidebar', components: { Cell: '/components/admin/StatusCell' } },
      label: { pl: 'Status', en: 'Status' },
    },
    {
      name: 'contactUnlocked',
      type: 'checkbox',
      defaultValue: false,
      access: { update: ({ req }) => hasRole(req.user, 'moderator') },
      admin: {
        position: 'sidebar',
        description: {
          pl: 'Zaznacz dopiero, gdy sprzedający podpisał potwierdzenie przedstawienia kupującego (umowa o prowizję). Wtedy filtr kontaktów przestaje działać w tej rozmowie.',
          en: 'Tick only after the seller has signed the buyer introduction confirmation (fee agreement). The contact filter then stops in this conversation.',
        },
      },
      label: { pl: 'Kontakt odblokowany', en: 'Contact unlocked' },
    },
    { name: 'unlockNote', type: 'textarea', access: { read: ({ req }) => isStaffUser(req.user) }, admin: { position: 'sidebar', condition: (d) => Boolean(d?.contactUnlocked) }, label: { pl: 'Podstawa odblokowania (np. potwierdzenie z dnia…)', en: 'Unlock basis' } },
    { name: 'unlockedAt', type: 'date', admin: { readOnly: true, position: 'sidebar', condition: (d) => Boolean(d?.contactUnlocked), date: { pickerAppearance: 'dayAndTime' } }, label: { pl: 'Odblokowano', en: 'Unlocked at' } },
    { name: 'unlockedBy', type: 'relationship', relationTo: 'users', access: { read: ({ req }) => isStaffUser(req.user) }, admin: { readOnly: true, position: 'sidebar', condition: (d) => Boolean(d?.contactUnlocked) }, label: { pl: 'Odblokował(a)', en: 'Unlocked by' } },
    { name: 'blockedAttempts', type: 'number', defaultValue: 0, access: { read: ({ req }) => isStaffUser(req.user) }, admin: { readOnly: true, position: 'sidebar' }, label: { pl: 'Zatrzymane wiadomości', en: 'Held messages' } },
    { name: 'meetingRequestedAt', type: 'date', admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } }, label: { pl: 'Prośba o spotkanie', en: 'Meeting requested' } },
    { name: 'lastMessageAt', type: 'date', index: true, admin: { readOnly: true, position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } }, label: { pl: 'Ostatnia wiadomość', en: 'Last message' } },
    { type: 'row', admin: { condition: () => false }, fields: [
      { name: 'buyerUnread', type: 'number', defaultValue: 0 },
      { name: 'sellerUnread', type: 'number', defaultValue: 0 },
    ] },
    { name: 'internalNotes', type: 'textarea', access: { read: ({ req }) => isStaffUser(req.user) }, admin: { position: 'sidebar' }, label: { pl: 'Notatki wewnętrzne', en: 'Internal notes' } },
    {
      name: 'deal',
      type: 'group',
      access: { read: ({ req }) => isStaffUser(req.user), update: dealAccess },
      label: { pl: 'Transakcja i prowizja', en: 'Deal & commission' },
      admin: {
        description: {
          pl: 'Uzupełnij, gdy strony dojdą do porozumienia. Prowizja liczy się sama z cennika lub warunków z ogłoszenia; po uzgodnieniu możesz ją ustalić ręcznie.',
          en: 'Fill in when the parties agree. The fee is calculated from pricing or the listing terms; you can set it manually after agreement.',
        },
      },
      fields: [
        { type: 'row', fields: [
          { name: 'status', type: 'select', defaultValue: 'none', options: [
            { label: { pl: 'Brak', en: 'None' }, value: 'none' },
            { label: { pl: 'W negocjacjach', en: 'Negotiating' }, value: 'negotiating' },
            { label: { pl: 'Sfinalizowana', en: 'Closed' }, value: 'closed' },
            { label: { pl: 'Nie doszła do skutku', en: 'Fell through' }, value: 'failed' },
          ], label: { pl: 'Etap', en: 'Stage' } },
          { name: 'salePrice', type: 'number', min: 0, label: { pl: 'Cena sprzedaży', en: 'Sale price' } },
          { name: 'saleCurrency', type: 'select', options: CURRENCIES, admin: { description: { pl: 'Puste = waluta ogłoszenia.', en: 'Empty = listing currency.' } }, label: { pl: 'Waluta', en: 'Currency' } },
          { name: 'closedAt', type: 'date', admin: { condition: (_, s) => s?.status === 'closed' }, label: { pl: 'Data finalizacji', en: 'Closed on' } },
        ] },
        { type: 'row', fields: [
          { name: 'commissionManual', type: 'checkbox', label: { pl: 'Prowizja ustalona ręcznie (po uzgodnieniu)', en: 'Fee set manually (agreed)' } },
          { name: 'commissionDue', type: 'number', min: 0, admin: { readOnly: false, description: { pl: 'Wyliczana automatycznie. Żeby wpisać inną kwotę, zaznacz „ustalona ręcznie”.', en: 'Calculated automatically unless set manually.' } }, label: { pl: 'Prowizja należna', en: 'Fee due' } },
          { name: 'commissionCurrency', type: 'text', admin: { readOnly: true }, label: { pl: 'Waluta prowizji', en: 'Fee currency' } },
        ] },
        { name: 'commissionBasis', type: 'text', admin: { readOnly: true }, label: { pl: 'Podstawa wyliczenia', en: 'Calculation basis' } },
        { name: 'commissionNote', type: 'textarea', label: { pl: 'Ustalenia (np. aneks z dnia…, kto uzgodnił)', en: 'Agreement notes' } },
        { name: 'invoice', type: 'relationship', relationTo: 'invoices', label: { pl: 'Faktura za prowizję', en: 'Commission invoice' } },
      ],
    },
    {
      name: 'messages',
      type: 'join',
      collection: 'messages',
      on: 'conversation',
      defaultSort: 'createdAt',
      defaultLimit: 100,
      // Wiadomości (także zatrzymane) pokazuje Komunikator; tu tylko przycisk przejścia
      admin: { disabled: true },
      label: { pl: 'Wiadomości (także zatrzymane)', en: 'Messages (including held)' },
    },
  ],
}
