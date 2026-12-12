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

export const labelOf = (
  options: { label: { en: string; pl: string } | string; value: string }[],
  value?: string | null,
  locale: 'en' | 'pl' = 'en',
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
