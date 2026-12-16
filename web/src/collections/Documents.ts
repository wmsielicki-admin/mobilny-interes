import type { CollectionConfig } from 'payload'

import { objectKeyField } from '../fields/objectKey'

import { roles } from '../access/roles'

/** Prywatne dokumenty: faktury kosztowe, umowy, NDA. Widoczne tylko dla zespołu. */
export const Documents: CollectionConfig = {
  slug: 'documents',
  labels: { singular: { pl: 'Dokument', en: 'Document' }, plural: { pl: 'Dokumenty', en: 'Documents' } },
  admin: { group: { pl: 'Finanse', en: 'Finance' }, useAsTitle: 'title' },
  // Dokumenty firmowe (umowy, faktury kosztowe): finanse i administratorzy
  access: { read: roles('finance'), create: roles('finance'), update: roles('finance'), delete: roles('admin') },
  fields: [
    objectKeyField,
    { name: 'title', type: 'text', required: true, label: { pl: 'Tytuł', en: 'Title' } },
    {
      name: 'kind',
      type: 'select',
      options: [
        { label: { pl: 'Faktura kosztowa / paragon', en: 'Receipt / bill' }, value: 'receipt' },
        { label: { pl: 'Umowa', en: 'Contract' }, value: 'contract' },
        { label: { pl: 'NDA', en: 'NDA' }, value: 'nda' },
        { label: { pl: 'Inne', en: 'Other' }, value: 'other' },
      ],
      label: { pl: 'Rodzaj', en: 'Kind' },
    },
  ],
  upload: {
    mimeTypes: ['application/pdf', 'image/*'],
  },
}
