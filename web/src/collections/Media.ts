import type { CollectionConfig } from 'payload'

import { objectKeyField } from '../fields/objectKey'

import { isLoggedIn, isStaff } from '../access/roles'
import { revalidateAfterChange, revalidateAfterDelete } from '../hooks/revalidate'

/** Publiczne zdjęcia (ogłoszenia, blog, materiały promocyjne). */
export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: { pl: 'Plik medialny', en: 'Media' }, plural: { pl: 'Media', en: 'Media' } },
  admin: { group: { pl: 'Treści i marketing', en: 'Content & marketing' } },
  access: {
    read: () => true,
    create: isLoggedIn,
    update: isStaff,
    delete: isStaff,
  },
  // Zdjęcia są pokazywane na kartach ofert i we wpisach
  hooks: {
    afterChange: [revalidateAfterChange('listings', 'posts')],
    afterDelete: [revalidateAfterDelete('listings', 'posts')],
  },
  fields: [
    objectKeyField,
    { name: 'alt', type: 'text', required: true, label: { pl: 'Tekst alternatywny', en: 'Alt text' } },
    { name: 'credit', type: 'text', label: { pl: 'Autor / źródło', en: 'Credit' } },
    {
      name: 'tags',
      type: 'select',
      hasMany: true,
      options: ['listing', 'blog', 'social', 'ads', 'brand'],
      label: { pl: 'Tagi', en: 'Tags' },
    },
    {
      name: 'sha256',
      type: 'text',
      index: true,
      admin: { readOnly: true, hidden: true },
      label: { pl: 'Odcisk pliku', en: 'File fingerprint' },
    },
  ],
  upload: {
    // Tylko zdjęcia rastrowe: bez SVG/XML, które mogą zawierać skrypty
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'],
    imageSizes: [
      { name: 'thumbnail', width: 400, height: 300, position: 'centre' },
      { name: 'card', width: 800, height: 600, position: 'centre' },
      { name: 'social', width: 1200, height: 630, position: 'centre' },
    ],
    adminThumbnail: 'thumbnail',
  },
}
