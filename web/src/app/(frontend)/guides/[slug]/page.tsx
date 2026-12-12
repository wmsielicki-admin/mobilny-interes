import { RichText } from '@payloadcms/richtext-lexical/react'
import { notFound } from 'next/navigation'

import { intlLocale } from '@/lib/i18n'
import { getLocale } from '@/lib/locale'
import { getPayloadClient } from '@/lib/payload'

export const dynamic = 'force-dynamic'

async function getPost(slug: string) {
  const locale = await getLocale()
  const payload = await getPayloadClient()
  const res = await payload.find({ collection: 'posts', where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] }, limit: 1, depth: 1, locale })
  return res.docs[0]
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getPost((await params).slug)
  return p ? { title: p.seo?.metaTitle || p.title, description: p.seo?.metaDescription || p.excerpt || undefined } : {}
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getPost((await params).slug)
  if (!p) notFound()
  const locale = await getLocale()
  return (
    <article className="shell narrow section prose">
      <h1>{p.title}</h1>
      {p.publishedAt && <p className="muted">{new Date(p.publishedAt).toLocaleDateString(intlLocale(locale))}</p>}
      {p.content && <RichText data={p.content} />}
    </article>
  )
}
