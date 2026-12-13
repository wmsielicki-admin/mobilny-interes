import Link from 'next/link'

import { href } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { getPublishedPosts } from '@/lib/publicData'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.guides.title }
}

export default async function GuidesPage() {
  const { locale, t } = await getT()
  const posts = await getPublishedPosts(locale)
  return (
    <div className="shell section">
      <h1>{t.guides.title}</h1>
      <p className="lead">{t.guides.lead}</p>
      {posts.length ? (
        <ul className="post-list">
          {posts.map((p) => (
            <li key={p.id}><Link href={href(locale, `/guides/${p.slug}`)}><h3>{p.title}</h3></Link>{p.excerpt && <p>{p.excerpt}</p>}</li>
          ))}
        </ul>
      ) : <p className="empty">{t.guides.empty}</p>}
    </div>
  )
}
