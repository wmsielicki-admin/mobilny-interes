import Link from 'next/link'

import type { Listing, User } from '@/payload-types'
import { href, intlLocale, type Locale } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { roleIn } from '@/lib/messenger'
import { getPayloadClient } from '@/lib/payload'

/** Lista rozmów (lewa kolumna komunikatora). Na telefonie widoczna tylko bez otwartej rozmowy. */
export default async function ConversationList({ user, locale, activeId }: { user: User; locale: Locale; activeId?: number }) {
  const { t } = await getT()
  const M = t.messenger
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
    // Wiadomości wczytuje dopiero okno rozmowy
    joins: { messages: false },
    select: { title: true, listing: true, buyer: true, seller: true, status: true, contactUnlocked: true, lastMessageAt: true, buyerUnread: true, sellerUnread: true },
  })
  const fmt = new Intl.DateTimeFormat(intlLocale(locale), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

  return (
    <aside className="mx-list" aria-label={M.title}>
      <div className="mx-listhead">
        <h1>{M.title}</h1>
        <p className="muted">{M.lead}</p>
      </div>
      {docs.length ? (
        <ul className="conv-list">
          {docs.map((c) => {
            const role = roleIn(c, user.id)
            // Otwartą rozmowę właśnie czytamy, więc nie pokazujemy jej jako nowej
            const unread = c.id === activeId ? 0 : role === 'buyer' ? c.buyerUnread : c.sellerUnread
            const listing = typeof c.listing === 'object' ? (c.listing as Listing) : null
            const cls = [c.id === activeId ? 'active' : '', unread ? 'unread' : ''].filter(Boolean).join(' ')
            return (
              <li key={c.id} className={cls || undefined}>
                <Link href={href(locale, `/messages/${c.id}`)} className="conv-link" aria-current={c.id === activeId ? 'page' : undefined}>
                  <span className="conv-main">
                    <span className="conv-top">
                      <strong>{listing?.title ?? c.title}</strong>
                      {c.lastMessageAt && <time dateTime={c.lastMessageAt}>{fmt.format(new Date(c.lastMessageAt))}</time>}
                    </span>
                    <span className="muted">{role === 'buyer' ? M.asBuyer : M.asSeller}</span>
                  </span>
                  {unread ? <span className="conv-badge">{M.newBadge}</span> : null}
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="muted mx-empty">{M.empty}</p>
      )}
    </aside>
  )
}
