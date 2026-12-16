/**
 * Cennik i wyliczanie prowizji od sfinalizowanej transakcji.
 *
 * Domyślne stawki ustawia się w panelu (Ustawienia > Cennik). Dla konkretnego ogłoszenia zespół może
 * po uzgodnieniu ze sprzedającym ustawić ręcznie inne warunki (Ogłoszenie > zakładka „Warunki i prowizja”),
 * a przy finalizacji poprawić wyliczoną kwotę (Rozmowa > „Transakcja”).
 */

export type Tier = { upTo?: number | null; rate: number }

export type PricingSettings = {
  currency: string
  listingStandard: number
  listingPremium: number
  listingDays: number
  brokerMonthly: number
  tiers: Tier[]
  minimum: number
  protectionMonths: number
}

/** Cennik zatwierdzony 16.12.2026 (kwoty netto w PLN). */
export const DEFAULT_PRICING: PricingSettings = {
  currency: 'PLN',
  listingStandard: 299,
  listingPremium: 699,
  listingDays: 90,
  brokerMonthly: 499,
  tiers: [
    { upTo: 1_000_000, rate: 5 },
    { upTo: 5_000_000, rate: 3 },
    { upTo: null, rate: 2 },
  ],
  minimum: 6000,
  protectionMonths: 24,
}

export type FeeMode = 'standard' | 'percent' | 'fixed' | 'none'

/** Indywidualne warunki ogłoszenia (puste = cennik). */
export type ListingTerms = {
  feeMode?: FeeMode | null
  customRate?: number | null
  customMinimum?: number | null
  customFixed?: number | null
}

const round = (v: number) => Math.round(v * 100) / 100

/** Prowizja progowa: każda stawka dotyczy tylko części ceny w swoim przedziale. */
export function tieredCommission(price: number, tiers: Tier[]): number {
  if (!(price > 0)) return 0
  const sorted = [...tiers].sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity))
  let from = 0
  let total = 0
  for (const t of sorted) {
    const to = t.upTo ?? Infinity
    if (price > from) total += ((Math.min(price, to) - from) * t.rate) / 100
    from = to
    if (price <= to) break
  }
  return round(total)
}

export type CommissionResult = { amount: number; basis: string }

/** Prowizja należna od ceny sprzedaży, wg warunków ogłoszenia albo cennika. */
export function commissionFor(price: number, terms: ListingTerms | null | undefined, pricing: PricingSettings = DEFAULT_PRICING): CommissionResult {
  const fmt = (n: number) => new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 }).format(n)
  const mode = terms?.feeMode || 'standard'
  if (mode === 'none') return { amount: 0, basis: 'Bez prowizji (warunki indywidualne)' }
  if (mode === 'fixed') return { amount: round(terms?.customFixed ?? 0), basis: 'Stała kwota (warunki indywidualne)' }
  if (!(price > 0)) return { amount: 0, basis: 'Brak ceny sprzedaży' }
  if (mode === 'percent' && typeof terms?.customRate === 'number') {
    const min = terms.customMinimum ?? 0
    const raw = round((price * terms.customRate) / 100)
    return raw < min
      ? { amount: round(min), basis: `Minimum ${fmt(min)} ${pricing.currency} (warunki indywidualne)` }
      : { amount: raw, basis: `${fmt(terms.customRate)}% (warunki indywidualne)` }
  }
  const raw = tieredCommission(price, pricing.tiers)
  return raw < pricing.minimum
    ? { amount: round(pricing.minimum), basis: `Minimum z cennika (${fmt(pricing.minimum)} ${pricing.currency})` }
    : { amount: raw, basis: `Cennik: ${pricing.tiers.map((t) => `${fmt(t.rate)}%${t.upTo ? ` do ${fmt(t.upTo)}` : ' powyżej'}`).join(', ')}` }
}

/** Ustawienia z panelu z bezpiecznym powrotem do cennika domyślnego. */
export function pricingFrom(doc: Partial<{
  currency: string | null
  listingStandard: number | null
  listingPremium: number | null
  listingDays: number | null
  brokerMonthly: number | null
  tiers: { upTo?: number | null; rate?: number | null }[] | null
  minimum: number | null
  protectionMonths: number | null
}> | null | undefined): PricingSettings {
  const d = DEFAULT_PRICING
  const tiers = (doc?.tiers ?? []).filter((t): t is Tier => typeof t?.rate === 'number' && t.rate >= 0)
  return {
    currency: doc?.currency || d.currency,
    listingStandard: doc?.listingStandard ?? d.listingStandard,
    listingPremium: doc?.listingPremium ?? d.listingPremium,
    listingDays: doc?.listingDays ?? d.listingDays,
    brokerMonthly: doc?.brokerMonthly ?? d.brokerMonthly,
    tiers: tiers.length ? tiers : d.tiers,
    minimum: doc?.minimum ?? d.minimum,
    protectionMonths: doc?.protectionMonths ?? d.protectionMonths,
  }
}
