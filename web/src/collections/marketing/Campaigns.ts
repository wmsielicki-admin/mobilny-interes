import type { CollectionConfig } from 'payload'

import { roles } from '../../access/roles'
import { CURRENCIES, slugify } from '../../lib/options'

const SITE_URL = process.env.NEXT_PUBLIC_SERVER_URL || 'https://mobilny-interes.com'

export const Campaigns: CollectionConfig = {
  slug: 'campaigns',
  labels: { singular: { pl: 'Kampania', en: 'Campaign' }, plural: { pl: 'Kampanie', en: 'Campaigns' } },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'channel', 'status', 'startDate', 'budget', 'trackingUrl'],
    group: { pl: 'Treści i marketing', en: 'Content & marketing' },
  },
  access: { read: roles('marketing', 'finance'), create: roles('marketing'), update: roles('marketing'), delete: roles('admin') },
  hooks: {
    beforeChange: [
      async ({ data, req }) => {
        // Automatyczny link z UTM do wklejania w reklamach i postach
        let channelName = ''
        if (data.channel) {
          const ch = await req.payload.findByID({ collection: 'channels', id: data.channel, req, overrideAccess: true, depth: 0 }).catch(() => null)
          channelName = ch?.platform || ch?.name || ''
        }
        const utmSource = data.utmSource || slugify(channelName) || 'other'
        const utmMedium = data.utmMedium || 'social'
        const utmCampaign = data.utmCampaign || slugify(String(data.name ?? ''))
        data.utmSource = utmSource
        data.utmMedium = utmMedium
        data.utmCampaign = utmCampaign
        const base = data.landingUrl || SITE_URL
        try {
          const u = new URL(base, SITE_URL)
          u.searchParams.set('utm_source', utmSource)
          u.searchParams.set('utm_medium', utmMedium)
          u.searchParams.set('utm_campaign', utmCampaign)
          data.trackingUrl = u.toString()
        } catch {
          data.trackingUrl = ''
        }
        return data
      },
    ],
  },
  fields: [
    { type: 'row', fields: [
      { name: 'name', type: 'text', required: true, label: { pl: 'Nazwa', en: 'Name' } },
      { name: 'channel', type: 'relationship', relationTo: 'channels', required: true, label: { pl: 'Kanał', en: 'Channel' } },
      { name: 'audience', type: 'select', options: [
        { label: { pl: 'Kupujący', en: 'Buyers' }, value: 'buyers' },
        { label: { pl: 'Sprzedający', en: 'Sellers' }, value: 'sellers' },
        { label: { pl: 'Brokerzy / partnerzy', en: 'Brokers / partners' }, value: 'partners' },
        { label: { pl: 'Marka (ogólna)', en: 'Brand' }, value: 'brand' },
      ], label: { pl: 'Grupa docelowa', en: 'Audience' } },
    ] },
    { name: 'goal', type: 'textarea', label: { pl: 'Cel i przekaz', en: 'Goal & message' } },
    { type: 'row', fields: [
      { name: 'startDate', type: 'date', label: { pl: 'Start', en: 'Start' } },
      { name: 'endDate', type: 'date', label: { pl: 'Koniec', en: 'End' } },
      { name: 'budget', type: 'number', label: { pl: 'Budżet', en: 'Budget' } },
      { name: 'currency', type: 'select', options: CURRENCIES, defaultValue: 'EUR', label: { pl: 'Waluta', en: 'Currency' } },
    ] },
    {
      type: 'collapsible',
      label: { pl: 'Śledzenie (UTM)', en: 'Tracking (UTM)' },
      fields: [
        { name: 'landingUrl', type: 'text', label: { pl: 'Strona docelowa', en: 'Landing URL' }, admin: { description: { pl: 'Np. /listings albo pełny adres. Puste = strona główna.', en: 'E.g. /listings. Empty = homepage.' } } },
        { type: 'row', fields: [
          { name: 'utmSource', type: 'text' },
          { name: 'utmMedium', type: 'text' },
          { name: 'utmCampaign', type: 'text' },
        ] },
        { name: 'trackingUrl', type: 'text', admin: { readOnly: true }, label: { pl: 'Link do użycia', en: 'Tracking link' } },
      ],
    },
    {
      name: 'results',
      type: 'group',
      label: { pl: 'Wyniki', en: 'Results' },
      fields: [
        { type: 'row', fields: [
          { name: 'impressions', type: 'number', label: { pl: 'Wyświetlenia', en: 'Impressions' } },
          { name: 'clicks', type: 'number', label: { pl: 'Kliknięcia', en: 'Clicks' } },
          { name: 'spent', type: 'number', label: { pl: 'Wydano', en: 'Spent' } },
        ] },
        { name: 'notes', type: 'textarea', label: { pl: 'Wnioski', en: 'Learnings' } },
      ],
    },
    { name: 'status', type: 'select', defaultValue: 'planned', admin: { position: 'sidebar', components: { Cell: '/components/admin/StatusCell' } }, options: [
      { label: { pl: 'Planowana', en: 'Planned' }, value: 'planned' },
      { label: { pl: 'Aktywna', en: 'Active' }, value: 'active' },
      { label: { pl: 'Wstrzymana', en: 'Paused' }, value: 'paused' },
      { label: { pl: 'Zakończona', en: 'Finished' }, value: 'finished' },
    ], label: { pl: 'Status', en: 'Status' } },
    { name: 'creatives', type: 'upload', relationTo: 'media', hasMany: true, admin: { position: 'sidebar' }, label: { pl: 'Kreacje', en: 'Creatives' } },
  ],
}
