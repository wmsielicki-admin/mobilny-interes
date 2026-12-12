import type { Where } from 'payload'

import { href } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { getPayloadClient } from '@/lib/payload'
import { INDUSTRIES, SALE_REASONS } from '@/lib/options'
import { ListingCard } from '../components/ListingCard'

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
  if (sp.country) and.push({ country: { like: sp.country } })
  if (sp.industry) and.push({ industry: { equals: sp.industry } })
  if (sp.reason) and.push({ reasonForSale: { equals: sp.reason } })
  if (sp.maxPrice && Number(sp.maxPrice) > 0) and.push({ askingPrice: { less_than_equal: Number(sp.maxPrice) } })
  if (sp.visa) and.push({ visaEligible: { equals: true } })
  if (sp.q) and.push({ or: [{ title: { like: sp.q } }, { summary: { like: sp.q } }] })

  const payload = await getPayloadClient()
  const res = await payload.find({ collection: 'listings', where: { and }, sort: '-featured,-publishedAt', limit: 12, page, depth: 1, locale })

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
          <input name="country" placeholder={t.search.country} aria-label={t.search.country} defaultValue={sp.country} />
          <select name="industry" aria-label={t.search.industry} defaultValue={sp.industry ?? ''}>
            <option value="">{t.search.allIndustries}</option>
            {INDUSTRIES.map((o) => <option key={o.value} value={o.value}>{o.label[locale]}</option>)}
          </select>
          <select name="reason" aria-label={L.reason} defaultValue={sp.reason ?? ''}>
            <option value="">{L.anyReason}</option>
            {SALE_REASONS.map((o) => <option key={o.value} value={o.value}>{o.label[locale]}</option>)}
          </select>
          <input name="maxPrice" placeholder={L.maxPrice} aria-label={L.maxPrice} inputMode="numeric" defaultValue={sp.maxPrice} />
          <label className="check"><input type="checkbox" name="visa" value="1" defaultChecked={!!sp.visa} /> {L.visa}</label>
          <button className="button primary-dark">{L.filter}</button>
        </form>
        {res.docs.length ? (
          <div className="cards">{res.docs.map((l) => <ListingCard key={l.id} l={l} locale={locale} />)}</div>
        ) : (
          <p className="empty">{L.none}</p>
        )}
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
