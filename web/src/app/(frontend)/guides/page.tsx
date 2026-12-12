import Link from 'next/link'

import { href } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { getPayloadClient } from '@/lib/payload'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.guides.title }
}

export default async function GuidesPage() {
  const { locale, t } = await getT()
  const payload = await getPayloadClient()
  const posts = await payload.find({ collection: 'posts', where: { _status: { equals: 'published' } }, sort: '-publishedAt', limit: 30, depth: 1, locale })
  return (
    <div className="shell section">
      <h1>{t.guides.title}</h1>
      <p className="lead">{t.guides.lead}</p>
      {posts.docs.length ? (
        <ul className="post-list">
          {posts.docs.map((p) => (
            <li key={p.id}><Link href={href(locale, `/guides/${p.slug}`)}><h3>{p.title}</h3></Link>{p.excerpt && <p>{p.excerpt}</p>}</li>
          ))}
        </ul>
      ) : <p className="empty">{t.guides.empty}</p>}
    </div>
  )
}
