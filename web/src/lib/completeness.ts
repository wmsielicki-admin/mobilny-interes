// Wskaźnik kompletności ogłoszenia (0–100). Ten sam wynik liczy kreator (na żywo) i serwer (przy zapisie).

type Rich = { root?: { children?: unknown[] } } | string | null | undefined

/** Tekst z pola richText (Lexical) albo zwykłego tekstu. */
export const plainText = (v: Rich): string => {
  if (!v) return ''
  if (typeof v === 'string') return v
  const out: string[] = []
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return
    const node = n as { text?: string; children?: unknown[] }
    if (typeof node.text === 'string') out.push(node.text)
    node.children?.forEach(walk)
    if (node.children) out.push('\n')
  }
  walk(v.root)
  return out.join('').trim()
}

export const MIN_DESCRIPTION = 300
export const MIN_PHOTOS = 4
export const MAX_PHOTOS = 10

export type CompletenessInput = {
  title?: string | null
  summary?: string | null
  description?: Rich
  images?: unknown[] | null
  imageCount?: number
  city?: string | null
  askingPrice?: number | null
  priceOnRequest?: boolean | null
  financialHistory?: { revenue?: number | null; profit?: number | null }[] | null
  employees?: number | null
  employeeCostsMonthly?: number | null
  rentMonthly?: number | null
  utilitiesMonthly?: number | null
  otherCostsMonthly?: number | null
  yearFounded?: number | null
  legalForm?: string | null
  dealType?: string | null
  premisesType?: string | null
  premisesArea?: number | null
  equipment?: string | null
  customerBase?: string | null
  reasonForSale?: string | null
  handoverWeeks?: number | null
  documents?: string[] | null
}

const has = (v: unknown) => v !== null && v !== undefined && v !== '' && !(typeof v === 'number' && Number.isNaN(v))

export type CompletenessKey =
  | 'title' | 'summary' | 'description' | 'photos' | 'city' | 'price' | 'history' | 'employees' | 'staffCosts' | 'fixedCosts'
  | 'founded' | 'legalForm' | 'dealType' | 'premises' | 'area' | 'equipment' | 'customers' | 'reason' | 'handover' | 'documents'

/** Wynik 0–100 i lista brakujących elementów (od najcenniejszych). */
export function completenessDetail(l: CompletenessInput): { score: number; missing: CompletenessKey[] } {
  const photos = l.imageCount ?? l.images?.length ?? 0
  const years = (l.financialHistory ?? []).filter((r) => has(r?.revenue) || has(r?.profit)).length
  const desc = plainText(l.description).length
  const items: [CompletenessKey, number, boolean | number][] = [
    ['title', 5, has(l.title)],
    ['summary', 5, has(l.summary)],
    ['description', 10, desc >= MIN_DESCRIPTION ? 1 : desc / MIN_DESCRIPTION],
    ['photos', 15, Math.min(photos, MIN_PHOTOS) / MIN_PHOTOS],
    ['city', 3, has(l.city)],
    ['price', 8, has(l.askingPrice) || Boolean(l.priceOnRequest)],
    ['history', 15, Math.min(years, 3) / 3],
    ['employees', 4, has(l.employees)],
    ['staffCosts', 4, has(l.employeeCostsMonthly) || l.employees === 0],
    ['fixedCosts', 6, has(l.rentMonthly) || has(l.utilitiesMonthly) || has(l.otherCostsMonthly)],
    ['founded', 4, has(l.yearFounded)],
    ['legalForm', 3, has(l.legalForm)],
    ['dealType', 3, has(l.dealType)],
    ['premises', 4, has(l.premisesType)],
    ['area', 2, has(l.premisesArea) || l.premisesType === 'none'],
    ['equipment', 4, has(l.equipment)],
    ['customers', 4, has(l.customerBase)],
    ['reason', 3, has(l.reasonForSale)],
    ['handover', 3, has(l.handoverWeeks)],
    ['documents', 6, Math.min(l.documents?.length ?? 0, 2) / 2],
  ]
  const val = (v: boolean | number) => (typeof v === 'number' ? Math.max(0, Math.min(1, v)) : v ? 1 : 0)
  const total = items.reduce((a, [, w]) => a + w, 0)
  const got = items.reduce((a, [, w, v]) => a + w * val(v), 0)
  const missing = items
    .filter(([, , v]) => val(v) < 1)
    .sort((x, y) => y[1] * (1 - val(y[2])) - x[1] * (1 - val(x[2])))
    .map(([k]) => k)
  return { score: Math.round((got / total) * 100), missing }
}

export const completenessOf = (l: CompletenessInput) => completenessDetail(l).score

/** Polski NIP: 10 cyfr z sumą kontrolną. */
export const isValidNip = (raw: string) => {
  const d = raw.replace(/^PL/i, '').replace(/[\s-]/g, '')
  if (!/^\d{10}$/.test(d)) return false
  const w = [6, 5, 7, 2, 3, 4, 5, 6, 7]
  const sum = w.reduce((a, x, i) => a + x * Number(d[i]), 0)
  return sum % 11 === Number(d[9])
}

/** Numer rejestrowy: dla Polski poprawny NIP, dla innych krajów 5–20 znaków (litery, cyfry, myślniki). */
export const isValidRegistration = (raw: string, country: string) => {
  const v = raw.trim()
  if (country === 'PL') return isValidNip(v)
  return /^[A-Za-z0-9][A-Za-z0-9 ./-]{3,24}$/.test(v) && /\d/.test(v)
}
