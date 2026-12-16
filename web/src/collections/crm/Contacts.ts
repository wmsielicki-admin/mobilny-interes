import type { CollectionConfig } from 'payload'

import { roles } from '../../access/roles'
import { unsubscribeUrl } from '../../lib/legal'

/**
 * Kontakty CRM (osoby i firmy). Zalążek pod pełny CRM: pipeline transakcji,
 * historia interakcji i afiliacja będą się do nich odwoływać.
 */
export const Contacts: CollectionConfig = {
  slug: 'contacts',
  labels: { singular: { pl: 'Kontakt', en: 'Contact' }, plural: { pl: 'Kontakty', en: 'Contacts' } },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'type', 'email', 'lifecycle', 'marketingConsent', 'lastActivityAt'],
    group: { pl: 'Klienci', en: 'Customers' },
  },
  // Dane osobowe: tylko osoby, które pracują z klientami. Finanse: tylko odczyt, żeby wybrać nabywcę
  // na fakturze (decyzja 16.12.2026, do ponownej oceny; opis w ROLE_SCOPES).
  access: { read: roles('moderator', 'marketing', 'finance'), create: roles('moderator', 'marketing'), update: roles('moderator', 'marketing'), delete: roles('admin') },
  hooks: {
    beforeChange: [
      ({ data, originalDoc }) => {
        // Data i źródło zgody przy ręcznej zmianie w panelu
        if (data.marketingConsent && !originalDoc?.marketingConsent) {
          data.marketingConsentAt ??= new Date().toISOString()
          data.marketingConsentSource ??= 'admin'
          data.unsubscribedAt = null
        }
        if (data.marketingConsent === false && originalDoc?.marketingConsent) data.unsubscribedAt ??= new Date().toISOString()
        return data
      },
    ],
  },
  fields: [
    { type: 'row', fields: [
      { name: 'name', type: 'text', required: true, label: { pl: 'Nazwa / imię i nazwisko', en: 'Name' } },
      { name: 'type', type: 'select', defaultValue: 'person', options: [
        { label: { pl: 'Osoba', en: 'Person' }, value: 'person' },
        { label: { pl: 'Firma', en: 'Company' }, value: 'company' },
      ], label: { pl: 'Typ', en: 'Type' } },
    ] },
    { type: 'row', fields: [
      { name: 'email', type: 'email', index: true, label: 'E-mail' },
      { name: 'phone', type: 'text', label: { pl: 'Telefon', en: 'Phone' } },
      { name: 'country', type: 'text', label: { pl: 'Kraj', en: 'Country' } },
    ] },
    { name: 'company', type: 'relationship', relationTo: 'contacts', filterOptions: { type: { equals: 'company' } }, admin: { condition: (d) => d?.type === 'person' }, label: { pl: 'Firma', en: 'Company' } },
    { type: 'row', fields: [
      { name: 'taxId', type: 'text', label: { pl: 'NIP / VAT ID', en: 'Tax / VAT ID' } },
      { name: 'address', type: 'textarea', label: { pl: 'Adres', en: 'Address' } },
    ] },
    { name: 'lifecycle', type: 'select', defaultValue: 'lead', admin: { position: 'sidebar' }, options: [
      { label: { pl: 'Lead', en: 'Lead' }, value: 'lead' },
      { label: { pl: 'Kupujący', en: 'Buyer' }, value: 'buyer' },
      { label: { pl: 'Sprzedający', en: 'Seller' }, value: 'seller' },
      { label: { pl: 'Broker / partner', en: 'Broker / partner' }, value: 'partner' },
      { label: { pl: 'Klient (płacący)', en: 'Customer' }, value: 'customer' },
      { label: { pl: 'Dostawca', en: 'Vendor' }, value: 'vendor' },
    ], label: { pl: 'Etap', en: 'Lifecycle' } },
    { name: 'source', type: 'text', admin: { position: 'sidebar' }, label: { pl: 'Źródło', en: 'Source' } },
    { name: 'tags', type: 'text', hasMany: true, admin: { position: 'sidebar' }, label: { pl: 'Tagi', en: 'Tags' } },
    { name: 'owner', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar' }, label: { pl: 'Opiekun', en: 'Owner' } },
    { name: 'linkedUser', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar' }, label: { pl: 'Konto na platformie', en: 'Platform account' } },
    { name: 'lastActivityAt', type: 'date', admin: { position: 'sidebar' }, label: { pl: 'Ostatnia aktywność', en: 'Last activity' } },
    {
      type: 'collapsible',
      label: { pl: 'Zgoda marketingowa', en: 'Marketing consent' },
      admin: { description: { pl: 'E-maile z ofertami wysyłaj tylko do kontaktów ze zgodą (S.L. 586.01, reg. 9). Każdy e-mail musi zawierać link wypisu.', en: 'Send marketing e-mails only to contacts with consent, always with the unsubscribe link.' } },
      fields: [
        { type: 'row', fields: [
          { name: 'marketingConsent', type: 'checkbox', index: true, label: { pl: 'Zgoda na e-maile marketingowe', en: 'Marketing e-mails allowed' } },
          { name: 'marketingConsentAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } }, label: { pl: 'Zgoda udzielona', en: 'Consent given at' } },
          { name: 'marketingConsentSource', type: 'text', admin: { readOnly: true }, label: { pl: 'Skąd zgoda', en: 'Consent source' } },
          { name: 'unsubscribedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } }, label: { pl: 'Wypisany', en: 'Unsubscribed at' } },
        ] },
        {
          name: 'unsubscribeLink',
          type: 'text',
          virtual: true,
          admin: { readOnly: true, description: { pl: 'Wklej do stopki każdego e-maila marketingowego do tej osoby.', en: 'Paste into the footer of every marketing e-mail.' } },
          label: { pl: 'Link wypisu', en: 'Unsubscribe link' },
          hooks: { afterRead: [({ data }) => (data?.id && data?.email ? unsubscribeUrl(data.id, data.email) : undefined)] },
        },
      ],
    },
    { name: 'notes', type: 'richText', label: { pl: 'Notatki', en: 'Notes' } },
  ],
}
