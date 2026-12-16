import type { Where } from 'payload'

import { href } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { getCurrentUser } from '@/lib/payload'
import { isSort, SORTS } from '@/lib/listingSort'
import { searchListings } from '@/lib/publicData'
import { getRates } from '@/lib/fx'
import { CountrySelect } from '../components/CountrySelect'
import { CURRENCIES, INDUSTRIES, SALE_REASONS } from '@/lib/options'
import { countryCodeFromName } from '@/lib/countries'
import { ListingCard } from '../components/ListingCard'
import { SortSelect } from '../components/SortSelect'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.listings.title }
}

type SP = Promise<Record<string, string | undefined>>

export default async function ListingsPage({ searchParams }: { searchParams: SP }) {
  const { locale, t } = await getT()
  const L = t.listings
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page) || 1)
  const and: Where[] = [{ status: { in: ['published', 'under_offer'] } }]
  const country = countryCodeFromName(sp.country)
  if (country) and.push({ country: { equals: country } })
  // Nieznana wartość w adresie (stary link, literówka) nie może wywołać błędu bazy: pomijamy filtr
  if (sp.industry && INDUSTRIES.some((o) => o.value === sp.industry)) and.push({ industry: { equals: sp.industry } })
  if (sp.reason && SALE_REASONS.some((o) => o.value === sp.reason)) and.push({ reasonForSale: { equals: sp.reason } })
  const { rates, date: fxDate } = await getRates()
  const maxPrice = Number(sp.maxPrice)
  if (maxPrice > 0) {
    // Budżet jest w złotych (PL) albo w euro (EN): przeliczamy go na walutę każdej oferty
    const budgetPln = locale === 'pl' ? maxPrice : maxPrice * (rates.EUR ?? 1)
    const perCurrency: Where[] = CURRENCIES.map((c): Where => {
      const inCurrency: Where = { currency: { equals: c.value } }
      const underBudget: Where = { askingPrice: { less_than_equal: budgetPln / (rates[c.value] ?? 1) } }
      return { and: [inCurrency, underBudget] }
    })
    and.push({ or: perCurrency })
  }
  if (sp.visa) and.push({ visaEligible: { equals: true } })
  if (sp.q) and.push({ or: [{ title: { like: sp.q } }, { summary: { like: sp.q } }] })

  const sort = isSort(sp.sort) ? sp.sort : 'newest'
  const [res, user] = await Promise.all([
    searchListings({ where: { and }, sort, page, limit: 12, locale }, !sp.q && !(maxPrice > 0)),
    getCurrentUser(),
  ])
  const saved = new Set((user?.savedListings ?? []).map((l) => (typeof l === 'object' ? l.id : l)))
  const filterParams = Object.entries(sp).filter(([k, v]) => v && k !== 'page' && k !== 'sort') as [string, string][]

  const qs = (p: number) => {
    const u = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][])
    u.set('page', String(p))
    return `?${u}`
  }

  return (
    <>
      <div className="page-head">
        <div className="shell">
          <h1>{L.title}</h1>
          <p className="muted">{L.count(res.totalDocs)}</p>
        </div>
      </div>
      <div className="shell">
        <form className="filters" action={href(locale, '/listings')} role="search" aria-label={L.filterLabel}>
          <input name="q" placeholder={L.keyword} aria-label={L.keyword} defaultValue={sp.q} />
          <CountrySelect locale={locale} value={country ?? ''} empty={t.wizard.countryOther} ariaLabel={t.search.country} />
          <select name="industry" aria-label={t.search.industry} defaultValue={sp.industry ?? ''}>
            <option value="">{t.search.allIndustries}</option>
            {INDUSTRIES.map((o) => <option key={o.value} value={o.value}>{o.label[locale]}</option>)}
          </select>
          <select name="reason" aria-label={L.reason} defaultValue={sp.reason ?? ''}>
            <option value="">{L.anyReason}</option>
            {SALE_REASONS.map((o) => <option key={o.value} value={o.value}>{o.label[locale]}</option>)}
          </select>
          <input name="maxPrice" placeholder={L.maxPricePl} aria-label={L.maxPricePl} inputMode="numeric" defaultValue={sp.maxPrice} />
          <label className="check"><input type="checkbox" name="visa" value="1" defaultChecked={!!sp.visa} /> {L.visa}</label>
          {sort !== 'newest' && <input type="hidden" name="sort" value={sort} />}
          <button className="button primary-dark">{L.filter}</button>
        </form>
        <form className="sortbar" action={href(locale, '/listings')}>
          {filterParams.map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <SortSelect name="sort" value={sort} label={L.sortLabel} options={SORTS.map((k) => ({ value: k, label: L.sort[k] }))}>
            <noscript><button className="button small secondary">{L.sortLabel}</button></noscript>
          </SortSelect>
        </form>
        {res.docs.length ? (
          <div className="cards">{res.docs.map((l) => <ListingCard key={l.id} l={l} locale={locale} saved={saved.has(l.id)} rates={rates} />)}</div>
        ) : (
          <p className="empty">{L.none}</p>
        )}
        {locale === 'pl' && res.docs.length > 0 && <p className="muted fx-note">{t.listing.fxNote(fxDate)}</p>}
        {res.totalPages > 1 && (
          <nav className="pager" aria-label="Pagination">
            {res.hasPrevPage && <a href={qs(page - 1)}>{L.prev}</a>}
            <span>{L.page(page, res.totalPages)}</span>
            {res.hasNextPage && <a href={qs(page + 1)}>{L.next}</a>}
          </nav>
        )}
      </div>
    </>
  )
}
