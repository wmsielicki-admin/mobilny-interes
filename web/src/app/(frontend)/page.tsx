import { ArrowRight, Calculator, BookOpen, Handshake, ShieldCheck, Store } from 'lucide-react'
import Link from 'next/link'

import { href } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { getRates } from '@/lib/fx'
import { FEATURED_INDUSTRIES, INDUSTRIES, industryImage, labelOf } from '@/lib/options'
import { ListingCard } from './components/ListingCard'
import { SearchBar } from './components/SearchBar'
import { legalDict } from '@/lib/i18nLegal'

export const dynamic = 'force-dynamic'

const TRUST_ICONS = [Store, Handshake, ShieldCheck, BookOpen]

export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { locale, t } = await getT()
  const { deleted } = await searchParams
  const h = t.home
  const payload = await getPayloadClient()
  const [settings, listings, user, { rates }] = await Promise.all([
    payload.findGlobal({ slug: 'site-settings', locale }),
    payload.find({ collection: 'listings', where: { status: { equals: 'published' } }, sort: '-featured,-publishedAt', limit: 6, depth: 1, locale }),
    getCurrentUser(),
    getRates(),
  ])
  const saved = new Set((user?.savedListings ?? []).map((l) => (typeof l === 'object' ? l.id : l)))

  return (
    <>
      {deleted && <div className="shell"><p className="alert ok" role="status" style={{ marginTop: 16 }}>{legalDict(locale).account.deleted}</p></div>}
      <div className="masthead">
        <section className="shell hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">
              {h.h1a}
              <br />
              <em>{h.h1b}</em>
            </h1>
            <p className="lead">{settings.heroText || h.lead}</p>
            <div className="actions">
              <Link className="button primary" href={href(locale, '/listings')}>{h.find} <ArrowRight aria-hidden size={18} /></Link>
              <Link className="button outline-light" href={href(locale, '/sell')}>{h.sell}</Link>
            </div>
            <Link className="hero-calc" href={href(locale, '/calculator')}><Calculator aria-hidden size={18} /> {h.calcCta}</Link>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="hero-image"
            src="/mi/hero/hero-home.webp"
            srcSet="/mi/hero/hero-home-720.webp 720w, /mi/hero/hero-home.webp 1440w"
            sizes="(min-width: 1280px) 600px, (min-width: 960px) 48vw, 92vw"
            alt={h.heroAlt}
            width={1440}
            height={960}
            fetchPriority="high"
          />
        </section>
      </div>

      <div className="shell search-wrap">
        <SearchBar locale={locale} />
      </div>

      <ul className="shell trust" aria-label={h.trustLabel}>
        {h.trust.map((text, i) => {
          const Icon = TRUST_ICONS[i]
          return <li key={text}><Icon aria-hidden size={20} /> {text}</li>
        })}
      </ul>

      <section className="shell section" aria-labelledby="industries-title">
        <div className="section-head">
          <h2 id="industries-title">{h.industries}</h2>
          <Link href={href(locale, '/listings')}>{h.allBusinesses}</Link>
        </div>
        <div className="industries">
          {FEATURED_INDUSTRIES.slice(0, 6).map((value) => (
            <Link key={value} href={href(locale, `/listings?industry=${value}`)} className="industry">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={industryImage(value)} alt="" width={640} height={400} loading="lazy" />
              <span>{labelOf(INDUSTRIES, value, locale)}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="band section" aria-labelledby="latest-title">
        <div className="shell">
          <div className="section-head">
            <h2 id="latest-title">{h.latest}</h2>
            <Link href={href(locale, '/listings')}>{h.seeAll}</Link>
          </div>
          {listings.docs.length ? (
            <div className="cards">{listings.docs.map((l) => <ListingCard key={l.id} l={l} locale={locale} saved={saved.has(l.id)} rates={rates} />)}</div>
          ) : (
            <p className="empty">{h.emptyA} <Link href={href(locale, '/sell')}>{h.emptyB}</Link></p>
          )}
        </div>
      </section>

      <section className="shell section steps" aria-labelledby="how-title">
        <h2 id="how-title">{h.how}</h2>
        <div className="steps-grid">
          <div>
            <h3>{h.buyers}</h3>
            <ol>{h.buyerSteps.map(([a, b]) => <li key={a}><strong>{a}</strong> {b}</li>)}</ol>
            <Link href={href(locale, '/register?role=buyer')} className="button primary-dark">{h.buyerCta}</Link>
          </div>
          <div>
            <h3>{h.sellers}</h3>
            <ol>{h.sellerSteps.map(([a, b]) => <li key={a}><strong>{a}</strong> {b}</li>)}</ol>
            <Link href={href(locale, '/sell')} className="button secondary">{h.sellerCta}</Link>
          </div>
        </div>
      </section>

      <section className="shell section seller" aria-labelledby="seller-title">
        <div>
          <h2 id="seller-title">{h.handTitle}</h2>
          <p className="lead">{h.handLead}</p>
          <Link href={href(locale, '/sell')} className="button primary-dark">{h.handCta}</Link>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/mi/hero/hero-sell-720.webp" srcSet="/mi/hero/hero-sell-720.webp 720w, /mi/hero/hero-sell.webp 1440w" sizes="(min-width: 960px) 560px, 92vw" alt={h.handAlt} width={720} height={480} loading="lazy" />
      </section>
    </>
  )
}
