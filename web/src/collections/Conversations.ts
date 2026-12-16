import type { CollectionConfig, Where } from 'payload'

import { hasRole, isStaffUser, roles } from '../access/roles'

/**
 * Rozmowy kupujący–sprzedający w komunikatorze portalu (jedna na parę ogłoszenie + kupujący).
 * Użytkownicy nie zapisują tu nic bezpośrednio: wszystko idzie przez src/lib/messenger.ts (filtr kontaktów).
 * Moderator może odblokować wymianę kontaktów, gdy sprzedający podpisze potwierdzenie,
 * że kupującego przedstawił portal (podstawa prowizji).
 */
export const Conversations: CollectionConfig = {
  slug: 'conversations',
  labels: { singular: { pl: 'Rozmowa', en: 'Conversation' }, plural: { pl: 'Rozmowy (komunikator)', en: 'Conversations (messenger)' } },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'buyer', 'seller', 'status', 'blockedAttempts', 'contactUnlocked', 'lastMessageAt'],
    group: { pl: 'Giełda firm', en: 'Marketplace' },
    description: {
      pl: 'Rozmowy kupujących ze sprzedającymi. Wiadomości z danymi kontaktowymi są zatrzymywane. Status „Do sprawdzenia” = co najmniej 3 próby podania kontaktu.',
      en: 'Buyer–seller conversations. Messages with contact details are held back. “Needs review” = at least 3 attempts to share contact details.',
    },
  },
  access: {
    create: ({ req }) => isStaffUser(req.user) || req.context?.messenger === true,
    read: ({ req }) => {
      if (hasRole(req.user, 'moderator')) return true
      if (!req.user) return false
      const mine: Where = { or: [{ buyer: { equals: req.user.id } }, { seller: { equals: req.user.id } }] }
      return mine
    },
    update: ({ req }) => hasRole(req.user, 'moderator') || req.context?.messenger === true,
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
      name: 'messages',
      type: 'join',
      collection: 'messages',
      on: 'conversation',
      defaultSort: 'createdAt',
      defaultLimit: 100,
      admin: { defaultColumns: ['createdAt', 'sender', 'status', 'flags', 'body'] },
      label: { pl: 'Wiadomości (także zatrzymane)', en: 'Messages (including held)' },
    },
  ],
}
