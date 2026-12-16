import type { CollectionConfig } from 'payload'

import { isStaffUser, roles } from '../access/roles'
import { INDUSTRIES } from '../lib/options'
import { inBackground } from '../lib/email'
import { notifyTeam } from '../lib/notify'

export const EXPERIENCE = [
  { label: { pl: 'Bez doświadczenia w branży', en: 'No industry experience' }, value: 'none' },
  { label: { pl: 'Trochę doświadczenia', en: 'Some experience' }, value: 'some' },
  { label: { pl: 'Znam branżę od środka', en: 'I know the industry well' }, value: 'expert' },
]
export const INVOLVEMENT = [
  { label: { pl: 'Sam poprowadzę firmę', en: 'I will run it myself' }, value: 'operator' },
  { label: { pl: 'Częściowo, z kierownikiem', en: 'Partly, with a manager' }, value: 'part' },
  { label: { pl: 'Jako inwestor', en: 'As an investor' }, value: 'investor' },
]
export const TIMELINE = [
  { label: { pl: 'Jak najszybciej', en: 'As soon as possible' }, value: 'asap' },
  { label: { pl: 'W ciągu 3–6 miesięcy', en: 'Within 3–6 months' }, value: '3_6' },
  { label: { pl: 'W ciągu roku', en: 'Within a year' }, value: '12' },
  { label: { pl: 'Na razie się rozglądam', en: 'Just looking for now' }, value: 'later' },
]

/** Leady z kalkulatora kupującego: budżet, preferencje, wyliczenia i dopasowane oferty. */
export const BuyerLeads: CollectionConfig = {
  slug: 'buyer-leads',
  labels: { singular: { pl: 'Lead z kalkulatora', en: 'Calculator lead' }, plural: { pl: 'Leady z kalkulatora', en: 'Calculator leads' } },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'email', 'maxPrice', 'industries', 'timeline', 'status', 'createdAt'],
    group: { pl: 'Klienci', en: 'Customers' },
  },
  access: {
    create: ({ req }) => isStaffUser(req.user) || req.context?.publicForm === true,
    read: roles('moderator', 'marketing'),
    update: roles('moderator', 'marketing'),
    delete: roles('admin'),
  },
  hooks: {
    beforeChange: [
      ({ data, operation, req }) => {
        if (operation === 'create' && !isStaffUser(req.user)) {
          data.status = 'new'
          if (req.user) data.user = req.user.id
        }
        return data
      },
    ],
    afterChange: [
      // Każdy lead zakłada albo odświeża kontakt w CRM
      async ({ doc, operation, req }) => {
        if (operation !== 'create' || !doc.email) return doc
        // Zgoda marketingowa tylko, gdy ją zaznaczono; brak zaznaczenia nie odbiera wcześniejszej zgody
        const consent = doc.marketingConsent ? { marketingConsent: true, marketingConsentAt: new Date().toISOString(), marketingConsentSource: 'calculator', unsubscribedAt: null } : {}
        const existing = await req.payload.find({ collection: 'contacts', where: { email: { equals: doc.email } }, limit: 1, req, overrideAccess: true })
        if (existing.docs.length) {
          const tags = new Set([...(existing.docs[0].tags ?? []), 'kalkulator'])
          await req.payload.update({ collection: 'contacts', id: existing.docs[0].id, data: { lastActivityAt: new Date().toISOString(), tags: [...tags], ...consent }, req, overrideAccess: true })
        } else {
          await req.payload.create({
            collection: 'contacts',
            data: { name: doc.name, email: doc.email, phone: doc.phone, type: 'person', lifecycle: 'lead', source: 'kalkulator', tags: ['kalkulator', 'kupujący'], lastActivityAt: new Date().toISOString(), ...consent },
            req,
            overrideAccess: true,
          })
        }
        return doc
      },
      async ({ doc, operation, req, context }) => {
        if (operation !== 'create' || isStaffUser(req.user) || context?.skipEmail) return doc
        const money = (v?: number | null) => (v == null ? null : `${Math.round(v).toLocaleString('pl-PL')} zł`)
        inBackground(() => notifyTeam(req.payload, {
          subject: `Nowy kupujący z kalkulatora: ${doc.name}`,
          intro: 'Ktoś wypełnił kalkulator kupującego i zostawił kontakt.',
          rows: [
            ['Imię i nazwisko', doc.name],
            ['E-mail', doc.email],
            ['Telefon', doc.phone],
            ['Maks. cena firmy', money(doc.maxPrice)],
            ['Min. roczny zysk', money(doc.minProfit)],
            ['Region', doc.region],
            ['Wiadomość', doc.message],
          ],
          adminPath: `/admin/collections/buyer-leads/${doc.id}`,
          replyTo: doc.email,
        }))
        return doc
      },
    ],
  },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', required: true, label: { pl: 'Imię i nazwisko', en: 'Name' } },
        { name: 'email', type: 'email', required: true, label: 'E-mail' },
        { name: 'phone', type: 'text', label: { pl: 'Telefon', en: 'Phone' } },
      ],
    },
    {
      type: 'collapsible',
      label: { pl: 'Budżet i wyliczenia (PLN)', en: 'Budget and results (PLN)' },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'capital', type: 'number', label: { pl: 'Własne środki', en: 'Own funds' }, admin: { components: { Cell: '/components/admin/MoneyCell' } } },
            { name: 'financingPct', type: 'number', label: { pl: 'Finansowanie (%)', en: 'Financing (%)' } },
            { name: 'income', type: 'number', label: { pl: 'Oczekiwany dochód / mies.', en: 'Expected income / month' }, admin: { components: { Cell: '/components/admin/MoneyCell' } } },
          ],
        },
        {
          type: 'row',
          fields: [
            { name: 'maxPrice', type: 'number', label: { pl: 'Maks. cena firmy', en: 'Max price' }, admin: { components: { Cell: '/components/admin/MoneyCell' } } },
            { name: 'minProfit', type: 'number', label: { pl: 'Min. roczny zysk firmy', en: 'Min. annual profit' }, admin: { components: { Cell: '/components/admin/MoneyCell' } } },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: { pl: 'Czego szuka', en: 'Looking for' },
      fields: [
        { name: 'industries', type: 'select', hasMany: true, options: INDUSTRIES, label: { pl: 'Branże', en: 'Industries' } },
        { name: 'countries', type: 'text', hasMany: true, label: { pl: 'Kraje (kody)', en: 'Countries (codes)' } },
        { name: 'region', type: 'text', label: { pl: 'Miasto / region', en: 'City / region' } },
        {
          type: 'row',
          fields: [
            { name: 'experience', type: 'select', options: EXPERIENCE, label: { pl: 'Doświadczenie', en: 'Experience' } },
            { name: 'involvement', type: 'select', options: INVOLVEMENT, label: { pl: 'Zaangażowanie', en: 'Involvement' } },
            { name: 'timeline', type: 'select', options: TIMELINE, label: { pl: 'Kiedy', en: 'Timeline' } },
          ],
        },
        { name: 'relocating', type: 'checkbox', label: { pl: 'Przeprowadza się do innego kraju', en: 'Relocating to another country' } },
        { name: 'marketingConsent', type: 'checkbox', admin: { readOnly: true }, label: { pl: 'Zgoda na e-maile z ofertami', en: 'Agreed to listing e-mails' } },
        { name: 'message', type: 'textarea', label: { pl: 'Wiadomość', en: 'Message' } },
        { name: 'matches', type: 'relationship', relationTo: 'listings', hasMany: true, label: { pl: 'Dopasowane oferty', en: 'Matched listings' } },
      ],
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'new',
      admin: { position: 'sidebar', components: { Cell: '/components/admin/StatusCell' } },
      options: [
        { label: { pl: 'Nowy', en: 'New' }, value: 'new' },
        { label: { pl: 'W kontakcie', en: 'Contacted' }, value: 'in_progress' },
        { label: { pl: 'Zakwalifikowany', en: 'Qualified' }, value: 'qualified' },
        { label: { pl: 'Zamknięty', en: 'Closed' }, value: 'closed' },
      ],
      label: { pl: 'Status', en: 'Status' },
    },
    { name: 'user', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar', readOnly: true }, label: { pl: 'Konto', en: 'Account' } },
    { name: 'locale', type: 'text', admin: { position: 'sidebar', readOnly: true }, label: { pl: 'Język', en: 'Language' } },
  ],
}
