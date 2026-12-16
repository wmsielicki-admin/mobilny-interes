import type { CollectionConfig } from 'payload'

import { roles } from '../../access/roles'

/**
 * Kontakty CRM (osoby i firmy). Zalążek pod pełny CRM: pipeline transakcji,
 * historia interakcji i afiliacja będą się do nich odwoływać.
 */
export const Contacts: CollectionConfig = {
  slug: 'contacts',
  labels: { singular: { pl: 'Kontakt', en: 'Contact' }, plural: { pl: 'Kontakty', en: 'Contacts' } },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'type', 'email', 'lifecycle', 'country', 'lastActivityAt'],
    group: { pl: 'CRM', en: 'CRM' },
  },
  // Dane osobowe: tylko osoby, które pracują z klientami. Finanse: tylko odczyt, żeby wybrać nabywcę
  // na fakturze (decyzja 16.12.2026, do ponownej oceny; opis w ROLE_SCOPES).
  access: { read: roles('moderator', 'marketing', 'finance'), create: roles('moderator', 'marketing'), update: roles('moderator', 'marketing'), delete: roles('admin') },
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
    { name: 'notes', type: 'richText', label: { pl: 'Notatki', en: 'Notes' } },
  ],
}
