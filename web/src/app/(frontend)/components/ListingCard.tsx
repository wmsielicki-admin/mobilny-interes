import Link from 'next/link'

import type { Listing, Media } from '@/payload-types'
import { formatPrice } from '@/lib/payload'
import { INDUSTRIES, SALE_REASONS, labelOf } from '@/lib/options'

export function ListingCard({ l }: { l: Listing }) {
  const img = (l.images?.[0] ?? null) as Media | null
  return (
    <Link href={`/listings/${l.slug}`} className="card">
      <div className="card-img">
        {img && typeof img === 'object' && img.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img.sizes?.card?.url || img.url} alt={img.alt} />
        ) : (
          <span>{labelOf(INDUSTRIES, l.industry)}</span>
        )}
        {l.status === 'under_offer' && <em className="badge">Under offer</em>}
        {l.status === 'sold' && <em className="badge">Sold</em>}
        {l.featured && l.status === 'published' && <em className="badge gold">Featured</em>}
      </div>
      <div className="card-body">
        <div className="meta">{labelOf(INDUSTRIES, l.industry)} · {[l.city, l.country].filter(Boolean).join(', ')}</div>
        <h3>{l.title}</h3>
        <div className="price">{l.priceOnRequest ? 'Price on request' : formatPrice(l.askingPrice, l.currency)}</div>
        <div className="tags">
          {l.reasonForSale && <span>{labelOf(SALE_REASONS, l.reasonForSale)}</span>}
          {l.visaEligible && <span>Visa-friendly</span>}
        </div>
      </div>
    </Link>
  )
}
