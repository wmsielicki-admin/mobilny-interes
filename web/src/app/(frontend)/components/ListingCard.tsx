import { BadgeCheck, MapPin } from 'lucide-react'
import Link from 'next/link'

import type { Listing, Media } from '@/payload-types'
import { dict, href, type Locale } from '@/lib/i18n'
import { isDemoListing } from '@/lib/demoListings'
import { countryName } from '@/lib/countries'
import type { Rates } from '@/lib/fx'
import { money } from '@/lib/money'
import { SaveButton } from './SaveButton'
import { INDUSTRIES, SALE_REASONS, industryImage, labelOf } from '@/lib/options'

export const listingImage = (l: Listing) => {
  const img = (l.images?.[0] ?? null) as Media | null
  if (img && typeof img === 'object' && img.url) return { src: img.sizes?.card?.url || img.url, alt: img.alt }
  return { src: industryImage(l.industry), alt: '' }
}

/** Karta oferty. Cała karta jest klikalna (link w tytule rozciągnięty na kartę), zakładka „zapisz” leży nad nim. */
export function ListingCard({ l, locale, saved, rates }: { l: Listing; locale: Locale; saved?: boolean; rates?: Rates }) {
  const D = dict(locale)
  const t = D.listings
  const price = l.priceOnRequest ? null : money(l.askingPrice, l.currency, locale, rates)
  const img = listingImage(l)
  return (
    <article className="card">
      <div className="card-img">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img.src} alt={img.alt} width={800} height={500} loading="lazy" />
        {l.status === 'under_offer' && <em className="badge">{t.underOffer}</em>}
        {l.status === 'sold' && <em className="badge">{t.sold}</em>}
        {l.featured && l.status === 'published' && <em className="badge accent">{t.featured}</em>}
      </div>
      {/* data-nosnippet: Google nie cytuje przykładowej oferty w opisie listy ani strony głównej */}
      <div className="card-body" {...(isDemoListing(l.slug) ? { 'data-nosnippet': '' } : {})}>
        <div className="meta">
          <MapPin aria-hidden size={14} /> {[l.city, countryName(l.country, locale)].filter(Boolean).join(', ')}
          {l.verified && <span className="verified" title={D.listing.verifiedHint}><BadgeCheck aria-hidden size={15} /> {D.listing.verified}</span>}
        </div>
        <h3><Link href={href(locale, `/listings/${l.slug}`)} className="card-link">{l.title}</Link></h3>
        <div className="price">
          {price ? price.main : t.priceOnRequest}
          {price?.original && <span className="price-orig">{price.original}</span>}
        </div>
        <div className="tags">
          <span>{labelOf(INDUSTRIES, l.industry, locale)}</span>
          {l.employees != null && l.employees > 0 && <span>{D.listing.employeesN(l.employees)}</span>}
          {l.reasonForSale && <span>{labelOf(SALE_REASONS, l.reasonForSale, locale)}</span>}
          {l.visaEligible && <span>{t.visaFriendly}</span>}
        </div>
      </div>
      <SaveButton listingId={l.id} saved={Boolean(saved)} locale={locale} />
    </article>
  )
}
