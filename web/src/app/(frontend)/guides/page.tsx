import Link from 'next/link'

import { getPayloadClient } from '@/lib/payload'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Guides' }

export default async function GuidesPage() {
  const payload = await getPayloadClient()
  const posts = await payload.find({ collection: 'posts', where: { _status: { equals: 'published' } }, sort: '-publishedAt', limit: 30, depth: 1 })
  return (
    <div className="shell section">
      <h1>Guides</h1>
      <p className="lead">Practical know-how on buying and selling a business across borders: visas, due diligence, handover.</p>
      {posts.docs.length ? (
        <ul className="post-list">
          {posts.docs.map((p) => (
            <li key={p.id}><Link href={`/guides/${p.slug}`}><h3>{p.title}</h3></Link>{p.excerpt && <p>{p.excerpt}</p>}</li>
          ))}
        </ul>
      ) : <p className="empty">First guides are coming soon.</p>}
    </div>
  )
}
