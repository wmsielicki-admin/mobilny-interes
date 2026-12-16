import type { CollectionConfig } from 'payload'

import { roles } from '../../access/roles'

/** Kalendarz publikacji: posty do social mediów, newslettery, artykuły. */
export const ContentPlan: CollectionConfig = {
  slug: 'content-plan',
  labels: { singular: { pl: 'Publikacja', en: 'Scheduled post' }, plural: { pl: 'Kalendarz publikacji', en: 'Content calendar' } },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['publishAt', 'title', 'channel', 'status', 'language'],
    group: { pl: 'Treści i marketing', en: 'Content & marketing' },
  },
  defaultSort: 'publishAt',
  access: { read: roles('marketing', 'editor'), create: roles('marketing', 'editor'), update: roles('marketing', 'editor'), delete: roles('marketing') },
  fields: [
    { type: 'row', fields: [
      { name: 'title', type: 'text', required: true, label: { pl: 'Tytuł roboczy', en: 'Working title' } },
      { name: 'channel', type: 'relationship', relationTo: 'channels', required: true, label: { pl: 'Kanał', en: 'Channel' } },
      { name: 'campaign', type: 'relationship', relationTo: 'campaigns', label: { pl: 'Kampania', en: 'Campaign' } },
    ] },
    { type: 'row', fields: [
      { name: 'publishAt', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } }, label: { pl: 'Data publikacji', en: 'Publish at' } },
      { name: 'language', type: 'select', options: ['en', 'pl', 'de', 'es'], defaultValue: 'en', label: { pl: 'Język', en: 'Language' } },
    ] },
    { name: 'copy', type: 'textarea', label: { pl: 'Treść posta', en: 'Copy' } },
    { name: 'media', type: 'upload', relationTo: 'media', hasMany: true, label: { pl: 'Grafiki / wideo', en: 'Media' } },
    { name: 'relatedListing', type: 'relationship', relationTo: 'listings', label: { pl: 'Promowane ogłoszenie', en: 'Promoted listing' } },
    { name: 'relatedPost', type: 'relationship', relationTo: 'posts', label: { pl: 'Promowany artykuł', en: 'Promoted article' } },
    { name: 'status', type: 'select', defaultValue: 'idea', admin: { position: 'sidebar', components: { Cell: '/components/admin/StatusCell' } }, options: [
      { label: { pl: 'Pomysł', en: 'Idea' }, value: 'idea' },
      { label: { pl: 'W przygotowaniu', en: 'Drafting' }, value: 'draft' },
      { label: { pl: 'Do akceptacji', en: 'For approval' }, value: 'review' },
      { label: { pl: 'Zaplanowane', en: 'Scheduled' }, value: 'scheduled' },
      { label: { pl: 'Opublikowane', en: 'Published' }, value: 'published' },
    ], label: { pl: 'Status', en: 'Status' } },
    { name: 'publishedUrl', type: 'text', admin: { position: 'sidebar' }, label: { pl: 'Link do publikacji', en: 'Published URL' } },
    { name: 'assignee', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar' }, label: { pl: 'Odpowiedzialny', en: 'Assignee' } },
  ],
}
