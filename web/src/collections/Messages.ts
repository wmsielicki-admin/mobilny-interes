import type { CollectionConfig, Where } from 'payload'

import { hasRole, roles } from '../access/roles'
import { CONTACT_FLAGS } from '../lib/contactFilter'

/**
 * Wiadomości komunikatora. Wiadomość zatrzymana przez filtr kontaktów (status „blocked”) widzi tylko moderator:
 * nie trafia do odbiorcy, zostaje jako ślad próby obejścia portalu.
 */
export const Messages: CollectionConfig = {
  slug: 'messages',
  labels: { singular: { pl: 'Wiadomość', en: 'Message' }, plural: { pl: 'Wiadomości (komunikator)', en: 'Messages (messenger)' } },
  admin: {
    useAsTitle: 'body',
    defaultColumns: ['createdAt', 'conversation', 'sender', 'status', 'flags', 'body'],
    group: { pl: 'Giełda firm', en: 'Marketplace' },
    // Wiadomości czyta się w Komunikatorze (widok rozmowy), osobna pozycja w menu tylko myliła
    hidden: true,
    listSearchableFields: ['body'],
  },
  access: {
    // Tylko przez komunikator (filtr kontaktów); w panelu wiadomości się nie dopisuje
    create: ({ req }) => req.context?.messenger === true,
    read: ({ req }) => {
      if (hasRole(req.user, 'moderator')) return true
      if (!req.user) return false
      const mine: Where = {
        and: [
          { or: [{ 'conversation.buyer': { equals: req.user.id } }, { 'conversation.seller': { equals: req.user.id } }] },
          { status: { not_equals: 'blocked' } },
        ],
      }
      return mine
    },
    update: roles('moderator'),
    delete: roles('admin'),
  },
  fields: [
    { name: 'conversation', type: 'relationship', relationTo: 'conversations', required: true, index: true, admin: { readOnly: true }, label: { pl: 'Rozmowa', en: 'Conversation' } },
    { name: 'sender', type: 'relationship', relationTo: 'users', admin: { readOnly: true }, label: { pl: 'Nadawca', en: 'Sender' } },
    {
      name: 'kind',
      type: 'select',
      defaultValue: 'text',
      options: [
        { label: { pl: 'Wiadomość', en: 'Message' }, value: 'text' },
        { label: { pl: 'Prośba o spotkanie', en: 'Meeting request' }, value: 'meeting' },
        { label: { pl: 'Komunikat portalu', en: 'Platform notice' }, value: 'system' },
      ],
      admin: { readOnly: true },
      label: { pl: 'Rodzaj', en: 'Kind' },
    },
    { name: 'body', type: 'textarea', required: true, admin: { readOnly: true }, label: { pl: 'Treść', en: 'Text' } },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'delivered',
      index: true,
      options: [
        { label: { pl: 'Dostarczona', en: 'Delivered' }, value: 'delivered' },
        { label: { pl: 'Zatrzymana (kontakt)', en: 'Held (contact details)' }, value: 'blocked' },
      ],
      admin: { position: 'sidebar', components: { Cell: '/components/admin/StatusCell' } },
      label: { pl: 'Status', en: 'Status' },
    },
    {
      name: 'flags',
      type: 'select',
      hasMany: true,
      options: CONTACT_FLAGS.map((f) => ({ value: f.value, label: f.label })),
      admin: { readOnly: true, position: 'sidebar' },
      label: { pl: 'Wykryto', en: 'Detected' },
    },
  ],
}
