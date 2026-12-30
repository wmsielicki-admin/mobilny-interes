import { RichText } from '@payloadcms/richtext-lexical/react'
import { ArrowLeft, BadgeCheck, BarChart3, Briefcase, Building2, CalendarDays, Coins, FileCheck2, FileText, Globe2, GraduationCap, Handshake, Hash, Landmark, MapPin, Percent, Ruler, Scale, TrendingUp, Users, Wallet } from 'lucide-react'
import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import React, { cache } from 'react'

import type { Media } from '@/payload-types'
import { href, intlLocale } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { isDemoListing } from '@/lib/demoListings'
import { areaVisible, isTestHost } from '@/lib/testSite'
import { getPublicListing } from '@/lib/publicData'
import { countryName } from '@/lib/countries'
import { getRates } from '@/lib/fx'
import { money, moneyText } from '@/lib/money'
import { DEAL_TYPES, DOCUMENT_TYPES, INDUSTRIES, LEGAL_FORMS, PREMISES_TYPES, SALE_REASONS, industryImage, labelOf } from '@/lib/options'
import { InquiryForm } from '../../components/Forms'
import { SaveButton } from '../../components/SaveButton'
import { Tabs } from '../../components/Tabs'
import { AreaAnalysis } from '../../components/AreaAnalysis'
import { ReportListing } from '../../components/ReportListing'
import { StartConversation } from '../../components/Messenger'
import { findConversation } from '@/lib/messenger'

export const dynamic = 'force-dynamic'

/**
 * Gość widzi wersję z pamięci podręcznej (te same dane dla wszystkich, bez pól poufnych).
 * Zalogowany użytkownik (właściciel, moderator) dostaje świeże dane z jego uprawnieniami,
 * bo może widzieć niepublikowane oferty i dane kontaktowe.
 * cache(): metadane i treść strony pytają o tę samą ofertę, liczymy ją raz na żądanie.
 */
const getListing = cache(async (slug: string) => {
  const [{ locale }, user] = await Promise.all([getT(), getCurrentUser()])
  if (!user) return { listing: (await getPublicListing(slug, locale)) ?? undefined, user }
  const payload = await getPayloadClient()
  const res = await payload.find({ collection: 'listings', where: { slug: { equals: slug } }, limit: 1, depth: 1, user, overrideAccess: false, locale, pagination: false })
  return { listing: res.docs[0], user }
})

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { listing } = await getListing((await params).slug)
  if (!listing) return {}
  const base = { title: listing.title, description: listing.summary ?? undefined }
  // Przykładowych ofert nie pokazujemy w wyszukiwarkach
  return isDemoListing(listing.slug) ? { ...base, robots: { index: false } } : base
}

export default async function ListingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { locale, t } = await getT()
  const T = t.listing
  const [{ listing: l, user }, { rates, date: fxDate }] = await Promise.all([getListing((await params).slug), getRates()])
  if (!l) notFound()
  const h = await headers()
  const testSite = isTestHost(h.get('x-forwarded-host') || h.get('host'))
  const images = (l.images ?? []).filter((i): i is Media => typeof i === 'object' && i !== null)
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
    [<Handshake key="i" aria-hidden size={16} />, T.dealType, labelOf(DEAL_TYPES, l.dealType, locale) || null],
    [<BarChart3 key="i" aria-hidden size={16} />, T.revenue, price(l.annualRevenue)],
    [<TrendingUp key="i" aria-hidden size={16} />, T.profit, price(l.annualProfit)],
    [<Percent key="i" aria-hidden size={16} />, T.margin, margin],
    [<Scale key="i" aria-hidden size={16} />, T.multiple, multiple],
    [<Users key="i" aria-hidden size={16} />, T.employees, l.employees],
  ]
  const history = (l.financialHistory ?? []).filter((r) => r.revenue != null || r.profit != null)
  // Koszty stałe miesięcznie; suma tylko z podanych pozycji
  const costParts: [string, number | null | undefined][] = [
    [T.staffShort, l.employeeCostsMonthly],
    [T.rent, l.rentMonthly],
    [T.utilities, l.utilitiesMonthly],
    [T.otherCosts, l.otherCostsMonthly],
  ]
  const costsGiven = costParts.filter(([, v]) => typeof v === 'number' && v > 0) as [string, number][]
  const costsTotal = costsGiven.reduce((a, [, v]) => a + v, 0)
  const hasFinancials = show(financeRows.slice(2)).length > 0 || history.length > 0 || costsGiven.length > 0
  const yearsOnMarket = l.yearFounded ? new Date().getFullYear() - l.yearFounded : null
  const dateFmt = new Intl.DateTimeFormat(intlLocale(locale), { month: '2-digit', year: 'numeric' })
  const premises = l.premisesType
    ? [
        labelOf(PREMISES_TYPES, l.premisesType, locale),
        l.premisesArea ? T.area(nf.format(l.premisesArea)) : null,
        l.premisesType === 'leased' && l.leaseUntil ? T.leaseUntil(dateFmt.format(new Date(l.leaseUntil))) : null,
      ].filter(Boolean).join(', ')
    : l.premisesArea ? T.area(nf.format(l.premisesArea)) : null
  const locationRows: Fact[] = [
    [<MapPin key="i" aria-hidden size={16} />, T.location, place],
    [<CalendarDays key="i" aria-hidden size={16} />, T.yearsOnMarket, yearsOnMarket !== null && yearsOnMarket >= 0 ? `${T.yearsN(yearsOnMarket)} (${T.sinceYear(l.yearFounded!)})` : null],
    [<Landmark key="i" aria-hidden size={16} />, T.legalForm, labelOf(LEGAL_FORMS, l.legalForm, locale) || null],
    [<Ruler key="i" aria-hidden size={16} />, T.premises, premises],
    [<Building2 key="i" aria-hidden size={16} />, T.realEstate, l.includesRealEstate ? T.realEstateYes : null],
    [<FileText key="i" aria-hidden size={16} />, T.reason, labelOf(SALE_REASONS, l.reasonForSale, locale) || null],
    [<GraduationCap key="i" aria-hidden size={16} />, T.handoverWeeks, l.handoverWeeks ? T.weeksN(l.handoverWeeks) : null],
    [<Globe2 key="i" aria-hidden size={16} />, T.visa, l.visaEligible ? T.visaYes : null],
  ]
  const docs = (l.documents ?? []).map((d) => labelOf(DOCUMENT_TYPES, d, locale))
  const keyFacts: Fact[] = [
    [<Briefcase key="i" aria-hidden size={16} />, T.industry, labelOf(INDUSTRIES, l.industry, locale)],
    [<MapPin key="i" aria-hidden size={16} />, T.location, place],
    [<TrendingUp key="i" aria-hidden size={16} />, T.profit, price(l.annualProfit)],
    [<CalendarDays key="i" aria-hidden size={16} />, T.yearsOnMarket, yearsOnMarket !== null && yearsOnMarket >= 0 ? T.yearsN(yearsOnMarket) : null],
    [<Hash key="i" aria-hidden size={16} />, T.ref, l.ref],
  ]
  const cover = images[0]
  const saved = (user?.savedListings ?? []).some((s) => (typeof s === 'object' ? s.id : s) === l.id)
  const M = t.messenger
  const selfPath = href(locale, `/listings/${l.slug}`)
  const ownerId = typeof l.owner === 'object' && l.owner ? l.owner.id : l.owner
  const isOwner = Boolean(user && ownerId === user.id)
  const existing = user && !isOwner ? await findConversation(await getPayloadClient(), l.id, user.id) : null

  return (
    <div className="shell section listing">
      <Link href={href(locale, '/listings')} className="back"><ArrowLeft aria-hidden size={18} /> {T.back}</Link>
      {l.status !== 'published' && <p className="alert">{T.statusNote(t.account.status[l.status] ?? l.status)}</p>}
      <div className="listing-grid">
        <article>
          {l.verified && (
            <p className="verified-banner"><BadgeCheck aria-hidden size={18} /> <strong>{T.verified}</strong> <span>{T.verifiedHint}</span></p>
          )}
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
                    {history.length > 0 && (
                      <>
                        <h2 className="h3">{T.history}</h2>
                        <div className="table-wrap">
                          <table className="data-table">
                            <thead><tr><th scope="col">{T.historyYear}</th><th scope="col">{T.revenue}</th><th scope="col">{T.profit}</th><th scope="col">{T.historyMargin}</th></tr></thead>
                            <tbody>
                              {history.map((r) => (
                                <tr key={r.year}>
                                  <th scope="row">{r.year}</th>
                                  <td>{price(r.revenue) ?? '–'}</td>
                                  <td>{price(r.profit) ?? '–'}</td>
                                  <td>{r.revenue && r.profit != null ? `${nf.format((r.profit / r.revenue) * 100)}%` : '–'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                    {costsGiven.length > 0 && (
                      <>
                        <h2 className="h3">{T.fixedCosts}</h2>
                        <dl className="facts">
                          {costsGiven.map(([k, v]) => (
                            <div key={k}><dt><Wallet aria-hidden size={16} />{k}</dt><dd>{price(v)}</dd></div>
                          ))}
                          <div className="total"><dt>{T.fixedTotal}</dt><dd>{price(costsTotal)}</dd></div>
                          <div className="total"><dt>{T.fixedTotalYear}</dt><dd>{price(costsTotal * 12)}</dd></div>
                        </dl>
                      </>
                    )}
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
                    {l.equipment && (<><h2 className="h3">{T.equipment}</h2><p className="pre-line">{l.equipment}</p></>)}
                    {l.customerBase && (<><h2 className="h3">{T.customers}</h2><p className="pre-line">{l.customerBase}</p></>)}
                    {l.handoverSupport && (<><h2 className="h3">{T.handover}</h2><p className="pre-line">{l.handoverSupport}</p></>)}
                    {docs.length > 0 && (
                      <>
                        <h2 className="h3">{T.documents}</h2>
                        <ul className="doc-list">
                          {docs.map((d) => <li key={d}><FileCheck2 aria-hidden size={16} /> {d}</li>)}
                        </ul>
                        <p className="muted">{T.documentsNote}</p>
                      </>
                    )}
                  </>
                ),
              },
              ...(areaVisible(h) ? [{
                id: 'okolica',
                label: T.tabs.area,
                content: <AreaAnalysis slug={l.slug!} locale={locale} place={place} testSite={testSite} />,
              }] : []),
            ]}
          />
        </article>
        <aside>
          {factList(keyFacts)}
          {l.status !== 'sold' && (
            <div className="box" id="kontakt">
              {!user ? (
                <>
                  <h2>{T.contact}</h2>
                  <p>{M.start.guest}</p>
                  <p className="actions-row">
                    <Link href={href(locale, `/login?next=${encodeURIComponent(selfPath)}`)} className="button small primary-dark">{M.start.guestLogin}</Link>
                    <Link href={href(locale, `/register?next=${encodeURIComponent(selfPath)}`)} className="button small secondary">{M.start.guestRegister}</Link>
                  </p>
                  <h3 className="h3">{M.start.guestFormTitle}</h3>
                  <InquiryForm listingId={l.id} locale={locale} />
                </>
              ) : isOwner ? (
                <>
                  <h2>{M.title}</h2>
                  <p>{M.start.owner}</p>
                  <Link href={href(locale, '/messages')} className="button small primary-dark">{M.start.ownerLink}</Link>
                </>
              ) : existing ? (
                <>
                  <h2>{M.start.title}</h2>
                  <p>{M.start.existing}</p>
                  <Link href={href(locale, `/messages/${existing.id}`)} className="button small primary-dark">{M.start.goTo}</Link>
                </>
              ) : (
                <>
                  <h2>{M.start.title}</h2>
                  <StartConversation listingId={l.id} locale={locale} next={selfPath} />
                </>
              )}
            </div>
          )}
          <ReportListing listingId={l.id} locale={locale} email={user?.email} />
        </aside>
      </div>
    </div>
  )
}
