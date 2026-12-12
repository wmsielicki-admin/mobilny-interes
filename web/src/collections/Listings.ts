import type { CollectionConfig, Where } from 'payload'

import { hasRole, isStaffUser, staffFieldOnly } from '../access/roles'
import { CURRENCIES, DEAL_TYPES, DOCUMENT_TYPES, INDUSTRIES, LEGAL_FORMS, PREMISES_TYPES, SALE_REASONS, slugify, randomCode } from '../lib/options'
import { COUNTRY_OPTIONS } from '../lib/countries'

export const LISTING_STATUSES = [
  { label: { pl: 'Szkic', en: 'Draft' }, value: 'draft' },
  { label: { pl: 'Do moderacji', en: 'Pending review' }, value: 'pending' },
  { label: { pl: 'Opublikowane', en: 'Published' }, value: 'published' },
  { label: { pl: 'W negocjacjach', en: 'Under offer' }, value: 'under_offer' },
  { label: { pl: 'Sprzedane', en: 'Sold' }, value: 'sold' },
  { label: { pl: 'Odrzucone', en: 'Rejected' }, value: 'rejected' },
  { label: { pl: 'Archiwum', en: 'Archived' }, value: 'archived' },
]

const PUBLIC_STATUSES = ['published', 'under_offer', 'sold']

export const Listings: CollectionConfig = {
  slug: 'listings',
  labels: { singular: { pl: 'Ogłoszenie', en: 'Listing' }, plural: { pl: 'Ogłoszenia', en: 'Listings' } },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'status', 'country', 'industry', 'askingPrice', 'featured', 'updatedAt'],
    group: { pl: 'Giełda firm', en: 'Marketplace' },
    listSearchableFields: ['title', 'city', 'country', 'ref'],
  },
  access: {
    read: ({ req }) => {
      if (isStaffUser(req.user)) return true
      const publicWhere: Where = { status: { in: PUBLIC_STATUSES } }
      if (req.user) return { or: [publicWhere, { owner: { equals: req.user.id } }] }
      return publicWhere
    },
    create: ({ req }) => Boolean(req.user),
    update: ({ req }) => {
      if (hasRole(req.user, 'editor', 'moderator')) return true
      if (req.user) return { owner: { equals: req.user.id } }
      return false
    },
    delete: ({ req }) => hasRole(req.user, 'editor', 'moderator'),
  },
  hooks: {
    beforeChange: [
      ({ data, operation, req, originalDoc, context }) => {
        // context.trusted: wywołania serwerowe (skrypty, seed), które mogą ustawić wszystko
        const staff = isStaffUser(req.user) || Boolean(context?.trusted)
        if (operation === 'create') {
          if (!data.ref) data.ref = `MI-${randomCode(6)}`
          if (!staff) {
            data.owner = req.user?.id
            data.status = 'pending'
            data.featured = false
          }
        } else if (!staff) {
          // Właściciel nie może sam publikować ani wyróżniać; każda zmiana wraca do moderacji
          data.status = originalDoc?.status === 'draft' ? 'draft' : 'pending'
          data.featured = originalDoc?.featured ?? false
        }
        if (!data.slug && data.title) data.slug = `${slugify(String(data.title))}-${String(data.ref ?? originalDoc?.ref ?? '').toLowerCase()}`
        // Historia finansowa: od najnowszego roku; przychód i zysk „roczny” = ostatni podany rok
        if (Array.isArray(data.financialHistory) && data.financialHistory.length) {
          data.financialHistory = [...data.financialHistory].sort((a, b) => (b?.year ?? 0) - (a?.year ?? 0))
          const latest = data.financialHistory.find((r: { revenue?: number | null; profit?: number | null }) => r?.revenue != null || r?.profit != null)
          if (latest) {
            if (latest.revenue != null) data.annualRevenue = latest.revenue
            if (latest.profit != null) data.annualProfit = latest.profit
          }
        }
        if (data.status === 'published' && !data.publishedAt) data.publishedAt = new Date().toISOString()
        return data
      },
    ],
  },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: { pl: 'Opis', en: 'Description' },
          fields: [
            { name: 'title', type: 'text', required: true, localized: true, label: { pl: 'Tytuł', en: 'Title' } },
            { name: 'summary', type: 'textarea', localized: true, maxLength: 300, label: { pl: 'Krótki opis', en: 'Short summary' } },
            { name: 'description', type: 'richText', localized: true, label: { pl: 'Pełny opis', en: 'Full description' } },
            { name: 'images', type: 'upload', relationTo: 'media', hasMany: true, label: { pl: 'Zdjęcia', en: 'Images' } },
          ],
        },
        {
          label: { pl: 'Firma i finanse', en: 'Business & financials' },
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'industry', type: 'select', options: INDUSTRIES, required: true, label: { pl: 'Branża', en: 'Industry' } },
                { name: 'country', type: 'select', options: COUNTRY_OPTIONS, required: true, index: true, label: { pl: 'Kraj', en: 'Country' } },
                {
                  name: 'city',
                  type: 'text',
                  localized: true,
                  label: { pl: 'Miasto / region', en: 'City / region' },
                  admin: { description: { pl: 'Nazwa w języku danej wersji, np. Lizbona / Lisbon.', en: 'Name in each language, e.g. Lizbona / Lisbon.' } },
                },
              ],
            },
            {
              type: 'row',
              fields: [
                { name: 'askingPrice', type: 'number', min: 0, index: true, admin: { components: { Cell: '/components/admin/MoneyCell' } }, label: { pl: 'Cena wywoławcza', en: 'Asking price' } },
                { name: 'currency', type: 'select', options: CURRENCIES, defaultValue: 'EUR', label: { pl: 'Waluta', en: 'Currency' } },
                { name: 'priceOnRequest', type: 'checkbox', label: { pl: 'Cena na zapytanie', en: 'Price on request' } },
              ],
            },
            {
              type: 'row',
              fields: [
                { name: 'annualRevenue', type: 'number', min: 0, label: { pl: 'Roczny przychód', en: 'Annual revenue' } },
                { name: 'annualProfit', type: 'number', label: { pl: 'Roczny zysk (EBITDA)', en: 'Annual profit (EBITDA)' } },
                { name: 'employees', type: 'number', min: 0, label: { pl: 'Liczba pracowników', en: 'Employees' } },
                {
                  name: 'employeeCostsMonthly',
                  type: 'number',
                  min: 0,
                  label: { pl: 'Koszty pracowników / mies.', en: 'Staff costs / month' },
                  admin: { description: { pl: 'Łącznie z narzutami, w walucie ogłoszenia.', en: 'Total incl. employer charges, in the listing currency.' } },
                },
                { name: 'yearFounded', type: 'number', label: { pl: 'Rok założenia', en: 'Year founded' } },
              ],
            },
            {
              type: 'row',
              fields: [
                { name: 'legalForm', type: 'select', options: LEGAL_FORMS, label: { pl: 'Forma prawna', en: 'Legal form' } },
                { name: 'dealType', type: 'select', options: DEAL_TYPES, label: { pl: 'Przedmiot sprzedaży', en: 'What is sold' } },
              ],
            },
            {
              name: 'financialHistory',
              type: 'array',
              maxRows: 5,
              label: { pl: 'Wyniki w kolejnych latach', en: 'Results by year' },
              labels: { singular: { pl: 'Rok', en: 'Year' }, plural: { pl: 'Lata', en: 'Years' } },
              admin: { description: { pl: 'Najnowszy rok ustawia też „Roczny przychód” i „Roczny zysk”.', en: 'The latest year also sets annual revenue and profit.' }, initCollapsed: false },
              fields: [
                {
                  type: 'row',
                  fields: [
                    { name: 'year', type: 'number', required: true, min: 1900, max: 2100, label: { pl: 'Rok', en: 'Year' } },
                    { name: 'revenue', type: 'number', min: 0, label: { pl: 'Przychód', en: 'Revenue' } },
                    { name: 'profit', type: 'number', label: { pl: 'Zysk', en: 'Profit' } },
                  ],
                },
              ],
            },
            {
              type: 'row',
              fields: [
                { name: 'rentMonthly', type: 'number', min: 0, label: { pl: 'Czynsz / mies.', en: 'Rent / month' } },
                { name: 'utilitiesMonthly', type: 'number', min: 0, label: { pl: 'Media / mies.', en: 'Utilities / month' } },
                {
                  name: 'otherCostsMonthly',
                  type: 'number',
                  min: 0,
                  label: { pl: 'Inne koszty stałe / mies.', en: 'Other fixed costs / month' },
                  admin: { description: { pl: 'Leasingi, ubezpieczenia, księgowość, abonamenty.', en: 'Leases, insurance, accounting, subscriptions.' } },
                },
              ],
            },
            { name: 'reasonForSale', type: 'select', options: SALE_REASONS, label: { pl: 'Powód sprzedaży', en: 'Reason for sale' } },
            { name: 'includesRealEstate', type: 'checkbox', label: { pl: 'W cenie nieruchomość', en: 'Real estate included' } },
            {
              name: 'visaEligible',
              type: 'checkbox',
              label: { pl: 'Może wspierać wizę inwestorską / pobyt', en: 'May support investor visa / residence' },
            },
            { name: 'handoverSupport', type: 'textarea', localized: true, label: { pl: 'Wsparcie przy przekazaniu', en: 'Handover support' } },
          ],
        },
        {
          label: { pl: 'Lokal i przekazanie', en: 'Premises & handover' },
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'premisesType', type: 'select', options: PREMISES_TYPES, label: { pl: 'Lokal', en: 'Premises' } },
                { name: 'premisesArea', type: 'number', min: 0, label: { pl: 'Powierzchnia (m²)', en: 'Area (m²)' } },
                {
                  name: 'leaseUntil',
                  type: 'date',
                  label: { pl: 'Umowa najmu do', en: 'Lease until' },
                  admin: { date: { pickerAppearance: 'monthOnly', displayFormat: 'MM.yyyy' }, condition: (d) => d?.premisesType === 'leased' },
                },
              ],
            },
            { name: 'equipment', type: 'textarea', localized: true, label: { pl: 'Wyposażenie i majątek w cenie', en: 'Equipment and assets included' } },
            { name: 'customerBase', type: 'textarea', localized: true, label: { pl: 'Klienci i sprzedaż', en: 'Customers and sales channels' } },
            {
              name: 'handoverWeeks',
              type: 'number',
              min: 0,
              max: 104,
              label: { pl: 'Okres przekazania i szkolenia (tygodnie)', en: 'Handover and training (weeks)' },
            },
            { name: 'documents', type: 'select', hasMany: true, options: DOCUMENT_TYPES, label: { pl: 'Dokumenty dostępne dla kupującego', en: 'Documents available to buyers' } },
          ],
        },
        {
          label: { pl: 'Kontakt (poufne)', en: 'Contact (private)' },
          description: { pl: 'Nie jest pokazywane publicznie.', en: 'Never shown publicly.' },
          fields: [
            { name: 'contactName', type: 'text', label: { pl: 'Osoba kontaktowa', en: 'Contact name' } },
            { name: 'contactEmail', type: 'email', label: { pl: 'E-mail', en: 'Email' } },
            { name: 'contactPhone', type: 'text', label: { pl: 'Telefon', en: 'Phone' } },
            { name: 'businessName', type: 'text', label: { pl: 'Nazwa firmy (poufna)', en: 'Legal business name (private)' } },
          ],
        },
      ],
    },
    // Sidebar
    { name: 'status', type: 'select', options: LISTING_STATUSES, defaultValue: 'pending', required: true, index: true, admin: { position: 'sidebar', components: { Cell: '/components/admin/StatusCell' } }, label: { pl: 'Status', en: 'Status' } },
    { name: 'ref', type: 'text', unique: true, admin: { position: 'sidebar', readOnly: true }, label: { pl: 'Numer', en: 'Reference' } },
    { name: 'slug', type: 'text', unique: true, index: true, admin: { position: 'sidebar' } },
    { name: 'featured', type: 'checkbox', access: { update: staffFieldOnly }, admin: { position: 'sidebar', components: { Cell: '/components/admin/BoolCell' } }, label: { pl: 'Wyróżnione', en: 'Featured' } },
    { name: 'featuredUntil', type: 'date', access: { update: staffFieldOnly }, admin: { position: 'sidebar', condition: (d) => Boolean(d?.featured) }, label: { pl: 'Wyróżnione do', en: 'Featured until' } },
    { name: 'owner', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar' }, access: { update: staffFieldOnly }, label: { pl: 'Właściciel konta', en: 'Owner' } },
    { name: 'broker', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar' }, access: { update: staffFieldOnly }, label: { pl: 'Broker / partner', en: 'Broker / partner' } },
    { name: 'publishedAt', type: 'date', admin: { position: 'sidebar', readOnly: true }, label: { pl: 'Data publikacji', en: 'Published at' } },
    { name: 'moderationNote', type: 'textarea', access: { read: staffFieldOnly, update: staffFieldOnly }, admin: { position: 'sidebar' }, label: { pl: 'Notatka moderatora', en: 'Moderation note' } },
  ],
}
