import React from 'react'
import { RichText } from '@payloadcms/richtext-lexical/react'
import { ArrowLeft, Briefcase, Building2, CalendarDays, Coins, FileText, Globe2, MapPin, TrendingUp, Users } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import type { Media } from '@/payload-types'
import { formatPrice, getCurrentUser, getPayloadClient } from '@/lib/payload'
import { INDUSTRIES, SALE_REASONS, industryImage, labelOf } from '@/lib/options'
import { InquiryForm } from '../../components/Forms'

export const dynamic = 'force-dynamic'

async function getListing(slug: string) {
  const payload = await getPayloadClient()
  const user = await getCurrentUser()
  const res = await payload.find({ collection: 'listings', where: { slug: { equals: slug } }, limit: 1, depth: 1, user, overrideAccess: false })
  return { listing: res.docs[0], user }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { listing } = await getListing((await params).slug)
  return listing ? { title: listing.title, description: listing.summary ?? undefined } : {}
}

export default async function ListingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { listing: l, user } = await getListing((await params).slug)
  if (!l) notFound()
  const images = (l.images ?? []).filter((i): i is Media => typeof i === 'object' && i !== null)
  const facts: [React.ReactNode, string, string | number | null | undefined][] = [
    [<Briefcase key="i" aria-hidden size={16} />, 'Industry', labelOf(INDUSTRIES, l.industry)],
    [<MapPin key="i" aria-hidden size={16} />, 'Location', [l.city, l.country].filter(Boolean).join(', ')],
    [<Coins key="i" aria-hidden size={16} />, 'Annual revenue', l.annualRevenue != null ? formatPrice(l.annualRevenue, l.currency) : null],
    [<TrendingUp key="i" aria-hidden size={16} />, 'Annual profit', l.annualProfit != null ? formatPrice(l.annualProfit, l.currency) : null],
    [<Users key="i" aria-hidden size={16} />, 'Employees', l.employees],
    [<CalendarDays key="i" aria-hidden size={16} />, 'Founded', l.yearFounded],
    [<FileText key="i" aria-hidden size={16} />, 'Reason for sale', labelOf(SALE_REASONS, l.reasonForSale)],
    [<Building2 key="i" aria-hidden size={16} />, 'Real estate', l.includesRealEstate ? 'Included' : null],
    [<Globe2 key="i" aria-hidden size={16} />, 'Visa', l.visaEligible ? 'May support an investor visa' : null],
    [null, 'Reference', l.ref],
  ]
  const cover = images[0]

  return (
    <div className="shell section listing">
      <Link href="/listings" className="back"><ArrowLeft aria-hidden size={18} /> All businesses</Link>
      {l.status !== 'published' && <p className="alert">Status: {l.status}. Only published listings are visible to the public.</p>}
      <div className="listing-grid">
        <article>
          <h1>{l.title}</h1>
          <div className="price big">{l.priceOnRequest ? 'Price on request' : formatPrice(l.askingPrice, l.currency)}</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="listing-hero" src={cover ? cover.sizes?.card?.url || cover.url || '' : industryImage(l.industry)} alt={cover?.alt ?? ''} width={1200} height={675} />
          {images.length > 1 && (
            <div className="gallery">
              {images.slice(1).map((img) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={img.id} src={img.sizes?.card?.url || img.url || ''} alt={img.alt} loading="lazy" />
              ))}
            </div>
          )}
          {l.summary && <p className="lead">{l.summary}</p>}
          {l.description && <div className="prose"><RichText data={l.description} /></div>}
          {l.handoverSupport && (<><h2>Handover support</h2><p>{l.handoverSupport}</p></>)}
        </article>
        <aside>
          <dl className="facts">
            {facts.filter(([, , v]) => v !== null && v !== undefined && v !== '').map(([icon, k, v]) => (
              <div key={k}><dt>{icon}{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          {l.status !== 'sold' && (
            <div className="box">
              <h2>Contact the seller</h2>
              <InquiryForm listingId={l.id} defaults={{ name: user?.name ?? undefined, email: user?.email }} />
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
