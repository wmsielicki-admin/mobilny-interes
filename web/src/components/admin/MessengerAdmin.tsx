import { Gutter, SetStepNav } from '@payloadcms/ui'
import {
  ArrowLeft,
  CalendarClock,
  ExternalLink,
  FileText,
  Lock,
  LockOpen,
  MessagesSquare,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { ListViewServerProps, Where } from 'payload'
import React from 'react'

import type { Conversation, Listing, Message, User } from '@/payload-types'
import { hasRole, twoFactorPending } from '../../access/roles'
import { CONTACT_FLAGS } from '../../lib/contactFilter'
import { sessionUser } from '../../lib/sessionUser'
import { AutoRefresh, ScrollToLatest } from '../../app/(frontend)/components/Messenger'
import { contactAction, statusAction, teamMessageAction } from './messengerActions'

const BASE = '/admin/collections/conversations'

const FILTERS = [
  { key: 'active', label: 'Aktywne', where: { status: { not_equals: 'closed' } } },
  { key: 'review', label: 'Do sprawdzenia', where: { status: { equals: 'review' } } },
  { key: 'meeting', label: 'Spotkania', where: { meetingRequestedAt: { exists: true } } },
  { key: 'closed', label: 'Zamknięte', where: { status: { equals: 'closed' } } },
  { key: 'all', label: 'Wszystkie', where: {} },
] as const satisfies readonly { key: string; label: string; where: Where }[]

const STATUS: Record<string, { label: string; tone: string }> = {
  open: { label: 'Otwarta', tone: 'ok' },
  review: { label: 'Do sprawdzenia', tone: 'bad' },
  closed: { label: 'Zamknięta', tone: 'info' },
}

const ERRORS: Record<string, string> = {
  empty: 'Wpisz treść wiadomości.',
  tooLong: 'Wiadomość jest za długa.',
  note: 'Przy odblokowaniu wpisz podstawę (np. potwierdzenie przedstawienia z dnia…).',
  notFound: 'Nie znaleziono rozmowy.',
}

const flagLabel = (v: string) => CONTACT_FLAGS.find((f) => f.value === v)?.label.pl ?? v
const person = (u: unknown) => {
  if (!u || typeof u !== 'object') return 'Konto usunięte'
  const x = u as User
  return x.name?.trim() || x.email
}
const fmtShort = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' })
const fmtLong = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Warsaw' })

const str = (v: unknown) => (Array.isArray(v) ? String(v[0] ?? '') : typeof v === 'string' ? v : '')

/**
 * Komunikator w panelu (zastępuje tabelę „Rozmowy”): lista rozmów po lewej, czat po prawej.
 * Moderator widzi też wiadomości zatrzymane przez filtr, może napisać jako zespół portalu,
 * zmienić status i odblokować wymianę kontaktów. Szczegóły i prowizja zostają w karcie rozmowy.
 */
export default async function MessengerAdmin(props: ListViewServerProps) {
  const { payload, searchParams } = props
  // Do decyzji o dostępie pełny użytkownik z sesji (props.user ma przycięte pola 2FA)
  const user = (await sessionUser(payload, props as never, props.user as never)) as User | null
  if (!user) redirect(`/admin/login?redirect=${encodeURIComponent(BASE)}`)
  if (twoFactorPending(user)) redirect(`/admin/unauthorized?redirect=${encodeURIComponent(BASE)}`)
  const canModerate = hasRole(user, 'moderator')
  if (!hasRole(user, 'moderator', 'finance')) redirect('/admin')

  const filterKey = FILTERS.some((f) => f.key === str(searchParams?.f)) ? str(searchParams?.f) : 'active'
  const filter = FILTERS.find((f) => f.key === filterKey)!
  const q = str(searchParams?.q).trim().slice(0, 100)
  const selectedId = Number(str(searchParams?.c)) || null
  const err = ERRORS[str(searchParams?.err)]

  const where: Where = q ? { and: [filter.where, { title: { like: q } }] } : filter.where
  const [{ docs: convs }, ...counts] = await Promise.all([
    payload.find({
      collection: 'conversations',
      where,
      sort: '-lastMessageAt',
      depth: 1,
      limit: 100,
      overrideAccess: true,
      joins: { messages: false },
      select: { title: true, listing: true, buyer: true, seller: true, status: true, contactUnlocked: true, blockedAttempts: true, meetingRequestedAt: true, lastMessageAt: true },
    }),
    ...FILTERS.map((f) => payload.count({ collection: 'conversations', where: f.where, overrideAccess: true })),
  ])

  const conv: Conversation | null = selectedId
    ? await payload.findByID({ collection: 'conversations', id: selectedId, depth: 1, overrideAccess: true, joins: { messages: false } }).catch(() => null)
    : null
  const messages: Message[] = conv
    ? (await payload.find({ collection: 'messages', where: { conversation: { equals: conv.id } }, sort: 'createdAt', limit: 500, depth: 1, overrideAccess: true })).docs
    : []

  const link = (params: Record<string, string | number | null | undefined>) => {
    const sp = new URLSearchParams()
    const merged = { f: filterKey === 'active' ? null : filterKey, q: q || null, ...params }
    for (const [k, v] of Object.entries(merged)) if (v != null && v !== '') sp.set(k, String(v))
    const s = sp.toString()
    return s ? `${BASE}?${s}` : BASE
  }
  const back = link({ c: conv?.id })
  const listing = conv && typeof conv.listing === 'object' ? (conv.listing as Listing) : null
  const buyerId = conv && typeof conv.buyer === 'object' ? conv.buyer?.id : conv?.buyer
  const authorOf = (m: Message) => {
    const sid = typeof m.sender === 'object' ? m.sender?.id : m.sender
    if (m.kind === 'system') return sid ? `Zespół portalu (${person(m.sender)})` : 'Portal'
    return `${sid === buyerId ? 'Kupujący' : 'Sprzedający'}: ${person(m.sender)}`
  }
  const sideOf = (m: Message) => {
    if (m.kind === 'system') return 'team'
    const sid = typeof m.sender === 'object' ? m.sender?.id : m.sender
    return sid === buyerId ? 'buyer' : 'seller'
  }

  return (
    <Gutter className="mi-mx-wrap">
      <SetStepNav nav={[{ label: 'Komunikator' }]} />
      <div className={`mi-mx${conv ? ' mi-mx--open' : ''}`}>
        <aside className="mi-mx__list" aria-label="Rozmowy">
          <div className="mi-mx__listhead">
            <h1>Komunikator</h1>
            <form method="get" action={BASE} className="mi-mx__search" role="search">
              {filterKey !== 'active' && <input type="hidden" name="f" value={filterKey} />}
              <Search size={16} aria-hidden />
              <label className="sr-only" htmlFor="mi-mx-q">Szukaj rozmowy</label>
              <input id="mi-mx-q" name="q" type="search" defaultValue={q} placeholder="Szukaj po ogłoszeniu" />
            </form>
            <nav className="mi-mx__filters" aria-label="Filtr rozmów">
              {FILTERS.map((f, i) => (
                <Link key={f.key} href={link({ f: f.key === 'active' ? null : f.key, c: null })} className={f.key === filterKey ? 'is-active' : undefined} aria-current={f.key === filterKey ? 'page' : undefined}>
                  {f.label} <span className="mi-mx__count">{counts[i]?.totalDocs ?? 0}</span>
                </Link>
              ))}
            </nav>
          </div>
          {convs.length ? (
            <ul className="mi-mx__items">
              {convs.map((c) => {
                const l = typeof c.listing === 'object' ? (c.listing as Listing) : null
                const st = STATUS[c.status ?? 'open'] ?? STATUS.open
                return (
                  <li key={c.id}>
                    <Link href={link({ c: c.id })} className={`mi-mx__item${c.id === conv?.id ? ' is-active' : ''}`} aria-current={c.id === conv?.id ? 'true' : undefined}>
                      <span className="mi-mx__itemtop">
                        <strong>{l?.title ?? c.title ?? `Rozmowa ${c.id}`}</strong>
                        {c.lastMessageAt && <time dateTime={c.lastMessageAt}>{fmtShort.format(new Date(c.lastMessageAt))}</time>}
                      </span>
                      <span className="mi-mx__who">{person(c.buyer)} → {person(c.seller)}</span>
                      <span className="mi-mx__tags">
                        {c.status !== 'open' && <span className={`mi-pill mi-pill--${st.tone}`}>{st.label}</span>}
                        {(c.blockedAttempts ?? 0) > 0 && (
                          <span className="mi-pill mi-pill--warn"><ShieldAlert size={12} aria-hidden /> Zatrzymane: {c.blockedAttempts}</span>
                        )}
                        {c.meetingRequestedAt && <span className="mi-pill mi-pill--info"><CalendarClock size={12} aria-hidden /> Spotkanie</span>}
                        {c.contactUnlocked && <span className="mi-pill mi-pill--ok"><LockOpen size={12} aria-hidden /> Kontakt odblokowany</span>}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="mi-mx__empty">{q ? 'Brak rozmów pasujących do wyszukiwania.' : 'Brak rozmów w tym widoku.'}</p>
          )}
        </aside>

        <section className="mi-mx__chat" aria-label="Rozmowa">
          {conv ? (
            <>
              <AutoRefresh />
              <ScrollToLatest count={messages.length} selector=".mi-mx__msgs" />
              <header className="mi-mx__chathead">
                <Link href={link({ c: null })} className="mi-mx__back"><ArrowLeft size={16} aria-hidden /> Wszystkie rozmowy</Link>
                <div className="mi-mx__title">
                  <h2>{listing?.title ?? conv.title}</h2>
                  <span className={`mi-pill mi-pill--${(STATUS[conv.status ?? 'open'] ?? STATUS.open).tone}`}>{(STATUS[conv.status ?? 'open'] ?? STATUS.open).label}</span>
                </div>
                <p className="mi-mx__people">
                  <span>Kupujący: <strong>{person(conv.buyer)}</strong></span>
                  <span>Sprzedający: <strong>{person(conv.seller)}</strong></span>
                  {conv.meetingRequestedAt && <span><CalendarClock size={14} aria-hidden /> Prośba o spotkanie: {fmtLong.format(new Date(conv.meetingRequestedAt))}</span>}
                </p>
                <div className="mi-mx__links">
                  <Link href={`${BASE}/${conv.id}`}><FileText size={15} aria-hidden /> Szczegóły i prowizja</Link>
                  {listing?.id && <Link href={`/admin/collections/listings/${listing.id}`}><FileText size={15} aria-hidden /> Ogłoszenie w panelu</Link>}
                  {listing?.slug && <a href={`/listings/${listing.slug}`} target="_blank" rel="noreferrer"><ExternalLink size={15} aria-hidden /> Ogłoszenie na stronie</a>}
                </div>
              </header>

              {err && <p className="mi-mx__error" role="alert">{err}</p>}

              <ol className="mi-mx__msgs">
                {messages.length === 0 && <li className="mi-mx__empty">Brak wiadomości.</li>}
                {messages.map((m) => {
                  const blocked = m.status === 'blocked'
                  return (
                    <li key={m.id} className={`mi-mx__msg mi-mx__msg--${sideOf(m)}${blocked ? ' is-blocked' : ''}${m.kind === 'meeting' ? ' is-meeting' : ''}`}>
                      <div className="mi-mx__meta">
                        {m.kind === 'system' && <ShieldCheck size={13} aria-hidden />}
                        {m.kind === 'meeting' && <CalendarClock size={13} aria-hidden />}
                        <span>{authorOf(m)}</span>
                        <time dateTime={m.createdAt}>{fmtLong.format(new Date(m.createdAt))}</time>
                      </div>
                      {blocked && (
                        <p className="mi-mx__held">
                          <ShieldAlert size={14} aria-hidden /> Zatrzymana, nie dotarła do odbiorcy
                          {m.flags?.length ? `: ${m.flags.map(flagLabel).join(', ')}` : ''}
                        </p>
                      )}
                      {m.kind === 'meeting' && <p className="mi-mx__held mi-mx__held--info">Prośba o spotkanie: zorganizuj je przez zespół</p>}
                      <p className="mi-mx__body">{m.body}</p>
                    </li>
                  )
                })}
              </ol>

              <div className="mi-mx__actions">
                <form action={teamMessageAction} className="mi-mx__compose">
                  <input type="hidden" name="conversation" value={conv.id} />
                  <input type="hidden" name="back" value={back} />
                  <label htmlFor="mi-mx-body">Napisz jako zespół portalu (widzą obie strony)</label>
                  <div className="mi-mx__composerow">
                    <textarea id="mi-mx-body" name="body" rows={2} maxLength={4000} required placeholder="Np. termin spotkania, prośba o dokumenty, przypomnienie zasad" />
                    <button type="submit" className="mi-mx__btn mi-mx__btn--primary"><Send size={16} aria-hidden /> Wyślij</button>
                  </div>
                </form>
                <div className="mi-mx__tools">
                  <form action={statusAction} className="mi-mx__status">
                    <input type="hidden" name="conversation" value={conv.id} />
                    <input type="hidden" name="back" value={back} />
                    <label htmlFor="mi-mx-status">Status</label>
                    <select id="mi-mx-status" name="status" defaultValue={conv.status ?? 'open'}>
                      {Object.entries(STATUS).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}
                    </select>
                    <button type="submit" className="mi-mx__btn">Zapisz</button>
                  </form>
                  {canModerate && (
                    conv.contactUnlocked ? (
                      <form action={contactAction} className="mi-mx__unlock mi-mx__unlock--row">
                        <input type="hidden" name="conversation" value={conv.id} />
                        <input type="hidden" name="back" value={back} />
                        <input type="hidden" name="unlock" value="0" />
                        <span className="mi-pill mi-pill--ok"><LockOpen size={12} aria-hidden /> Kontakt odblokowany</span>
                        {conv.unlockNote && <span className="mi-mx__note">Podstawa: {conv.unlockNote}</span>}
                        <button type="submit" className="mi-mx__btn"><Lock size={15} aria-hidden /> Zablokuj ponownie</button>
                      </form>
                    ) : (
                      <details className="mi-mx__unlockbox">
                        <summary><LockOpen size={15} aria-hidden /> Odblokuj wymianę kontaktów</summary>
                        <form action={contactAction} className="mi-mx__unlock">
                          <input type="hidden" name="conversation" value={conv.id} />
                          <input type="hidden" name="back" value={back} />
                          <input type="hidden" name="unlock" value="1" />
                          <p>Tylko gdy sprzedający podpisał potwierdzenie, że kupującego przedstawił portal (podstawa prowizji).</p>
                          <label htmlFor="mi-mx-note">Podstawa odblokowania</label>
                          <input id="mi-mx-note" name="note" required placeholder="Np. potwierdzenie przedstawienia z dnia…" />
                          <button type="submit" className="mi-mx__btn mi-mx__btn--primary">Odblokuj</button>
                        </form>
                      </details>
                    )
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="mi-mx__placeholder">
              <MessagesSquare size={36} aria-hidden />
              <p>Wybierz rozmowę z listy. Wiadomości zatrzymane przez filtr są oznaczone na czerwono.</p>
            </div>
          )}
        </section>
      </div>
    </Gutter>
  )
}
