import type { CollectionConfig, FieldAccess, PayloadRequest, Where } from 'payload'

import { hasRole, isStaffUser, ownerOrStaffField, staffFieldOnly } from '../access/roles'
import { completenessOf } from '../lib/completeness'
import { CURRENCIES, DEAL_TYPES, DOCUMENT_TYPES, INDUSTRIES, LEGAL_FORMS, PREMISES_TYPES, SALE_REASONS, slugify, randomCode } from '../lib/options'
import { COUNTRY_OPTIONS } from '../lib/countries'
import { CUISINE_OPTIONS, KIND_OPTIONS } from '../lib/area/catalog'
import { getArea } from '../lib/area/service'
import { revalidateAfterChange, revalidateAfterDelete } from '../hooks/revalidate'
import { inBackground, sendSafe } from '../lib/email'
import { listingStatusEmail, notifyTeam, type MailLocale } from '../lib/notify'
import { commissionForDeal } from '../lib/pricingServer'

/** Warunki współpracy ustala zespół (admin, finanse); sprzedający widzi swoje warunki. */
const termsEdit: FieldAccess = ({ req }) => hasRole(req.user, 'finance')
const FEE_MODES = [
  { label: { pl: 'Wg cennika (progi i minimum)', en: 'Standard pricing' }, value: 'standard' },
  { label: { pl: 'Indywidualny procent', en: 'Custom percentage' }, value: 'percent' },
  { label: { pl: 'Stała kwota', en: 'Fixed amount' }, value: 'fixed' },
  { label: { pl: 'Bez prowizji', en: 'No success fee' }, value: 'none' },
]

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

/** Powody odrzucenia (uzasadnienie wg art. 17 DSA: naruszona zasada regulaminu). */
export const REJECTION_REASONS = [
  { label: { pl: 'Niekompletne dane lub zdjęcia', en: 'Incomplete data or photos' }, value: 'incomplete' },
  { label: { pl: 'Dane nie zgadzają się z dokumentami', en: 'Data does not match documents' }, value: 'unverifiable' },
  { label: { pl: 'Duplikat lub skopiowane treści', en: 'Duplicate or copied content' }, value: 'duplicate' },
  { label: { pl: 'Treść wprowadzająca w błąd', en: 'Misleading content' }, value: 'misleading' },
  { label: { pl: 'Działalność lub treść niedozwolona', en: 'Prohibited activity or content' }, value: 'prohibited' },
  { label: { pl: 'Brak prawa do sprzedaży', en: 'No right to sell' }, value: 'no_right' },
  { label: { pl: 'Inny powód', en: 'Other' }, value: 'other' },
]

/** Treść uzasadnienia dla sprzedającego: powód z listy + uwagi moderatora (DSA art. 17). */
function rejectionNote(doc: { status?: string | null; rejectionReason?: string | null; sellerMessage?: string | null }, locale: 'pl' | 'en') {
  const reason = doc.status === 'rejected' ? REJECTION_REASONS.find((r) => r.value === doc.rejectionReason)?.label[locale] : undefined
  return [reason, doc.sellerMessage].filter(Boolean).join('. ') || undefined
}

export const Listings: CollectionConfig = {
  slug: 'listings',
  labels: { singular: { pl: 'Ogłoszenie', en: 'Listing' }, plural: { pl: 'Ogłoszenia', en: 'Listings' } },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'status', 'completeness', 'flags', 'verified', 'country', 'askingPrice', 'updatedAt'],
    group: { pl: 'Giełda firm', en: 'Marketplace' },
    // Kraj jest zapisany jako kod (PT, ES), więc wyszukiwanie po nazwie kraju i tak go nie znajduje
    listSearchableFields: ['title', 'city', 'ref'],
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
    afterChange: [
      revalidateAfterChange('listings'),
      // Po publikacji przygotuj mapę okolicy w tle, żeby pierwszy gość nie czekał (tylko w działającej aplikacji)
      ({ doc, previousDoc, req }) => {
        if (process.env.NEXT_RUNTIME && doc.status === 'published' && previousDoc?.status !== 'published') {
          // Krótka zwłoka: czytamy ogłoszenie dopiero po zatwierdzeniu zapisu w bazie
          setTimeout(() => void getArea(req.payload, doc.id, 'pl', 0).catch(() => undefined), 3000)
        }
        return doc
      },
      // Nowe ogłoszenie od użytkownika czeka na moderację: dajemy znać zespołowi
      async ({ doc, previousDoc, operation, req, context }) => {
        if (!req.user || isStaffUser(req.user) || context?.trusted || context?.skipEmail) return doc
        const becamePending = doc.status === 'pending' && (operation === 'create' || previousDoc?.status !== 'pending')
        if (!becamePending) return doc
        inBackground(() => notifyTeam(req.payload, {
          subject: `${operation === 'create' ? 'Nowe ogłoszenie' : 'Zmienione ogłoszenie'} do moderacji: ${doc.title}`,
          intro: 'Ogłoszenie czeka na sprawdzenie przed publikacją.',
          rows: [
            ['Tytuł', doc.title],
            ['Numer', doc.ref],
            ['Kraj / miasto', [doc.country, doc.city].filter(Boolean).join(' · ')],
            ['Kompletność', doc.completeness != null ? `${doc.completeness}%` : null],
            ['Konto', (req.user as { email?: string }).email],
          ],
          adminPath: `/admin/collections/listings/${doc.id}`,
        }))
        return doc
      },
      // Sprzedający dostaje maila: ogłoszenie przyjęte do sprawdzenia, opublikowane albo do poprawy
      async ({ doc, previousDoc, operation, req, context }) => {
        if (context?.skipEmail || context?.trusted) return doc
        const changed = operation === 'create' || previousDoc?.status !== doc.status
        if (!changed) return doc
        const kind = doc.status === 'pending' && !isStaffUser(req.user) ? 'submitted' : doc.status === 'published' || doc.status === 'rejected' ? doc.status : null
        // Publikację i odrzucenie zgłasza tylko zmiana zrobiona przez zespół
        if (!kind || (kind !== 'submitted' && !isStaffUser(req.user))) return doc
        const ownerId = typeof doc.owner === 'object' ? doc.owner?.id : doc.owner
        if (!ownerId) return doc
        inBackground(async () => {
          const owner = (await req.payload.findByID({ collection: 'users', id: ownerId, depth: 0, overrideAccess: true }).catch(() => null)) as
            | { email?: string; preferredLanguage?: string | null; roles?: string[] | null }
            | null
          if (!owner?.email || isStaffUser({ ...owner, collection: 'users' } as never)) return false
          const locale: MailLocale = owner.preferredLanguage === 'en' ? 'en' : 'pl'
          const mail = listingStatusEmail(kind, { title: doc.title, ref: doc.ref, slug: doc.slug, note: rejectionNote(doc, locale) }, locale)
          return sendSafe(req.payload, { to: owner.email, ...mail })
        })
        return doc
      },
    ],
    afterDelete: [
      revalidateAfterDelete('listings'),
      async ({ id, req }) => {
        await req.payload.delete({ collection: 'area-analyses', where: { listingId: { equals: id } }, overrideAccess: true, req })
      },
    ],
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
            data.verified = false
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
        // Wskaźnik kompletności i data weryfikacji
        data.completeness = completenessOf({ ...(originalDoc ?? {}), ...data })
        if (data.verified && !originalDoc?.verified) data.verifiedAt = new Date().toISOString()
        if (data.verified === false) data.verifiedAt = null
        if (!staff && originalDoc) {
          data.verified = originalDoc.verified ?? false
          data.verifiedAt = originalDoc.verifiedAt
        }
        if (data.status === 'published' && !data.publishedAt) data.publishedAt = new Date().toISOString()
        // Uzasadnienie odrzucenia (art. 17 DSA): data decyzji; przy ponownym wysłaniu przez właściciela zostaje w historii
        if (data.status === 'rejected' && originalDoc?.status !== 'rejected') data.rejectedAt = new Date().toISOString()
        return data
      },
      // Podgląd prowizji przy cenie ofertowej (tylko zapis przez zespół; sprzedający tego nie widzi)
      async ({ data, req, originalDoc }) => {
        if (!hasRole(req.user, 'moderator', 'finance', 'editor')) return data
        const merged = { ...(originalDoc ?? {}), ...data }
        const price = merged.priceOnRequest ? 0 : merged.askingPrice ?? 0
        if (price <= 0 && merged.feeMode !== 'fixed' && merged.feeMode !== 'none') {
          data.commissionPreview = 'Brak ceny ofertowej'
          return data
        }
        const c = await commissionForDeal(req.payload, price, merged.currency, merged)
        data.commissionPreview = `${new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 }).format(c.amount)} ${c.currency} · ${c.basis}`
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
                { name: 'businessKind', type: 'select', options: KIND_OPTIONS, label: { pl: 'Rodzaj działalności', en: 'Type of business' }, admin: { description: { pl: 'Do analizy konkurencji. Puste = z tytułu.', en: 'For competitor analysis. Empty = from the title.' } } },
                { name: 'cuisine', type: 'select', options: CUISINE_OPTIONS, label: { pl: 'Kuchnia', en: 'Cuisine' }, admin: { condition: (d) => d?.industry === 'hospitality' || d?.industry === 'tourism', description: { pl: 'Tylko gastronomia. Puste = z tytułu.', en: 'Food businesses only. Empty = from the title.' } } },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'address',
                  type: 'text',
                  maxLength: 200,
                  access: { read: ownerOrStaffField },
                  label: { pl: 'Ulica i numer (poufne)', en: 'Street and number (private)' },
                  admin: { description: { pl: 'Nie pokazujemy publicznie, chyba że obok wybierzesz „Dokładny punkt”.', en: 'Not shown publicly unless “Exact point” is chosen.' } },
                },
                {
                  name: 'locationVisibility',
                  type: 'select',
                  defaultValue: 'area',
                  options: [
                    { label: { pl: 'Bez dokładnego miejsca', en: 'No exact location' }, value: 'area' },
                    { label: { pl: 'Dokładny punkt (zgoda sprzedającego)', en: 'Exact point (seller agreed)' }, value: 'exact' },
                  ],
                  label: { pl: 'Położenie na mapie', en: 'Location on the map' },
                  admin: { description: { pl: 'Bez zgody mapa liczy od środka miasta. Dzielnicę wpisz w „Miasto”, np. Kraków, Kazimierz.', en: 'Without consent the map is centred on the town. Add a district in “City”, e.g. Kraków, Kazimierz.' } },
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
          label: { pl: 'Warunki i prowizja', en: 'Terms & commission' },
          description: {
            pl: 'Domyślnie obowiązuje cennik (Ustawienia > Cennik). Po uzgodnieniu ze sprzedającym ustaw tu inne warunki i zapisz, na jakiej podstawie. Sprzedający widzi swoje warunki, inni użytkownicy nie.',
            en: 'Standard pricing applies by default. After agreeing other terms with the seller, set them here and note the basis.',
          },
          fields: [
            { type: 'row', fields: [
              { name: 'listingPlan', type: 'select', defaultValue: 'standard', access: { read: ownerOrStaffField, create: termsEdit, update: termsEdit }, options: [
                { label: { pl: 'Standard', en: 'Standard' }, value: 'standard' },
                { label: { pl: 'Premium', en: 'Premium' }, value: 'premium' },
                { label: { pl: 'Broker (abonament)', en: 'Broker (subscription)' }, value: 'broker' },
                { label: { pl: 'Bezpłatne (uzgodnione)', en: 'Free (agreed)' }, value: 'free' },
              ], label: { pl: 'Pakiet ogłoszenia', en: 'Listing package' } },
              { name: 'listingFee', type: 'number', min: 0, access: { read: ownerOrStaffField, create: termsEdit, update: termsEdit }, admin: { description: { pl: 'Puste = cena pakietu z cennika.', en: 'Empty = package price from pricing.' } }, label: { pl: 'Opłata za ogłoszenie (indywidualna)', en: 'Listing fee (custom)' } },
            ] },
            { type: 'row', fields: [
              { name: 'feeMode', type: 'select', defaultValue: 'standard', options: FEE_MODES, access: { read: ownerOrStaffField, create: termsEdit, update: termsEdit }, label: { pl: 'Prowizja od sprzedaży', en: 'Success fee' } },
              { name: 'customRate', type: 'number', min: 0, max: 100, access: { read: ownerOrStaffField, create: termsEdit, update: termsEdit }, admin: { condition: (d) => d?.feeMode === 'percent' }, label: { pl: 'Stawka %', en: 'Rate %' } },
              { name: 'customMinimum', type: 'number', min: 0, access: { read: ownerOrStaffField, create: termsEdit, update: termsEdit }, admin: { condition: (d) => d?.feeMode === 'percent' }, label: { pl: 'Minimum (waluta cennika)', en: 'Minimum (pricing currency)' } },
              { name: 'customFixed', type: 'number', min: 0, access: { read: ownerOrStaffField, create: termsEdit, update: termsEdit }, admin: { condition: (d) => d?.feeMode === 'fixed' }, label: { pl: 'Kwota (waluta cennika)', en: 'Amount (pricing currency)' } },
            ] },
            { type: 'row', fields: [
              { name: 'termsAgreedAt', type: 'date', access: { read: ownerOrStaffField, create: termsEdit, update: termsEdit }, admin: { condition: (d) => (d?.feeMode && d.feeMode !== 'standard') || d?.listingFee != null || ['free', 'broker'].includes(d?.listingPlan) }, label: { pl: 'Data uzgodnienia', en: 'Agreed on' } },
              { name: 'termsNote', type: 'textarea', access: { read: staffFieldOnly, create: termsEdit, update: termsEdit }, admin: { condition: (d) => (d?.feeMode && d.feeMode !== 'standard') || d?.listingFee != null || ['free', 'broker'].includes(d?.listingPlan) }, label: { pl: 'Podstawa (np. umowa z dnia…, kto uzgodnił)', en: 'Basis (e.g. agreement of…)' } },
            ] },
            { name: 'commissionPreview', type: 'text', access: { read: staffFieldOnly }, admin: { readOnly: true, description: { pl: 'Liczone przy zapisie przez zespół, od ceny ofertowej. Rzeczywistą prowizję liczymy od ceny sprzedaży w rozmowie (Transakcja).', en: 'Calculated on save from the asking price.' } }, label: { pl: 'Prowizja przy cenie ofertowej', en: 'Fee at asking price' } },
          ],
        },
        {
          label: { pl: 'Kontakt (poufne)', en: 'Contact (private)' },
          description: { pl: 'Nie jest pokazywane publicznie.', en: 'Never shown publicly.' },
          fields: [
            { name: 'contactName', type: 'text', access: { read: ownerOrStaffField }, label: { pl: 'Osoba kontaktowa', en: 'Contact name' } },
            { name: 'contactEmail', type: 'email', access: { read: ownerOrStaffField }, label: { pl: 'E-mail', en: 'Email' } },
            { name: 'contactPhone', type: 'text', access: { read: ownerOrStaffField }, label: { pl: 'Telefon', en: 'Phone' } },
            { name: 'businessName', type: 'text', access: { read: ownerOrStaffField }, label: { pl: 'Nazwa firmy (poufna)', en: 'Legal business name (private)' } },
            {
              name: 'registrationNumber',
              type: 'text',
              access: { read: ownerOrStaffField },
              label: { pl: 'NIP / numer rejestrowy (poufny)', en: 'Tax / registration number (private)' },
              admin: { description: { pl: 'Polski NIP jest sprawdzany pod kątem poprawności.', en: 'Polish NIP numbers are checksum-validated.' } },
            },
          ],
        },
      ],
    },
    // Sidebar
    { name: 'status', type: 'select', options: LISTING_STATUSES, defaultValue: 'pending', required: true, index: true, admin: { position: 'sidebar', components: { Cell: '/components/admin/StatusCell' } }, label: { pl: 'Status', en: 'Status' } },
    {
      name: 'verified',
      type: 'checkbox',
      access: { update: staffFieldOnly },
      admin: { position: 'sidebar', components: { Cell: '/components/admin/BoolCell' }, description: { pl: 'Zaznacz po sprawdzeniu dokumentów. Na stronie pojawi się odznaka „Zweryfikowana”.', en: 'Tick after checking documents. Shows a “Verified” badge.' } },
      label: { pl: 'Zweryfikowana', en: 'Verified' },
    },
    { name: 'verifiedAt', type: 'date', access: { update: staffFieldOnly }, admin: { position: 'sidebar', readOnly: true, condition: (d) => Boolean(d?.verified) }, label: { pl: 'Data weryfikacji', en: 'Verified on' } },
    {
      name: 'completeness',
      type: 'number',
      admin: { position: 'sidebar', readOnly: true, components: { Cell: '/components/admin/PercentCell' } },
      label: { pl: 'Kompletność (%)', en: 'Completeness (%)' },
    },
    {
      name: 'flags',
      type: 'select',
      hasMany: true,
      access: { read: staffFieldOnly, create: staffFieldOnly, update: staffFieldOnly },
      options: [
        { label: { pl: 'Zdjęcia użyte w innym ogłoszeniu', en: 'Photos used in another listing' }, value: 'duplicate_photos' },
        { label: { pl: 'Tekst jak w innym ogłoszeniu', en: 'Text copied from another listing' }, value: 'duplicate_text' },
        { label: { pl: 'Zgłoszone przez użytkowników', en: 'Reported by users' }, value: 'reported' },
        { label: { pl: 'Niepoprawny NIP', en: 'Invalid tax number' }, value: 'invalid_tax_id' },
      ],
      admin: { position: 'sidebar', components: { Cell: '/components/admin/FlagsCell' } },
      label: { pl: 'Sygnały ostrzegawcze', en: 'Warning signs' },
    },
    { name: 'ref', type: 'text', unique: true, admin: { position: 'sidebar', readOnly: true }, label: { pl: 'Numer', en: 'Reference' } },
    { name: 'slug', type: 'text', unique: true, index: true, admin: { position: 'sidebar' } },
    { name: 'featured', type: 'checkbox', access: { update: staffFieldOnly }, admin: { position: 'sidebar', components: { Cell: '/components/admin/BoolCell' } }, label: { pl: 'Wyróżnione', en: 'Featured' } },
    { name: 'featuredUntil', type: 'date', access: { update: staffFieldOnly }, admin: { position: 'sidebar', condition: (d) => Boolean(d?.featured) }, label: { pl: 'Wyróżnione do', en: 'Featured until' } },
    { name: 'owner', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar' }, access: { update: staffFieldOnly }, label: { pl: 'Właściciel konta', en: 'Owner' } },
    { name: 'broker', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar' }, access: { update: staffFieldOnly }, label: { pl: 'Broker / partner', en: 'Broker / partner' } },
    { name: 'publishedAt', type: 'date', admin: { position: 'sidebar', readOnly: true }, label: { pl: 'Data publikacji', en: 'Published at' } },
    { name: 'moderationNote', type: 'textarea', access: { read: staffFieldOnly, update: staffFieldOnly }, admin: { position: 'sidebar' }, label: { pl: 'Notatka moderatora', en: 'Moderation note' } },
    {
      name: 'rejectionReason',
      type: 'select',
      options: REJECTION_REASONS,
      access: { read: ownerOrStaffField, update: staffFieldOnly },
      admin: { position: 'sidebar', condition: (d) => d?.status === 'rejected' || Boolean(d?.rejectionReason) },
      label: { pl: 'Powód odrzucenia (widzi sprzedający)', en: 'Rejection reason (shown to seller)' },
      validate: (val: unknown, { siblingData, req }: { siblingData: Partial<{ status: string }>; req: PayloadRequest }) =>
        siblingData?.status === 'rejected' && !val && isStaffUser(req.user)
          ? 'Wybierz powód: sprzedający musi wiedzieć, dlaczego ogłoszenie odrzucono (DSA art. 17).'
          : true,
    },
    {
      name: 'sellerMessage',
      type: 'textarea',
      maxLength: 2000,
      access: { read: ownerOrStaffField, create: staffFieldOnly, update: staffFieldOnly },
      admin: {
        position: 'sidebar',
        description: {
          pl: 'Trafia do sprzedającego w mailu i w „Moim koncie”, gdy zmienisz status na „Odrzucone”: które fakty i co poprawić. Notatka moderatora powyżej zostaje wewnętrzna.',
          en: 'Sent to the seller by email and shown in their account when you set the status to “Rejected”: facts relied on and what to fix. The moderation note above stays internal.',
        },
      },
      label: { pl: 'Uwagi dla sprzedającego', en: 'Message to the seller' },
      validate: (val: unknown, { siblingData, req }: { siblingData: Partial<{ status: string }>; req: PayloadRequest }) =>
        siblingData?.status === 'rejected' && !(typeof val === 'string' && val.trim().length >= 10) && isStaffUser(req.user)
          ? 'Napisz uzasadnienie dla sprzedającego (min. 10 znaków, DSA art. 17).'
          : true,
    },
    { name: 'rejectedAt', type: 'date', access: { read: ownerOrStaffField, update: staffFieldOnly }, admin: { position: 'sidebar', readOnly: true, condition: (d) => Boolean(d?.rejectedAt) }, label: { pl: 'Data odrzucenia', en: 'Rejected at' } },
  ],
}
