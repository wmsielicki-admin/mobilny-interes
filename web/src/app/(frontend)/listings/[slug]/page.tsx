import { RichText } from '@payloadcms/richtext-lexical/react'
import { ArrowLeft, BarChart3, Briefcase, Building2, CalendarDays, Coins, FileText, Globe2, Hash, MapPin, Percent, Scale, TrendingUp, Users, Wallet } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import React from 'react'

import type { Media } from '@/payload-types'
import { href, intlLocale } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { countryName } from '@/lib/countries'
import { getRates } from '@/lib/fx'
import { money, moneyText } from '@/lib/money'
import { INDUSTRIES, SALE_REASONS, industryImage, labelOf } from '@/lib/options'
import { InquiryForm } from '../../components/Forms'
import { SaveButton } from '../../components/SaveButton'
import { Tabs } from '../../components/Tabs'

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
  const { rates, date: fxDate } = await getRates()
  const price = (v?: number | null) => moneyText(v, l.currency, locale, rates)
  const asking = l.priceOnRequest ? null : money(l.askingPrice, l.currency, locale, rates)
  const place = [l.city, countryName(l.country, locale)].filter(Boolean).join(', ')
  const nf = new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 1 })
  type Fact = [React.ReactNode, string, React.ReactNode]
  const show = (rows: Fact[]) => rows.filter(([, , v]) => v !== null && v !== undefined && v !== '')
  const factList = (rows: Fact[]) => (
    <dl className="facts">
      {show(rows).map(([icon, k, v]) => (
        <div key={k}><dt>{icon}{k}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  )

  const margin = l.annualRevenue && l.annualProfit != null && l.annualRevenue > 0 ? `${nf.format((l.annualProfit / l.annualRevenue) * 100)}%` : null
  const multiple = !l.priceOnRequest && l.askingPrice && l.annualProfit && l.annualProfit > 0 ? T.multipleValue(nf.format(l.askingPrice / l.annualProfit)) : null
  const financeRows: Fact[] = [
    [<Coins key="i" aria-hidden size={16} />, T.askingPrice, l.priceOnRequest ? null : price(l.askingPrice)],
    [<BarChart3 key="i" aria-hidden size={16} />, T.revenue, price(l.annualRevenue)],
    [<TrendingUp key="i" aria-hidden size={16} />, T.profit, price(l.annualProfit)],
    [<Percent key="i" aria-hidden size={16} />, T.margin, margin],
    [<Scale key="i" aria-hidden size={16} />, T.multiple, multiple],
    [<Users key="i" aria-hidden size={16} />, T.employees, l.employees],
    [<Wallet key="i" aria-hidden size={16} />, T.staffCosts, price(l.employeeCostsMonthly)],
    [<Wallet key="i" aria-hidden size={16} />, T.staffCostsYear, l.employeeCostsMonthly ? price(l.employeeCostsMonthly * 12) : null],
    [<CalendarDays key="i" aria-hidden size={16} />, T.founded, l.yearFounded],
  ]
  const hasFinancials = show(financeRows.slice(1)).length > 0
  const locationRows: Fact[] = [
    [<MapPin key="i" aria-hidden size={16} />, T.location, place],
    [<FileText key="i" aria-hidden size={16} />, T.reason, labelOf(SALE_REASONS, l.reasonForSale, locale)],
    [<Building2 key="i" aria-hidden size={16} />, T.realEstate, l.includesRealEstate ? T.realEstateYes : null],
    [<Globe2 key="i" aria-hidden size={16} />, T.visa, l.visaEligible ? T.visaYes : null],
  ]
  const keyFacts: Fact[] = [
    [<Briefcase key="i" aria-hidden size={16} />, T.industry, labelOf(INDUSTRIES, l.industry, locale)],
    [<MapPin key="i" aria-hidden size={16} />, T.location, place],
    [<TrendingUp key="i" aria-hidden size={16} />, T.profit, price(l.annualProfit)],
    [<Hash key="i" aria-hidden size={16} />, T.ref, l.ref],
  ]
  const cover = images[0]
  const saved = (user?.savedListings ?? []).some((s) => (typeof s === 'object' ? s.id : s) === l.id)

  return (
    <div className="shell section listing">
      <Link href={href(locale, '/listings')} className="back"><ArrowLeft aria-hidden size={18} /> {T.back}</Link>
      {l.status !== 'published' && <p className="alert">{T.statusNote(t.account.status[l.status] ?? l.status)}</p>}
      <div className="listing-grid">
        <article>
          <h1>{l.title}</h1>
          <div className="listing-price-row">
            <div className="price big">
              {asking ? asking.main : t.listings.priceOnRequest}
              {asking?.original && <span className="price-orig">{asking.original}</span>}
            </div>
            <SaveButton listingId={l.id} saved={saved} locale={locale} variant="full" />
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="listing-hero" src={cover ? cover.sizes?.card?.url || cover.url || '' : industryImage(l.industry)} alt={cover?.alt ?? ''} width={1200} height={675} />
          {l.summary && <p className="lead">{l.summary}</p>}
          <Tabs
            label={T.tabsLabel}
            tabs={[
              {
                id: 'opis',
                label: T.tabs.overview,
                content: (
                  <>
                    {l.description ? <div className="prose"><RichText data={l.description} /></div> : <p className="muted">{T.noDescription}</p>}
                    {images.length > 1 && (
                      <>
                        <h2 className="visually-hidden">{T.photos}</h2>
                        <div className="gallery">
                          {images.slice(1).map((img) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img key={img.id} src={img.sizes?.card?.url || img.url || ''} alt={img.alt} loading="lazy" />
                          ))}
                        </div>
                      </>
                    )}
                  </>
                ),
              },
              {
                id: 'finanse',
                label: T.tabs.financials,
                content: (
                  <>
                    {hasFinancials ? factList(financeRows) : <p className="muted">{T.noFinancials}</p>}
                    <p className="muted">{T.financialsNote}</p>
                    {locale === 'pl' && l.currency !== 'PLN' && <p className="muted">{T.fxNote(fxDate)}</p>}
                  </>
                ),
              },
              {
                id: 'lokalizacja',
                label: T.tabs.location,
                content: (
                  <>
                    {factList(locationRows)}
                    {l.handoverSupport && (<><h2 className="h3">{T.handover}</h2><p>{l.handoverSupport}</p></>)}
                  </>
                ),
              },
            ]}
          />
        </article>
        <aside>
          {factList(keyFacts)}
          {l.status !== 'sold' && (
            <div className="box" id="kontakt">
              <h2>{T.contact}</h2>
              <InquiryForm listingId={l.id} locale={locale} defaults={{ name: user?.name ?? undefined, email: user?.email }} />
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
