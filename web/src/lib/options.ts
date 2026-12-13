// Wspólne listy wyboru używane w wielu kolekcjach.

export const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'PLN', 'AED'].map((c) => ({
  label: c,
  value: c,
}))

export const INDUSTRIES = [
  { label: { en: 'Hospitality & food', pl: 'Gastronomia i hotelarstwo' }, value: 'hospitality' },
  { label: { en: 'Retail', pl: 'Handel detaliczny' }, value: 'retail' },
  { label: { en: 'Services', pl: 'Usługi' }, value: 'services' },
  { label: { en: 'Health & beauty', pl: 'Zdrowie i uroda' }, value: 'health' },
  { label: { en: 'Manufacturing & crafts', pl: 'Produkcja i rzemiosło' }, value: 'manufacturing' },
  { label: { en: 'Construction', pl: 'Budownictwo' }, value: 'construction' },
  { label: { en: 'Automotive', pl: 'Motoryzacja' }, value: 'automotive' },
  { label: { en: 'Transport & logistics', pl: 'Transport i logistyka' }, value: 'transport' },
  { label: { en: 'Tourism', pl: 'Turystyka' }, value: 'tourism' },
  { label: { en: 'IT & online', pl: 'IT i online' }, value: 'it' },
  { label: { en: 'Education', pl: 'Edukacja' }, value: 'education' },
  { label: { en: 'Agriculture', pl: 'Rolnictwo' }, value: 'agriculture' },
  { label: { en: 'Other', pl: 'Inne' }, value: 'other' },
]

export const SALE_REASONS = [
  { label: { en: 'Retirement / no successor', pl: 'Emerytura / brak następcy' }, value: 'succession' },
  { label: { en: 'Owner relocating', pl: 'Właściciel się przeprowadza' }, value: 'relocation' },
  { label: { en: 'New venture', pl: 'Nowy projekt właściciela' }, value: 'new_venture' },
  { label: { en: 'Health / personal', pl: 'Zdrowie / sprawy osobiste' }, value: 'personal' },
  { label: { en: 'Other', pl: 'Inny' }, value: 'other' },
]

export const LEGAL_FORMS = [
  { label: { en: 'Sole proprietorship', pl: 'Jednoosobowa działalność' }, value: 'sole' },
  { label: { en: 'Limited company (Ltd, LLC, GmbH)', pl: 'Spółka z o.o. (lub odpowiednik)' }, value: 'llc' },
  { label: { en: 'Partnership', pl: 'Spółka osobowa (jawna, komandytowa, cywilna)' }, value: 'partnership' },
  { label: { en: 'Joint-stock company', pl: 'Spółka akcyjna' }, value: 'jsc' },
  { label: { en: 'Other', pl: 'Inna' }, value: 'other' },
]

export const PREMISES_TYPES = [
  { label: { en: 'Leased premises', pl: 'Lokal wynajmowany' }, value: 'leased' },
  { label: { en: 'Owned premises', pl: 'Lokal własny' }, value: 'owned' },
  { label: { en: 'No premises (online / mobile)', pl: 'Bez lokalu (online / mobilnie)' }, value: 'none' },
]

export const DEAL_TYPES = [
  { label: { en: 'Sale of shares (the whole company)', pl: 'Sprzedaż udziałów (cała spółka)' }, value: 'shares' },
  { label: { en: 'Sale of business assets', pl: 'Sprzedaż przedsiębiorstwa / majątku' }, value: 'assets' },
  { label: { en: 'Open to discussion', pl: 'Do uzgodnienia' }, value: 'open' },
]

export const DOCUMENT_TYPES = [
  { label: { en: 'Financial statements', pl: 'Sprawozdania finansowe' }, value: 'financials' },
  { label: { en: 'Tax returns', pl: 'Deklaracje podatkowe' }, value: 'tax' },
  { label: { en: 'Bank statements', pl: 'Wyciągi bankowe' }, value: 'bank' },
  { label: { en: 'Lease agreement', pl: 'Umowa najmu lokalu' }, value: 'lease' },
  { label: { en: 'Licences and permits', pl: 'Licencje i pozwolenia' }, value: 'licences' },
  { label: { en: 'Equipment list', pl: 'Spis wyposażenia' }, value: 'equipment' },
  { label: { en: 'Staff and supplier contracts', pl: 'Umowy z pracownikami i dostawcami' }, value: 'contracts' },
]

export const REPORT_REASONS = [
  { label: { pl: 'Ogłoszenie wygląda na fikcyjne', en: 'Listing looks fake' }, value: 'fake' },
  { label: { pl: 'Próba oszustwa / wyłudzenia', en: 'Scam or fraud attempt' }, value: 'scam' },
  { label: { pl: 'Nieprawdziwe dane lub zdjęcia', en: 'False data or photos' }, value: 'wrong_data' },
  { label: { pl: 'Firma już sprzedana', en: 'Business already sold' }, value: 'sold' },
  { label: { pl: 'Inny powód', en: 'Other' }, value: 'other' },
]

export const labelOf = (
  options: { label: { en: string; pl: string } | string; value: string }[],
  value?: string | null,
  locale: 'en' | 'pl' = 'pl',
) => {
  const o = options.find((x) => x.value === value)
  if (!o) return value ?? ''
  return typeof o.label === 'string' ? o.label : o.label[locale]
}

export const slugify = (input: string) =>
  input
    .toString()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)

export const randomCode = (len = 8) =>
  Array.from({ length: len }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('')

/** Zdjęcie branży (public/mi/categories) używane, gdy ogłoszenie nie ma własnych zdjęć. */
const INDUSTRY_IMAGE: Record<string, string> = {
  hospitality: 'gastronomia',
  retail: 'handel',
  services: 'uslugi',
  health: 'beauty-wellness',
  manufacturing: 'produkcja',
  construction: 'budownictwo',
  automotive: 'motoryzacja',
  transport: 'uslugi',
  tourism: 'turystyka',
  it: 'e-commerce',
  education: 'uslugi',
  agriculture: 'produkcja',
  other: 'uslugi',
}
export const industryImage = (industry?: string | null) =>
  `/mi/categories/${INDUSTRY_IMAGE[industry ?? ''] ?? 'uslugi'}.webp`

/** Branże pokazywane na stronie głównej (kafelki ze zdjęciami). */
export const FEATURED_INDUSTRIES = ['hospitality', 'health', 'automotive', 'retail', 'construction', 'it', 'tourism', 'services', 'manufacturing']
