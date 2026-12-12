import { MapPin } from 'lucide-react'
import Link from 'next/link'

import type { Listing, Media } from '@/payload-types'
import { formatPrice } from '@/lib/payload'
import { INDUSTRIES, SALE_REASONS, industryImage, labelOf } from '@/lib/options'

export const listingImage = (l: Listing) => {
  const img = (l.images?.[0] ?? null) as Media | null
  if (img && typeof img === 'object' && img.url) return { src: img.sizes?.card?.url || img.url, alt: img.alt }
  return { src: industryImage(l.industry), alt: '' }
}

export function ListingCard({ l }: { l: Listing }) {
  const img = listingImage(l)
  return (
    <Link href={`/listings/${l.slug}`} className="card">
      <div className="card-img">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img.src} alt={img.alt} width={800} height={500} loading="lazy" />
        {l.status === 'under_offer' && <em className="badge">Under offer</em>}
        {l.status === 'sold' && <em className="badge">Sold</em>}
        {l.featured && l.status === 'published' && <em className="badge accent">Featured</em>}
      </div>
      <div className="card-body">
        <div className="meta"><MapPin aria-hidden size={14} /> {[l.city, l.country].filter(Boolean).join(', ')}</div>
        <h3>{l.title}</h3>
        <div className="price">{l.priceOnRequest ? 'Price on request' : formatPrice(l.askingPrice, l.currency)}</div>
        <div className="tags">
          <span>{labelOf(INDUSTRIES, l.industry)}</span>
          {l.reasonForSale && <span>{labelOf(SALE_REASONS, l.reasonForSale)}</span>}
          {l.visaEligible && <span>Visa-friendly</span>}
        </div>
      </div>
    </Link>
  )
}
