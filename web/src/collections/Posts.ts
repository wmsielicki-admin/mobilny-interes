import type { CollectionConfig } from 'payload'

import { hasRole, roles } from '../access/roles'
import { slugify } from '../lib/options'
import { revalidateAfterChange, revalidateAfterDelete } from '../hooks/revalidate'

export const Posts: CollectionConfig = {
  slug: 'posts',
  labels: { singular: { pl: 'Artykuł', en: 'Post' }, plural: { pl: 'Blog i poradniki', en: 'Blog & guides' } },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'category', '_status', 'publishedAt'],
    group: { pl: 'Treści i marketing', en: 'Content & marketing' },
  },
  versions: { drafts: { autosave: { interval: 2000 } }, maxPerDoc: 30 },
  access: {
    read: ({ req }) => (hasRole(req.user, 'editor', 'marketing') ? true : { _status: { equals: 'published' } }),
    create: roles('editor', 'marketing'),
    update: roles('editor', 'marketing'),
    delete: roles('editor'),
  },
  hooks: {
    afterChange: [revalidateAfterChange('posts')],
    afterDelete: [revalidateAfterDelete('posts')],
    beforeChange: [
      ({ data }) => {
        if (!data.slug && data.title) data.slug = slugify(String(data.title))
        if (data._status === 'published' && !data.publishedAt) data.publishedAt = new Date().toISOString()
        return data
      },
    ],
  },
  fields: [
    { name: 'title', type: 'text', required: true, localized: true, label: { pl: 'Tytuł', en: 'Title' } },
    { name: 'excerpt', type: 'textarea', localized: true, label: { pl: 'Zajawka', en: 'Excerpt' } },
    { name: 'coverImage', type: 'upload', relationTo: 'media', label: { pl: 'Zdjęcie główne', en: 'Cover image' } },
    { name: 'content', type: 'richText', localized: true, label: { pl: 'Treść', en: 'Content' } },
    {
      name: 'seo',
      type: 'group',
      label: 'SEO',
      fields: [
        { name: 'metaTitle', type: 'text', localized: true },
        { name: 'metaDescription', type: 'textarea', localized: true },
      ],
    },
    { name: 'slug', type: 'text', unique: true, index: true, admin: { position: 'sidebar' } },
    {
      name: 'category',
      type: 'select',
      admin: { position: 'sidebar' },
      options: [
        { label: { pl: 'Poradnik kupującego', en: 'Buyer guide' }, value: 'buyer' },
        { label: { pl: 'Poradnik sprzedającego', en: 'Seller guide' }, value: 'seller' },
        { label: { pl: 'Kraje i wizy', en: 'Countries & visas' }, value: 'countries' },
        { label: { pl: 'Historie przejęć', en: 'Success stories' }, value: 'stories' },
        { label: { pl: 'Aktualności', en: 'News' }, value: 'news' },
      ],
      label: { pl: 'Kategoria', en: 'Category' },
    },
    { name: 'publishedAt', type: 'date', admin: { position: 'sidebar' }, label: { pl: 'Data publikacji', en: 'Published at' } },
    { name: 'author', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar' }, label: { pl: 'Autor', en: 'Author' } },
  ],
}
