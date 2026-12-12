import type { Where } from 'payload'

import { getPayloadClient } from '@/lib/payload'
import { INDUSTRIES, SALE_REASONS } from '@/lib/options'
import { ListingCard } from '../components/ListingCard'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Businesses for sale' }

type SP = Promise<Record<string, string | undefined>>

export default async function ListingsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page) || 1)
  const and: Where[] = [{ status: { in: ['published', 'under_offer'] } }]
  if (sp.country) and.push({ country: { like: sp.country } })
  if (sp.industry) and.push({ industry: { equals: sp.industry } })
  if (sp.reason) and.push({ reasonForSale: { equals: sp.reason } })
  if (sp.maxPrice) and.push({ askingPrice: { less_than_equal: Number(sp.maxPrice) } })
  if (sp.visa) and.push({ visaEligible: { equals: true } })
  if (sp.q) and.push({ or: [{ title: { like: sp.q } }, { summary: { like: sp.q } }] })

  const payload = await getPayloadClient()
  const res = await payload.find({ collection: 'listings', where: { and }, sort: '-featured,-publishedAt', limit: 12, page, depth: 1 })

  const qs = (p: number) => {
    const u = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][])
    u.set('page', String(p))
    return `?${u}`
  }

  return (
    <div className="wrap section">
      <h1>Businesses for sale</h1>
      <form className="filters">
        <input name="q" placeholder="Keyword" defaultValue={sp.q} />
        <input name="country" placeholder="Country" defaultValue={sp.country} />
        <select name="industry" defaultValue={sp.industry ?? ''}>
          <option value="">All industries</option>
          {INDUSTRIES.map((o) => <option key={o.value} value={o.value}>{o.label.en}</option>)}
        </select>
        <select name="reason" defaultValue={sp.reason ?? ''}>
          <option value="">Any reason</option>
          {SALE_REASONS.map((o) => <option key={o.value} value={o.value}>{o.label.en}</option>)}
        </select>
        <input name="maxPrice" placeholder="Max price" inputMode="numeric" defaultValue={sp.maxPrice} />
        <label className="check"><input type="checkbox" name="visa" value="1" defaultChecked={!!sp.visa} /> Visa-friendly</label>
        <button className="btn">Filter</button>
      </form>
      <p className="muted">{res.totalDocs} {res.totalDocs === 1 ? 'business' : 'businesses'}</p>
      {res.docs.length ? (
        <div className="cards">{res.docs.map((l) => <ListingCard key={l.id} l={l} />)}</div>
      ) : (
        <p className="empty">No businesses match these filters yet.</p>
      )}
      {res.totalPages > 1 && (
        <nav className="pager">
          {res.hasPrevPage && <a href={qs(page - 1)}>← Previous</a>}
          <span>Page {page} of {res.totalPages}</span>
          {res.hasNextPage && <a href={qs(page + 1)}>Next →</a>}
        </nav>
      )}
    </div>
  )
}
