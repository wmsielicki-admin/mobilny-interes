import { RichText } from '@payloadcms/richtext-lexical/react'
import { ArrowLeft, Briefcase, Building2, CalendarDays, Coins, FileText, Globe2, MapPin, TrendingUp, Users } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import React from 'react'

import type { Media } from '@/payload-types'
import { href } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { formatPrice, getCurrentUser, getPayloadClient } from '@/lib/payload'
import { INDUSTRIES, SALE_REASONS, industryImage, labelOf } from '@/lib/options'
import { InquiryForm } from '../../components/Forms'

export const dynamic = 'force-dynamic'

async function getListing(slug: string) {
  const { locale } = await getT()
  const payload = await getPayloadClient()
  const user = await getCurrentUser()
  const res = await payload.find({ collection: 'listings', where: { slug: { equals: slug } }, limit: 1, depth: 1, user, overrideAccess: false, locale })
  return { listing: res.docs[0], user }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { listing } = await getListing((await params).slug)
  return listing ? { title: listing.title, description: listing.summary ?? undefined } : {}
}

export default async function ListingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { locale, t } = await getT()
  const T = t.listing
  const { listing: l, user } = await getListing((await params).slug)
  if (!l) notFound()
  const images = (l.images ?? []).filter((i): i is Media => typeof i === 'object' && i !== null)
  const price = (v?: number | null) => (v != null ? formatPrice(v, l.currency, locale) : null)
  const facts: [React.ReactNode, string, string | number | null | undefined][] = [
    [<Briefcase key="i" aria-hidden size={16} />, T.industry, labelOf(INDUSTRIES, l.industry, locale)],
    [<MapPin key="i" aria-hidden size={16} />, T.location, [l.city, l.country].filter(Boolean).join(', ')],
    [<Coins key="i" aria-hidden size={16} />, T.revenue, price(l.annualRevenue)],
    [<TrendingUp key="i" aria-hidden size={16} />, T.profit, price(l.annualProfit)],
    [<Users key="i" aria-hidden size={16} />, T.employees, l.employees],
    [<CalendarDays key="i" aria-hidden size={16} />, T.founded, l.yearFounded],
    [<FileText key="i" aria-hidden size={16} />, T.reason, labelOf(SALE_REASONS, l.reasonForSale, locale)],
    [<Building2 key="i" aria-hidden size={16} />, T.realEstate, l.includesRealEstate ? T.realEstateYes : null],
    [<Globe2 key="i" aria-hidden size={16} />, T.visa, l.visaEligible ? T.visaYes : null],
    [null, T.ref, l.ref],
  ]
  const cover = images[0]

  return (
    <div className="shell section listing">
      <Link href={href(locale, '/listings')} className="back"><ArrowLeft aria-hidden size={18} /> {T.back}</Link>
      {l.status !== 'published' && <p className="alert">{T.statusNote(t.account.status[l.status] ?? l.status)}</p>}
      <div className="listing-grid">
        <article>
          <h1>{l.title}</h1>
          <div className="price big">{l.priceOnRequest ? t.listings.priceOnRequest : formatPrice(l.askingPrice, l.currency, locale)}</div>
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
          {l.handoverSupport && (<><h2>{T.handover}</h2><p>{l.handoverSupport}</p></>)}
        </article>
        <aside>
          <dl className="facts">
            {facts.filter(([, , v]) => v !== null && v !== undefined && v !== '').map(([icon, k, v]) => (
              <div key={k}><dt>{icon}{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          {l.status !== 'sold' && (
            <div className="box">
              <h2>{T.contact}</h2>
              <InquiryForm listingId={l.id} locale={locale} defaults={{ name: user?.name ?? undefined, email: user?.email }} />
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
