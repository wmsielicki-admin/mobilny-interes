import type { CollectionConfig } from 'payload'

import { roles } from '../../access/roles'
import { CURRENCIES } from '../../lib/options'

export const Channels: CollectionConfig = {
  slug: 'channels',
  labels: { singular: { pl: 'Kanał promocji', en: 'Channel' }, plural: { pl: 'Kanały promocji', en: 'Channels' } },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'type', 'handle', 'monthlyBudget', 'active'],
    group: { pl: 'Treści i marketing', en: 'Content & marketing' },
  },
  access: { read: roles('marketing', 'finance'), create: roles('marketing'), update: roles('marketing'), delete: roles('admin') },
  fields: [
    { type: 'row', fields: [
      { name: 'name', type: 'text', required: true, label: { pl: 'Nazwa', en: 'Name' } },
      { name: 'type', type: 'select', required: true, options: [
        { label: { pl: 'Social media (organicznie)', en: 'Social (organic)' }, value: 'social' },
        { label: { pl: 'Reklama płatna', en: 'Paid ads' }, value: 'ads' },
        { label: { pl: 'SEO / blog', en: 'SEO / blog' }, value: 'seo' },
        { label: { pl: 'Newsletter / e-mail', en: 'Newsletter / email' }, value: 'email' },
        { label: { pl: 'Partnerzy / brokerzy', en: 'Partners / brokers' }, value: 'partners' },
        { label: { pl: 'Portale i katalogi', en: 'Portals & directories' }, value: 'portals' },
        { label: { pl: 'PR i media', en: 'PR & press' }, value: 'pr' },
        { label: { pl: 'Wydarzenia', en: 'Events' }, value: 'events' },
        { label: { pl: 'Inne', en: 'Other' }, value: 'other' },
      ], label: { pl: 'Typ', en: 'Type' } },
      { name: 'platform', type: 'select', options: ['linkedin', 'facebook', 'instagram', 'x', 'youtube', 'tiktok', 'google_ads', 'meta_ads', 'reddit', 'newsletter', 'other'], label: { pl: 'Platforma', en: 'Platform' } },
    ] },
    { type: 'row', fields: [
      { name: 'handle', type: 'text', label: { pl: 'Konto / nazwa profilu', en: 'Handle' } },
      { name: 'url', type: 'text', label: 'URL' },
    ] },
    { type: 'row', fields: [
      { name: 'monthlyBudget', type: 'number', label: { pl: 'Budżet miesięczny', en: 'Monthly budget' } },
      { name: 'currency', type: 'select', options: CURRENCIES, defaultValue: 'EUR', label: { pl: 'Waluta', en: 'Currency' } },
      { name: 'markets', type: 'text', label: { pl: 'Rynki / kraje', en: 'Markets' } },
    ] },
    { name: 'notes', type: 'textarea', label: { pl: 'Notatki (strategia, dostęp)', en: 'Notes' } },
    { name: 'active', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar' }, label: { pl: 'Aktywny', en: 'Active' } },
    { name: 'owner', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar' }, label: { pl: 'Odpowiedzialny', en: 'Owner' } },
  ],
}
