import Link from 'next/link'

import { getPayloadClient } from '@/lib/payload'
import { ListingCard } from './components/ListingCard'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const payload = await getPayloadClient()
  const [settings, listings] = await Promise.all([
    payload.findGlobal({ slug: 'site-settings' }),
    payload.find({ collection: 'listings', where: { status: { equals: 'published' } }, sort: '-featured,-publishedAt', limit: 6, depth: 1 }),
  ])

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <h1>{settings.tagline || 'Take over a running business in your new country'}</h1>
          <p className="lead">
            {settings.heroText ||
              'Moving abroad? Skip the risky start-up phase. Thousands of owners are retiring without a successor or relocating themselves. We connect them with newcomers ready to carry their businesses forward.'}
          </p>
          <form action="/listings" className="search">
            <input name="country" placeholder="Country, e.g. Portugal" />
            <button className="btn">Find businesses</button>
          </form>
          <p className="muted">Selling? <Link href="/sell">List your business for free</Link></p>
        </div>
      </section>

      <section className="wrap section">
        <div className="section-head">
          <h2>Latest businesses for sale</h2>
          <Link href="/listings">See all →</Link>
        </div>
        {listings.docs.length ? (
          <div className="cards">{listings.docs.map((l) => <ListingCard key={l.id} l={l} />)}</div>
        ) : (
          <p className="empty">The first listings are being reviewed. <Link href="/sell">Be the first to list yours.</Link></p>
        )}
      </section>

      <section className="wrap section how">
        <div>
          <h2>For buyers</h2>
          <ol>
            <li>Tell us where you are moving and what you can invest.</li>
            <li>Browse verified businesses with real numbers and a reason for sale.</li>
            <li>Get introduced to the owner and local partners: lawyers, accountants, visa advisors.</li>
          </ol>
          <Link href="/register?role=buyer" className="btn">Create a buyer profile</Link>
        </div>
        <div>
          <h2>For sellers</h2>
          <ol>
            <li>Retiring, relocating or moving on? List your business in minutes, for free.</li>
            <li>Your name and business stay confidential until you choose to share them.</li>
            <li>Reach motivated buyers from all over the world, not only your town.</li>
          </ol>
          <Link href="/sell" className="btn outline">List your business</Link>
        </div>
      </section>
    </>
  )
}
