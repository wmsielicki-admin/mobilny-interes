import { ArrowLeft, CalendarClock, LockOpen, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import type { Listing, Message } from '@/payload-types'
import { href, intlLocale } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { markRead, roleIn } from '@/lib/messenger'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { AutoRefresh, Composer, MeetingRequest, ScrollToLatest } from '../../components/Messenger'
import ConversationList from '../ConversationList'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.messenger.title, robots: { index: false } }
}

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { locale, t } = await getT()
  const M = t.messenger
  const { id: raw } = await params
  const id = Number(raw)
  const user = await getCurrentUser()
  if (!user) redirect(href(locale, `/login?next=${href(locale, `/messages/${raw}`)}`))
  if (!Number.isInteger(id) || id <= 0) notFound()
  const payload = await getPayloadClient()
  const conv = await payload
    .findByID({ collection: 'conversations', id, depth: 1, user, overrideAccess: false, locale, joins: { messages: false } })
    .catch(() => null)
  const role = conv ? roleIn(conv, user.id) : null
  // Moderator może czytać każdą rozmowę, ale tylko w panelu; tu wyłącznie strony rozmowy
  if (!conv || !role) notFound()
  const { docs: messages } = await payload.find({
    collection: 'messages',
    where: { conversation: { equals: conv.id } },
    sort: 'createdAt',
    limit: 500,
    depth: 0,
    user,
    overrideAccess: false,
  })
  await markRead(payload, conv, role)
  const listing = typeof conv.listing === 'object' ? (conv.listing as Listing) : null
  const fmt = new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'short', timeStyle: 'short' })
  const otherLabel = role === 'buyer' ? M.seller : M.buyer
  const author = (m: Message) => {
    if (m.kind === 'system' || !m.sender) return M.platform
    return m.sender === user.id ? M.you : otherLabel
  }

  return (
    <div className="shell section mx-page">
      <div className="mx mx--open">
        <ConversationList user={user} locale={locale} activeId={conv.id} />
        <section className="mx-chat conversation" aria-label={listing?.title ?? conv.title ?? M.title}>
          <AutoRefresh />
          <ScrollToLatest count={messages.length} />
          <header className="mx-chathead">
            <Link href={href(locale, '/messages')} className="back mx-back"><ArrowLeft aria-hidden size={18} /> {M.back}</Link>
            <h2>{listing?.title ?? conv.title}</h2>
            <p className="muted">
              {role === 'buyer' ? M.asBuyer : M.asSeller}
              {listing?.slug ? <> · <Link href={href(locale, `/listings/${listing.slug}`)}>{M.listingLink}</Link></> : null}
            </p>
            <details className="mx-rules msg-rules">
              <summary><ShieldCheck aria-hidden size={16} /> {M.rulesTitle}</summary>
              <ul>{M.rules.map((r) => <li key={r}>{r}</li>)}</ul>
            </details>
          </header>
          <ol className="msg-list">
            {messages.length === 0 && <li className="muted">{M.noMessages}</li>}
            {messages.map((m) => {
              const mine = m.sender === user.id && m.kind !== 'system'
              const cls = ['msg', mine ? 'mine' : 'theirs', m.kind !== 'text' ? m.kind : ''].filter(Boolean).join(' ')
              return (
                <li key={m.id} className={cls}>
                  <div className="msg-meta">
                    {m.kind === 'meeting' && <CalendarClock aria-hidden size={14} />}
                    {m.kind === 'system' && <ShieldCheck aria-hidden size={14} />}
                    <span>{author(m)}</span>
                    {m.kind === 'meeting' && <span className="msg-tag">{M.meetingTag}</span>}
                    <time dateTime={m.createdAt}>{fmt.format(new Date(m.createdAt))}</time>
                  </div>
                  <p className="pre-line">{m.body}</p>
                </li>
              )
            })}
          </ol>
          <div className="mx-compose">
            {conv.status === 'closed' ? (
              <p className="alert">{M.closed}</p>
            ) : (
              <>
                {conv.contactUnlocked && <p className="alert ok"><LockOpen aria-hidden size={16} /> {M.unlocked}</p>}
                <Composer conversationId={conv.id} locale={locale} />
                <MeetingRequest conversationId={conv.id} locale={locale} />
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
