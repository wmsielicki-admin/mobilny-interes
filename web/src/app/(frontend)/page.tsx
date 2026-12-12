import { ArrowRight, BookOpen, Handshake, ShieldCheck, Store } from 'lucide-react'
import Link from 'next/link'

import { getPayloadClient } from '@/lib/payload'
import { FEATURED_INDUSTRIES, INDUSTRIES, industryImage, labelOf } from '@/lib/options'
import { ListingCard } from './components/ListingCard'
import { SearchBar } from './components/SearchBar'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const payload = await getPayloadClient()
  const [settings, listings] = await Promise.all([
    payload.findGlobal({ slug: 'site-settings' }),
    payload.find({ collection: 'listings', where: { status: { equals: 'published' } }, sort: '-featured,-publishedAt', limit: 6, depth: 1 }),
  ])

  return (
    <>
      <div className="masthead">
        <section className="shell hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">
              Change country.
              <br />
              <em>Don&apos;t start from zero.</em>
            </h1>
            <p className="lead">
              {settings.heroText ||
                'Take over a business that already has customers, a team and a reputation, from an owner who is retiring or moving on. Or find the right person to carry yours forward.'}
            </p>
            <div className="actions">
              <Link className="button primary" href="/listings">Find a business <ArrowRight aria-hidden size={18} /></Link>
              <Link className="button outline-light" href="/sell">Sell your business</Link>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="hero-image"
            src="/mi/hero/hero-home.webp"
            srcSet="/mi/hero/hero-home-720.webp 720w, /mi/hero/hero-home.webp 1440w"
            sizes="(min-width: 1280px) 600px, (min-width: 960px) 48vw, 92vw"
            alt="A café owner talking with a prospective buyer at a table outside her café"
            width={1440}
            height={960}
            fetchPriority="high"
          />
        </section>
      </div>

      <div className="shell search-wrap">
        <SearchBar />
      </div>

      <ul className="shell trust" aria-label="Why Mobilny Interes">
        <li><Store aria-hidden size={20} /> Running businesses with a track record</li>
        <li><Handshake aria-hidden size={20} /> Support through the whole handover</li>
        <li><ShieldCheck aria-hidden size={20} /> Every listing reviewed by our team</li>
        <li><BookOpen aria-hidden size={20} /> Practical guides for each country</li>
      </ul>

      <section className="shell section" aria-labelledby="industries-title">
        <div className="section-head">
          <h2 id="industries-title">Browse by industry</h2>
          <Link href="/listings">All businesses</Link>
        </div>
        <div className="industries">
          {FEATURED_INDUSTRIES.slice(0, 6).map((value) => (
            <Link key={value} href={`/listings?industry=${value}`} className="industry">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={industryImage(value)} alt="" width={640} height={400} loading="lazy" />
              <span>{labelOf(INDUSTRIES, value)}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="band section" aria-labelledby="latest-title">
        <div className="shell">
          <div className="section-head">
            <h2 id="latest-title">Latest businesses for sale</h2>
            <Link href="/listings">See all</Link>
          </div>
          {listings.docs.length ? (
            <div className="cards">{listings.docs.map((l) => <ListingCard key={l.id} l={l} />)}</div>
          ) : (
            <p className="empty">The first listings are being reviewed. <Link href="/sell">Be the first to list yours.</Link></p>
          )}
        </div>
      </section>

      <section className="shell section steps" aria-labelledby="how-title">
        <h2 id="how-title">How it works</h2>
        <div className="steps-grid">
          <div>
            <h3>For buyers</h3>
            <ol>
              <li><strong>Tell us your plan.</strong> Where you are moving, what you can invest, which industries interest you.</li>
              <li><strong>Compare real businesses.</strong> Revenue, profit, team and the honest reason for sale.</li>
              <li><strong>Meet the owner.</strong> We introduce you, and connect you with lawyers, accountants and visa advisors.</li>
            </ol>
            <Link href="/register?role=buyer" className="button primary-dark">Create a buyer profile</Link>
          </div>
          <div>
            <h3>For sellers</h3>
            <ol>
              <li><strong>List in minutes, for free.</strong> Retiring, relocating or moving on, it works the same.</li>
              <li><strong>Stay discreet.</strong> Your name and business stay private until you decide to share them.</li>
              <li><strong>Reach the world.</strong> Motivated buyers from every country, not only your town.</li>
            </ol>
            <Link href="/sell" className="button secondary">List your business</Link>
          </div>
        </div>
      </section>

      <section className="shell section seller" aria-labelledby="seller-title">
        <div>
          <h2 id="seller-title">Hand your business on</h2>
          <p className="lead">Moving away or retiring? Find the person who will look after what you built, and keep your customers and team in good hands.</p>
          <Link href="/sell" className="button primary-dark">Start your listing</Link>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/mi/hero/hero-sell-720.webp" srcSet="/mi/hero/hero-sell-720.webp 720w, /mi/hero/hero-sell.webp 1440w" sizes="(min-width: 960px) 560px, 92vw" alt="A florist handing over the keys of her shop to the new owner" width={720} height={480} loading="lazy" />
      </section>
    </>
  )
}
