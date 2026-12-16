import { MessagesSquare } from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import type { Listing } from '@/payload-types'
import { href, intlLocale } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { roleIn } from '@/lib/messenger'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.messenger.title, robots: { index: false } }
}

export default async function MessagesPage() {
  const { locale, t } = await getT()
  const M = t.messenger
  const user = await getCurrentUser()
  if (!user) redirect(href(locale, `/login?next=${href(locale, '/messages')}`))
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: 'conversations',
    where: { or: [{ buyer: { equals: user.id } }, { seller: { equals: user.id } }] },
    sort: '-lastMessageAt',
    depth: 1,
    limit: 100,
    user,
    overrideAccess: false,
    locale,
    // Wiadomości wczytuje dopiero strona rozmowy
    joins: { messages: false },
    select: { title: true, listing: true, buyer: true, seller: true, status: true, contactUnlocked: true, lastMessageAt: true, buyerUnread: true, sellerUnread: true },
  })
  const fmt = new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <div className="shell section">
      <h1>{M.title}</h1>
      <p className="lead">{M.lead}</p>
      {docs.length ? (
        <ul className="conv-list">
          {docs.map((c) => {
            const role = roleIn(c, user.id)
            const unread = role === 'buyer' ? c.buyerUnread : c.sellerUnread
            const listing = typeof c.listing === 'object' ? (c.listing as Listing) : null
            return (
              <li key={c.id} className={unread ? 'unread' : undefined}>
                <Link href={href(locale, `/messages/${c.id}`)} className="conv-link">
                  <MessagesSquare aria-hidden size={20} />
                  <span className="conv-main">
                    <strong>{listing?.title ?? c.title}</strong>
                    <span className="muted">
                      {role === 'buyer' ? M.asBuyer : M.asSeller}
                      {c.lastMessageAt ? ` · ${M.lastAt}: ${fmt.format(new Date(c.lastMessageAt))}` : ''}
                    </span>
                  </span>
                  {unread ? <span className="conv-badge">{M.newBadge}</span> : null}
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="muted">{M.empty}</p>
      )}
    </div>
  )
}
