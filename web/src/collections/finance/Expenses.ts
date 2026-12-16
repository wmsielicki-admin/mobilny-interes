import type { CollectionConfig } from 'payload'

import { roles } from '../../access/roles'
import { CURRENCIES } from '../../lib/options'

export const Expenses: CollectionConfig = {
  slug: 'expenses',
  labels: { singular: { pl: 'Koszt', en: 'Expense' }, plural: { pl: 'Koszty', en: 'Expenses' } },
  admin: {
    useAsTitle: 'description',
    defaultColumns: ['date', 'description', 'vendor', 'category', 'amountGross', 'currency', 'paid'],
    group: { pl: 'Finanse', en: 'Finance' },
  },
  access: {
    read: roles('finance', 'marketing'),
    create: roles('finance', 'marketing'),
    update: roles('finance'),
    delete: roles('admin'),
  },
  hooks: {
    beforeChange: [
      ({ data }) => {
        if (typeof data.amountNet === 'number') {
          data.amountGross = Math.round((data.amountNet + (data.vatAmount ?? 0)) * 100) / 100
        }
        return data
      },
    ],
  },
  fields: [
    { type: 'row', fields: [
      { name: 'date', type: 'date', required: true, defaultValue: () => new Date().toISOString(), label: { pl: 'Data', en: 'Date' } },
      { name: 'description', type: 'text', required: true, label: { pl: 'Opis', en: 'Description' } },
      { name: 'vendor', type: 'relationship', relationTo: 'contacts', label: { pl: 'Dostawca', en: 'Vendor' } },
    ] },
    { type: 'row', fields: [
      { name: 'category', type: 'select', required: true, options: [
        { label: { pl: 'Marketing i reklama', en: 'Marketing & ads' }, value: 'marketing' },
        { label: { pl: 'Hosting i oprogramowanie', en: 'Hosting & software' }, value: 'software' },
        { label: { pl: 'Usługi prawne', en: 'Legal' }, value: 'legal' },
        { label: { pl: 'Księgowość', en: 'Accounting' }, value: 'accounting' },
        { label: { pl: 'Prowizje partnerów', en: 'Partner commissions' }, value: 'commissions' },
        { label: { pl: 'Podróże', en: 'Travel' }, value: 'travel' },
        { label: { pl: 'Biuro', en: 'Office' }, value: 'office' },
        { label: { pl: 'Inne', en: 'Other' }, value: 'other' },
      ], label: { pl: 'Kategoria', en: 'Category' } },
      { name: 'campaign', type: 'relationship', relationTo: 'campaigns', admin: { condition: (d) => d?.category === 'marketing' }, label: { pl: 'Kampania', en: 'Campaign' } },
    ] },
    { type: 'row', fields: [
      { name: 'amountNet', type: 'number', required: true, label: { pl: 'Kwota netto', en: 'Net amount' } },
      { name: 'vatAmount', type: 'number', defaultValue: 0, label: { pl: 'VAT', en: 'VAT' } },
      { name: 'amountGross', type: 'number', admin: { readOnly: true }, label: { pl: 'Brutto', en: 'Gross' } },
      { name: 'currency', type: 'select', options: CURRENCIES, defaultValue: 'EUR', label: { pl: 'Waluta', en: 'Currency' } },
    ] },
    { name: 'receipt', type: 'upload', relationTo: 'documents', label: { pl: 'Faktura / paragon', en: 'Receipt' } },
    { name: 'paid', type: 'checkbox', admin: { position: 'sidebar' }, label: { pl: 'Opłacone', en: 'Paid' } },
    { name: 'recurring', type: 'select', admin: { position: 'sidebar' }, options: [
      { label: { pl: 'Jednorazowy', en: 'One-off' }, value: 'none' },
      { label: { pl: 'Miesięczny', en: 'Monthly' }, value: 'monthly' },
      { label: { pl: 'Roczny', en: 'Yearly' }, value: 'yearly' },
    ], defaultValue: 'none', label: { pl: 'Cykliczność', en: 'Recurring' } },
    { name: 'bookedByAccountant', type: 'checkbox', admin: { position: 'sidebar' }, label: { pl: 'Zaksięgowane', en: 'Booked by accountant' } },
  ],
}
