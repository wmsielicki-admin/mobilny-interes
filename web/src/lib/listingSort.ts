import type { Payload, Where } from 'payload'

import type { Listing } from '@/payload-types'
import type { Locale } from './i18n'

export const SORTS = ['newest', 'price_asc', 'price_desc', 'revenue_desc', 'profit_desc'] as const
export type SortKey = (typeof SORTS)[number]
export const isSort = (v: unknown): v is SortKey => SORTS.includes(v as SortKey)

const FIELD: Record<Exclude<SortKey, 'newest'>, { field: 'askingPrice' | 'annualRevenue' | 'annualProfit'; dir: 1 | -1 }> = {
  price_asc: { field: 'askingPrice', dir: 1 },
  price_desc: { field: 'askingPrice', dir: -1 },
  revenue_desc: { field: 'annualRevenue', dir: -1 },
  profit_desc: { field: 'annualProfit', dir: -1 },
}

/**
 * Lista ofert z sortowaniem. Oferty bez liczby (np. „cena na zapytanie”) zawsze trafiają na koniec,
 * niezależnie od kierunku. Baza ustawia puste wartości na początku przy sortowaniu malejącym,
 * dlatego dla sortowań liczbowych sortujemy lekkie dane (same liczby) w kodzie, a pełne oferty
 * pobieramy tylko dla bieżącej strony.
 */
export async function findListingsSorted(payload: Payload, opts: { where: Where; sort: SortKey; page: number; limit: number; locale: Locale; overrideAccess?: boolean }) {
  const { where, sort, page, limit, locale } = opts
  const access = opts.overrideAccess === undefined ? {} : { overrideAccess: opts.overrideAccess }
  if (sort === 'newest') {
    return payload.find({ collection: 'listings', where, sort: '-featured,-publishedAt', limit, page, depth: 1, locale, ...access })
  }
  const { field, dir } = FIELD[sort]
  const light = await payload.find({
    collection: 'listings',
    where,
    limit: 0,
    pagination: false,
    depth: 0,
    locale,
    select: { [field]: true, priceOnRequest: true, publishedAt: true },
    ...access,
  })
  const value = (l: Partial<Listing>) => {
    if (field === 'askingPrice' && l.priceOnRequest) return null
    const v = l[field]
    return typeof v === 'number' ? v : null
  }
  const ordered = [...light.docs].sort((a, b) => {
    const va = value(a)
    const vb = value(b)
    if (va === null && vb === null) return String(b.publishedAt ?? '').localeCompare(String(a.publishedAt ?? ''))
    if (va === null) return 1
    if (vb === null) return -1
    return (va - vb) * dir
  })
  const totalDocs = ordered.length
  const totalPages = Math.max(1, Math.ceil(totalDocs / limit))
  const current = Math.min(Math.max(1, page), totalPages)
  const ids = ordered.slice((current - 1) * limit, current * limit).map((d) => d.id)
  const full = ids.length
    ? await payload.find({ collection: 'listings', where: { id: { in: ids } }, limit: ids.length, depth: 1, locale, pagination: false, ...access })
    : { docs: [] as Listing[] }
  const byId = new Map(full.docs.map((d) => [d.id, d]))
  return {
    docs: ids.map((id) => byId.get(id)).filter((d): d is Listing => Boolean(d)),
    totalDocs,
    totalPages,
    page: current,
    hasPrevPage: current > 1,
    hasNextPage: current < totalPages,
  }
}
