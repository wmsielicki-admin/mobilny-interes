import Link from 'next/link'
import { redirect } from 'next/navigation'

import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { logoutAction } from '../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'My account' }

const STATUS: Record<string, string> = {
  draft: 'Draft', pending: 'Waiting for review', published: 'Live', under_offer: 'Under offer', sold: 'Sold', rejected: 'Needs changes', archived: 'Archived',
}

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ submitted?: string }> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/login?next=/account')
  const { submitted } = await searchParams
  const payload = await getPayloadClient()
  const [mine, inquiries] = await Promise.all([
    payload.find({ collection: 'listings', where: { owner: { equals: user.id } }, user, overrideAccess: false, depth: 0, limit: 50 }),
    payload.find({ collection: 'inquiries', user, overrideAccess: false, depth: 1, limit: 50, sort: '-createdAt' }),
  ])
  const site = process.env.NEXT_PUBLIC_SERVER_URL || 'https://mobilny-interes.com'

  return (
    <div className="shell section">
      <h1>Hello{user.name ? `, ${user.name}` : ''}</h1>
      {submitted && <p className="alert ok">Thank you! Your listing was submitted and will be reviewed shortly.</p>}

      <section className="section">
        <div className="section-head"><h2>My listings</h2><Link href="/sell" className="button small primary-dark">Add a business</Link></div>
        {mine.docs.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Title</th><th>Status</th><th>Ref.</th></tr></thead>
            <tbody>
              {mine.docs.map((l) => (
                <tr key={l.id}><td><Link href={`/listings/${l.slug}`}>{l.title}</Link></td><td>{STATUS[l.status] ?? l.status}</td><td>{l.ref}</td></tr>
              ))}
            </tbody>
          </table></div>
        ) : <p className="muted">You have no listings yet.</p>}
      </section>

      <section className="section">
        <h2>Messages and inquiries</h2>
        {inquiries.docs.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Date</th><th>From</th><th>Listing</th><th>Message</th></tr></thead>
            <tbody>
              {inquiries.docs.map((i) => (
                <tr key={i.id}>
                  <td>{new Date(i.createdAt).toLocaleDateString('en-GB')}</td>
                  <td>{i.name}</td>
                  <td>{typeof i.listing === 'object' && i.listing ? i.listing.title : ''}</td>
                  <td>{i.message.slice(0, 140)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : <p className="muted">No inquiries yet.</p>}
      </section>

      <section className="section box">
        <h2>Invite friends</h2>
        <p>Share your personal link. People who join through it are credited to you.</p>
        <code>{`${site}/?ref=${user.referralCode ?? ''}`}</code>
      </section>

      <form action={logoutAction}><button className="button secondary">Sign out</button></form>
    </div>
  )
}
