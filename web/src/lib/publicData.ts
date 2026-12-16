import { unstable_cache } from 'next/cache'
import type { Where } from 'payload'
import { cache } from 'react'

import { getPayloadClient } from './payload'
import { findListingsSorted, type SortKey } from './listingSort'
import type { Locale } from './i18n'

/**
 * Publiczne dane stron (oferty, poradniki, ustawienia) trzymane w pamięci podręcznej serwera.
 *
 * Baza (Supabase) jest daleko od serwera aplikacji, więc każde zapytanie kosztuje kilkaset
 * milisekund. Te same dane widzą wszyscy niezalogowani goście, więc pobieramy je raz i
 * odświeżamy, gdy ktoś coś zmieni w panelu albo kreatorze (hooki w src/hooks/revalidate.ts),
 * a dodatkowo najpóźniej co 5 minut.
 *
 * Zapytania idą z uprawnieniami anonimowego gościa (overrideAccess: false, bez użytkownika),
 * więc w pamięci podręcznej nigdy nie lądują pola poufne, np. dane kontaktowe sprzedającego.
 */

export const TAGS = {
  listings: 'listings',
  posts: 'posts',
  settings: 'site-settings',
} as const

const REVALIDATE = 300

const anon = { overrideAccess: false as const }

/**
 * Brak wyniku zgłaszamy wyjątkiem, bo unstable_cache nie zapisuje wyjątków. Dzięki temu losowe,
 * nieistniejące adresy (np. od botów) nie zapełniają pamięci podręcznej pustymi wpisami.
 */
class NotFound extends Error {}
const orNull = async <T>(p: Promise<T>): Promise<T | null> => {
  try {
    return await p
  } catch (e) {
    if (e instanceof NotFound) return null
    throw e
  }
}

export const getSiteSettings = unstable_cache(
  async (locale: Locale) => {
    const payload = await getPayloadClient()
    return payload.findGlobal({ slug: 'site-settings', locale, ...anon })
  },
  ['site-settings'],
  { tags: [TAGS.settings], revalidate: REVALIDATE },
)

export const getLatestListings = unstable_cache(
  async (locale: Locale, limit: number) => {
    const payload = await getPayloadClient()
    const res = await payload.find({
      collection: 'listings',
      where: { status: { equals: 'published' } },
      sort: '-featured,-publishedAt',
      limit,
      depth: 1,
      locale,
      pagination: false,
      ...anon,
    })
    return res.docs
  },
  ['latest-listings'],
  { tags: [TAGS.listings], revalidate: REVALIDATE },
)

type SearchOpts = { where: Where; sort: SortKey; page: number; limit: number; locale: Locale }

const searchListingsCached = unstable_cache(
  async (opts: SearchOpts) => {
    const payload = await getPayloadClient()
    return findListingsSorted(payload, { ...opts, ...anon })
  },
  ['search-listings'],
  { tags: [TAGS.listings], revalidate: REVALIDATE },
)

/**
 * Wyszukiwanie ofert. Zapamiętujemy tylko filtry z list wyboru (branża, kraj, powód, sortowanie,
 * pierwsze strony): takich kombinacji jest skończenie wiele. Wpisany tekst i budżet idą prosto
 * do bazy, żeby dowolne wartości w adresie nie zapełniały pamięci podręcznej.
 */
export async function searchListings(opts: SearchOpts, cacheable: boolean) {
  if (cacheable && opts.page <= 10) return searchListingsCached(opts)
  const payload = await getPayloadClient()
  return findListingsSorted(payload, { ...opts, ...anon })
}

/** Oferta widziana przez anonimowego gościa (tylko statusy publiczne, bez pól poufnych). */
const getPublicListingCached = unstable_cache(
  async (slug: string, locale: Locale) => {
    const payload = await getPayloadClient()
    const res = await payload.find({ collection: 'listings', where: { slug: { equals: slug } }, limit: 1, depth: 1, locale, pagination: false, ...anon })
    if (!res.docs[0]) throw new NotFound()
    return res.docs[0]
  },
  ['public-listing'],
  { tags: [TAGS.listings], revalidate: REVALIDATE },
)
export const getPublicListing = (slug: string, locale: Locale) => orNull(getPublicListingCached(slug, locale))

export const getPublishedPosts = unstable_cache(
  async (locale: Locale) => {
    const payload = await getPayloadClient()
    const res = await payload.find({ collection: 'posts', where: { _status: { equals: 'published' } }, sort: '-publishedAt', limit: 30, depth: 1, locale, pagination: false, ...anon })
    return res.docs
  },
  ['published-posts'],
  { tags: [TAGS.posts], revalidate: REVALIDATE },
)

const getPublishedPostCached = unstable_cache(
  async (slug: string, locale: Locale) => {
    const payload = await getPayloadClient()
    const res = await payload.find({ collection: 'posts', where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] }, limit: 1, depth: 1, locale, pagination: false, ...anon })
    if (!res.docs[0]) throw new NotFound()
    return res.docs[0]
  },
  ['published-post'],
  { tags: [TAGS.posts], revalidate: REVALIDATE },
)

/** Metadane i treść strony pytają o ten sam wpis: w obrębie jednego żądania liczymy go raz. */
export const getPublishedPost = cache((slug: string, locale: Locale) => orNull(getPublishedPostCached(slug, locale)))
