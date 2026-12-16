import type { Payload } from 'payload'

import { getRates, toPln } from './fx'
import { commissionFor, pricingFrom, type ListingTerms, type PricingSettings } from './pricing'

/** Cennik z panelu (Ustawienia > Cennik), a bez niego cennik domyślny. */
export async function loadPricing(payload: Payload): Promise<PricingSettings> {
  const doc = await payload.findGlobal({ slug: 'pricing', overrideAccess: true, depth: 0 }).catch(() => null)
  return pricingFrom(doc as Parameters<typeof pricingFrom>[0])
}

/** Cena w walucie cennika (kurs NBP; dla tej samej waluty bez przeliczenia). */
export async function inPricingCurrency(price: number, currency: string | null | undefined, pricing: PricingSettings) {
  const from = currency || pricing.currency
  if (from === pricing.currency) return { value: price, rate: 1 }
  const { rates } = await getRates()
  const pln = toPln(price, from, rates) ?? price
  const value = pricing.currency === 'PLN' ? pln : pln / (rates[pricing.currency] ?? 1)
  return { value: Math.round(value), rate: value / price }
}

/** Prowizja od ceny w walucie oferty, liczona i podana w walucie cennika. */
export async function commissionForDeal(payload: Payload, price: number, currency: string | null | undefined, terms: ListingTerms | null | undefined) {
  const pricing = await loadPricing(payload)
  const { value, rate } = await inPricingCurrency(price, currency, pricing)
  const res = commissionFor(value, terms, pricing)
  const fx = rate !== 1 ? ` · ${new Intl.NumberFormat('pl-PL').format(value)} ${pricing.currency} po kursie NBP` : ''
  return { ...res, currency: pricing.currency, basis: `${res.basis}${fx}` }
}
