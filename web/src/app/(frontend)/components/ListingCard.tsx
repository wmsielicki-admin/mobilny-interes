import { MapPin } from 'lucide-react'
import Link from 'next/link'

import type { Listing, Media } from '@/payload-types'
import { dict, href, type Locale } from '@/lib/i18n'
import { formatPrice } from '@/lib/payload'
import { INDUSTRIES, SALE_REASONS, industryImage, labelOf } from '@/lib/options'

export const listingImage = (l: Listing) => {
  const img = (l.images?.[0] ?? null) as Media | null
  if (img && typeof img === 'object' && img.url) return { src: img.sizes?.card?.url || img.url, alt: img.alt }
  return { src: industryImage(l.industry), alt: '' }
}

export function ListingCard({ l, locale }: { l: Listing; locale: Locale }) {
  const t = dict(locale).listings
  const img = listingImage(l)
  return (
    <Link href={href(locale, `/listings/${l.slug}`)} className="card">
      <div className="card-img">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img.src} alt={img.alt} width={800} height={500} loading="lazy" />
        {l.status === 'under_offer' && <em className="badge">{t.underOffer}</em>}
        {l.status === 'sold' && <em className="badge">{t.sold}</em>}
        {l.featured && l.status === 'published' && <em className="badge accent">{t.featured}</em>}
      </div>
      <div className="card-body">
        <div className="meta"><MapPin aria-hidden size={14} /> {[l.city, l.country].filter(Boolean).join(', ')}</div>
        <h3>{l.title}</h3>
        <div className="price">{l.priceOnRequest ? t.priceOnRequest : formatPrice(l.askingPrice, l.currency, locale)}</div>
        <div className="tags">
          <span>{labelOf(INDUSTRIES, l.industry, locale)}</span>
          {l.reasonForSale && <span>{labelOf(SALE_REASONS, l.reasonForSale, locale)}</span>}
          {l.visaEligible && <span>{t.visaFriendly}</span>}
        </div>
      </div>
    </Link>
  )
}
