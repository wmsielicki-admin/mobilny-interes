import { RichText } from '@payloadcms/richtext-lexical/react'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import type { Media } from '@/payload-types'
import { formatPrice, getCurrentUser, getPayloadClient } from '@/lib/payload'
import { INDUSTRIES, SALE_REASONS, labelOf } from '@/lib/options'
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
  const facts: [string, string | number | null | undefined][] = [
    ['Industry', labelOf(INDUSTRIES, l.industry)],
    ['Location', [l.city, l.country].filter(Boolean).join(', ')],
    ['Annual revenue', l.annualRevenue != null ? formatPrice(l.annualRevenue, l.currency) : null],
    ['Annual profit', l.annualProfit != null ? formatPrice(l.annualProfit, l.currency) : null],
    ['Employees', l.employees],
    ['Founded', l.yearFounded],
    ['Reason for sale', labelOf(SALE_REASONS, l.reasonForSale)],
    ['Real estate included', l.includesRealEstate ? 'Yes' : null],
    ['Visa-friendly', l.visaEligible ? 'May support an investor / entrepreneur visa' : null],
    ['Reference', l.ref],
  ]

  return (
    <div className="wrap section listing">
      <p><Link href="/listings">← All businesses</Link></p>
      {l.status !== 'published' && <p className="alert">Status: {l.status}. Only published listings are visible to the public.</p>}
      <div className="listing-grid">
        <article>
          <h1>{l.title}</h1>
          <div className="price big">{l.priceOnRequest ? 'Price on request' : formatPrice(l.askingPrice, l.currency)}</div>
          {images.length > 0 && (
            <div className="gallery">
              {images.map((img) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={img.id} src={img.sizes?.card?.url || img.url || ''} alt={img.alt} />
              ))}
            </div>
          )}
          {l.summary && <p className="lead">{l.summary}</p>}
          {l.description && <div className="prose"><RichText data={l.description} /></div>}
          {l.handoverSupport && (<><h2>Handover support</h2><p>{l.handoverSupport}</p></>)}
        </article>
        <aside>
          <dl className="facts">
            {facts.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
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
