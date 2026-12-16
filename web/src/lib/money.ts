import type { Rates } from './fx'
import { toPln } from './fx'

type Lang = 'pl' | 'en'

const fmt = (value: number, currency: string, locale: Lang) => {
  try {
    return new Intl.NumberFormat(locale === 'pl' ? 'pl-PL' : 'en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value)
  } catch {
    return `${Math.round(value)} ${currency}`
  }
}

/** Zaokrąglenie przeliczonej kwoty, żeby nie udawać dokładności, której kurs nie daje. */
const roundNice = (v: number) => {
  const a = Math.abs(v)
  const step = a >= 1_000_000 ? 10_000 : a >= 100_000 ? 1_000 : a >= 10_000 ? 100 : 10
  return Math.round(v / step) * step
}

/**
 * Kwota do pokazania. W polskiej wersji główna kwota jest w złotych (przeliczona kursem NBP,
 * z dopiskiem „ok.”), a kwota w walucie ogłoszenia jest obok jako druga. W angielskiej wersji
 * pokazujemy walutę ogłoszenia.
 */
export function money(value: number | null | undefined, currency: string | null | undefined, locale: Lang, rates?: Rates) {
  if (value == null) return null
  const cur = (currency || 'EUR').toUpperCase()
  if (locale !== 'pl' || cur === 'PLN' || !rates) return { main: fmt(value, cur, locale), original: null as string | null }
  const pln = toPln(value, cur, rates)
  if (pln == null) return { main: fmt(value, cur, locale), original: null }
  return { main: `ok. ${fmt(roundNice(pln), 'PLN', 'pl')}`, original: fmt(value, cur, 'pl') }
}

/** Tekst jednej linii, np. w tabeli faktów: „ok. 786 000 zł (185 000 €)”. */
export function moneyText(value: number | null | undefined, currency: string | null | undefined, locale: Lang, rates?: Rates) {
  const m = money(value, currency, locale, rates)
  if (!m) return null
  return m.original ? `${m.main} (${m.original})` : m.main
}
