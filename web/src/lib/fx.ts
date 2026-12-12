/**
 * Kursy walut NBP (tabele A i B, średni kurs w złotych). Używane do pokazywania cen w złotówkach
 * w polskiej wersji. Kursy trzymamy w pamięci 6 godzin; gdy NBP nie odpowiada, używamy ostatnich
 * znanych lub orientacyjnych wartości.
 */
export type Rates = Record<string, number> // ile złotych za 1 jednostkę waluty

const FALLBACK: Rates = { PLN: 1, EUR: 4.25, USD: 3.95, GBP: 5.05, CHF: 4.5, AED: 1.08 }
const TTL = 6 * 60 * 60 * 1000
let cache: { at: number; rates: Rates; date?: string } | null = null

async function table(t: 'A' | 'B') {
  const res = await fetch(`https://api.nbp.pl/api/exchangerates/tables/${t}/?format=json`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(4000),
    next: { revalidate: 21600 },
  })
  if (!res.ok) throw new Error(`NBP ${t}: ${res.status}`)
  const [data] = (await res.json()) as { effectiveDate: string; rates: { code: string; mid: number }[] }[]
  return data
}

export async function getRates(): Promise<{ rates: Rates; date?: string }> {
  if (cache && Date.now() - cache.at < TTL) return cache
  try {
    const [a, b] = await Promise.allSettled([table('A'), table('B')])
    const rates: Rates = { ...FALLBACK }
    let date: string | undefined
    for (const r of [b, a]) {
      if (r.status !== 'fulfilled') continue
      for (const x of r.value.rates) if (x.mid > 0) rates[x.code] = x.mid
      date = date ?? r.value.effectiveDate
    }
    if (a.status === 'rejected' && b.status === 'rejected') throw a.reason
    cache = { at: Date.now(), rates, date: a.status === 'fulfilled' ? a.value.effectiveDate : date }
    return cache
  } catch {
    return cache ?? { rates: FALLBACK }
  }
}

export const toPln = (value: number, currency: string | null | undefined, rates: Rates) => {
  const r = rates[(currency || 'EUR').toUpperCase()]
  return r ? value * r : null
}
