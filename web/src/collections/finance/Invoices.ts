import { APIError, type CollectionConfig } from 'payload'

import { roles } from '../../access/roles'
import { VAT_NOTES, computeInvoiceTotals } from '../../lib/invoice'
import { CURRENCIES } from '../../lib/options'

/**
 * Rozliczenie VAT operatora z Malty (dyrektywa 2006/112/WE, maltańska ustawa o VAT Cap. 406):
 * - domestic: klient na Malcie, stawka domyślna z „Danych firmy” (18%)
 * - eu_b2b: firma z innego kraju UE z numerem VAT, odwrotne obciążenie (art. 44 i 196), 0%
 * - eu_b2c: konsument z innego kraju UE, stawka kraju klienta przez OSS (usługi elektroniczne, art. 58)
 * - non_eu: klient spoza UE, usługa poza zakresem VAT UE, 0%
 */
export const VAT_TREATMENTS = [
  { label: { pl: 'Krajowa (Malta)', en: 'Domestic (Malta)' }, value: 'domestic' },
  { label: { pl: 'Firma z UE: odwrotne obciążenie', en: 'EU business: reverse charge' }, value: 'eu_b2b' },
  { label: { pl: 'Konsument z UE: OSS', en: 'EU consumer: OSS' }, value: 'eu_b2c' },
  { label: { pl: 'Klient spoza UE', en: 'Outside the EU' }, value: 'non_eu' },
]


type Item = { quantity?: number; unitPrice?: number; vatRate?: number | null; lineNet?: number }

export const Invoices: CollectionConfig = {
  slug: 'invoices',
  labels: { singular: { pl: 'Faktura sprzedażowa', en: 'Invoice' }, plural: { pl: 'Faktury sprzedażowe', en: 'Invoices' } },
  admin: {
    useAsTitle: 'number',
    defaultColumns: ['number', 'customer', 'issueDate', 'totalGross', 'currency', 'status'],
    group: { pl: 'Finanse', en: 'Finance' },
    // Przycisk „Podgląd” w nagłówku dokumentu: wersja do druku / PDF
    preview: (doc) => (doc?.id ? `/print/invoice/${doc.id}` : null),
  },
  access: {
    read: roles('finance'),
    create: roles('finance'),
    update: roles('finance'),
    delete: roles('admin'),
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        // Numeracja: FV/RRRR/NNNN, kolejna w danym roku
        if (operation === 'create' && !data.number) {
          const year = new Date(data.issueDate ?? Date.now()).getFullYear()
          const { totalDocs } = await req.payload.count({
            collection: 'invoices',
            where: { number: { like: `FV/${year}/` } },
            req,
            overrideAccess: true,
          })
          data.number = `FV/${year}/${String(totalDocs + 1).padStart(4, '0')}`
        }
        // Rozliczenie VAT: stawki i adnotacja zależnie od nabywcy
        const treatment = (data.vatTreatment ?? 'domestic') as string
        const company = await req.payload.findGlobal({ slug: 'company-details', req, overrideAccess: true, depth: 0 }).catch(() => null)
        if (!data.customerVatId && data.customer) {
          const customer = await req.payload.findByID({ collection: 'contacts', id: data.customer, req, overrideAccess: true, depth: 0 }).catch(() => null)
          if (customer?.taxId) data.customerVatId = customer.taxId
        }
        for (const item of (data.items ?? []) as Item[]) {
          if (treatment === 'eu_b2b' || treatment === 'non_eu') item.vatRate = 0
          else if (item.vatRate == null) item.vatRate = treatment === 'domestic' ? (company?.defaultVatRate ?? 18) : null
        }
        data.vatNote = VAT_NOTES[treatment] ?? ''
        // Faktury wystawionej nie da się zapisać bez danych sprzedawcy i (przy odwrotnym obciążeniu) numeru VAT nabywcy
        if (data.status && data.status !== 'draft' && data.status !== 'cancelled') {
          if (!company?.legalName || !company?.address || !company?.taxId) {
            throw new APIError('Uzupełnij Ustawienia > Dane firmy (nazwa, adres, numer VAT), zanim wystawisz fakturę.', 400, null, true)
          }
          if (treatment === 'eu_b2b' && !String(data.customerVatId ?? '').trim()) {
            throw new APIError('Odwrotne obciążenie wymaga numeru VAT nabywcy (sprawdź go w VIES).', 400, null, true)
          }
          if (treatment === 'eu_b2c' && ((data.items ?? []) as Item[]).some((i) => !i.vatRate)) {
            throw new APIError('Przy OSS podaj stawkę VAT kraju klienta w każdej pozycji.', 400, null, true)
          }
        }
        // Kwoty z pozycji; VAT liczony w grupach stawek, tak samo jak na podglądzie i wydruku
        const totals = computeInvoiceTotals(data.items)
        ;(data.items ?? []).forEach((item: { lineNet?: number }, i: number) => {
          item.lineNet = totals.lines[i].lineNet
        })
        data.totalNet = totals.totalNet
        data.totalVat = totals.totalVat
        data.totalGross = totals.totalGross
        if (data.status === 'paid' && !data.paidAt) data.paidAt = new Date().toISOString()
        return data
      },
    ],
  },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: { pl: 'Dane faktury', en: 'Invoice' },
          fields: [
            { type: 'row', fields: [
              { name: 'number', type: 'text', unique: true, admin: { description: { pl: 'Nadawany automatycznie, jeśli puste.', en: 'Auto-assigned if empty.' } }, label: { pl: 'Numer', en: 'Number' } },
              { name: 'issueDate', type: 'date', required: true, defaultValue: () => new Date().toISOString(), label: { pl: 'Data wystawienia', en: 'Issue date' } },
              { name: 'saleDate', type: 'date', label: { pl: 'Data sprzedaży', en: 'Sale date' } },
              { name: 'dueDate', type: 'date', label: { pl: 'Termin płatności', en: 'Due date' } },
            ] },
            { type: 'row', fields: [
              { name: 'customer', type: 'relationship', relationTo: 'contacts', required: true, label: { pl: 'Nabywca', en: 'Customer' } },
              { name: 'currency', type: 'select', options: CURRENCIES, defaultValue: 'EUR', required: true, label: { pl: 'Waluta', en: 'Currency' } },
              { name: 'revenueType', type: 'select', options: [
                { label: { pl: 'Buyer Pass', en: 'Buyer Pass' }, value: 'buyer_pass' },
                { label: { pl: 'Abonament brokera', en: 'Broker subscription' }, value: 'broker' },
                { label: { pl: 'Wyróżnienie ogłoszenia', en: 'Featured listing' }, value: 'featured' },
                { label: { pl: 'Usługi partnerskie', en: 'Partner services' }, value: 'partner' },
                { label: { pl: 'Success fee', en: 'Success fee' }, value: 'success_fee' },
                { label: { pl: 'Inne', en: 'Other' }, value: 'other' },
              ], label: { pl: 'Rodzaj przychodu', en: 'Revenue type' } },
            ] },
            {
              name: 'items',
              type: 'array',
              minRows: 1,
              label: { pl: 'Pozycje', en: 'Line items' },
              labels: { singular: { pl: 'pozycję', en: 'line item' }, plural: { pl: 'Pozycje', en: 'Line items' } },
              fields: [
                { type: 'row', fields: [
                  { name: 'description', type: 'text', required: true, label: { pl: 'Opis', en: 'Description' } },
                  { name: 'quantity', type: 'number', defaultValue: 1, min: 0, label: { pl: 'Ilość', en: 'Qty' } },
                  { name: 'unitPrice', type: 'number', required: true, label: { pl: 'Cena netto', en: 'Unit price (net)' } },
                  { name: 'vatRate', type: 'number', min: 0, max: 30, admin: { description: { pl: 'Puste = stawka domyślna', en: 'Empty = default rate' } }, label: { pl: 'VAT %', en: 'VAT %' } },
                  { name: 'lineNet', type: 'number', admin: { readOnly: true }, label: { pl: 'Wartość netto', en: 'Line net' } },
                ] },
              ],
            },
            { type: 'row', fields: [
              { name: 'totalNet', type: 'number', admin: { readOnly: true }, label: { pl: 'Razem netto', en: 'Total net' } },
              { name: 'totalVat', type: 'number', admin: { readOnly: true }, label: { pl: 'VAT', en: 'VAT' } },
              { name: 'totalGross', type: 'number', admin: { readOnly: true }, label: { pl: 'Razem brutto', en: 'Total gross' } },
            ] },
            { type: 'row', fields: [
              { name: 'vatTreatment', type: 'select', options: VAT_TREATMENTS, defaultValue: 'domestic', label: { pl: 'Rozliczenie VAT', en: 'VAT treatment' } },
              { name: 'customerVatId', type: 'text', label: { pl: 'Numer VAT nabywcy', en: 'Customer VAT no.' }, admin: { description: { pl: 'Pobierany z kontaktu. Przy odwrotnym obciążeniu sprawdź w VIES.', en: 'Taken from the contact. Check in VIES for reverse charge.' } } },
            ] },
            { name: 'vatNote', type: 'text', admin: { readOnly: true }, label: { pl: 'Adnotacja VAT na fakturze', en: 'VAT note on invoice' } },
            { name: 'notes', type: 'textarea', label: { pl: 'Uwagi na fakturze', en: 'Notes' } },
          ],
        },
        {
          label: { pl: 'Podgląd', en: 'Preview' },
          description: { pl: 'Podgląd odświeża się na bieżąco, także przed zapisem.', en: 'Updates live, before saving too.' },
          fields: [
            { name: 'preview', type: 'ui', admin: { components: { Field: '/components/admin/InvoicePreview' } } },
          ],
        },
      ],
    },
    { name: 'printActions', type: 'ui', admin: { position: 'sidebar', components: { Field: '/components/admin/InvoicePreview#InvoicePrintButton' } } },
    { name: 'status', type: 'select', defaultValue: 'draft', index: true, admin: { position: 'sidebar', components: { Cell: '/components/admin/StatusCell' } }, options: [
      { label: { pl: 'Szkic', en: 'Draft' }, value: 'draft' },
      { label: { pl: 'Wystawiona', en: 'Issued' }, value: 'issued' },
      { label: { pl: 'Opłacona', en: 'Paid' }, value: 'paid' },
      { label: { pl: 'Po terminie', en: 'Overdue' }, value: 'overdue' },
      { label: { pl: 'Anulowana', en: 'Cancelled' }, value: 'cancelled' },
    ], label: { pl: 'Status', en: 'Status' } },
    { name: 'paidAt', type: 'date', admin: { position: 'sidebar' }, label: { pl: 'Data zapłaty', en: 'Paid at' } },
    { name: 'paymentMethod', type: 'select', admin: { position: 'sidebar' }, options: [
      { label: { pl: 'Przelew bankowy', en: 'Bank transfer' }, value: 'bank_transfer' },
      { label: { pl: 'Karta (Stripe)', en: 'Card (Stripe)' }, value: 'stripe' },
      { label: 'PayPal', value: 'paypal' },
      { label: { pl: 'Gotówka', en: 'Cash' }, value: 'cash' },
      { label: { pl: 'Inna', en: 'Other' }, value: 'other' },
    ], label: { pl: 'Metoda płatności', en: 'Payment method' } },
    { name: 'pdf', type: 'upload', relationTo: 'documents', admin: { position: 'sidebar' }, label: { pl: 'PDF faktury', en: 'Invoice PDF' } },
  ],
}
