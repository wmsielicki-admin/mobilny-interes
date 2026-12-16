import {
  Calculator,
  Flag,
  ArrowUpRight,
  BadgeCheck,
  Clock,
  FilePlus2,
  FileText,
  Megaphone,
  MessageSquareText,
  PenLine,
  Plus,
  Receipt,
  Scale,
  Store,
  UserPlus,
  Wallet,
  Eye,
  ShieldCheck, ShieldAlert } from 'lucide-react'
import type { Payload, TypedUser } from 'payload'
import Link from 'next/link'
import React from 'react'

import { getRates, toPln } from '../../lib/fx'
import { countryName } from '../../lib/countries'
import { canImpersonate } from '../../lib/impersonate'
import { hasRole, isSuperAdmin, ROLE_SCOPES, type Role } from '../../access/roles'
import UpdatesPanel from './UpdatesPanel'

type Props = { payload: Payload; user?: TypedUser | null }

const daysAgoISO = (days: number) => new Date(Date.now() - days * 24 * 3600 * 1000).toISOString()
const num = (n: number) => new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0 }).format(n)
const pln = (n: number) =>
  new Intl.NumberFormat('pl-PL', {
    style: 'currency',
    currency: 'PLN',
    maximumFractionDigits: 0,
  }).format(n)
const date = (iso: string) =>
  new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' }).format(new Date(iso))

/** Pulpit panelu: najważniejsze liczby, sprawy do załatwienia i szybkie akcje. */
export default async function DashboardStats({ payload, user }: Props) {
  const since = daysAgoISO(30)
  const opts = { overrideAccess: true, depth: 0 } as const

  const [
    pending,
    published,
    newInquiries,
    inquiries30,
    users30,
    invoices30,
    expenses30,
    activeCampaigns,
    pendingList,
    latestInquiries,
    fx,
    newLeads,
    leads30,
    newReports,
  ] = await Promise.all([
    payload.count({
      collection: 'listings',
      where: { status: { equals: 'pending' } },
      overrideAccess: true,
    }),
    payload.count({
      collection: 'listings',
      where: { status: { equals: 'published' } },
      overrideAccess: true,
    }),
    payload.count({
      collection: 'inquiries',
      where: { status: { equals: 'new' } },
      overrideAccess: true,
    }),
    payload.count({
      collection: 'inquiries',
      where: { and: [{ createdAt: { greater_than: since } }, { status: { not_equals: 'spam' } }] },
      overrideAccess: true,
    }),
    payload.count({
      collection: 'users',
      where: { createdAt: { greater_than: since } },
      overrideAccess: true,
    }),
    payload.find({
      collection: 'invoices',
      where: {
        and: [{ issueDate: { greater_than: since } }, { status: { not_equals: 'cancelled' } }],
      },
      limit: 1000,
      ...opts,
    }),
    payload.find({
      collection: 'expenses',
      where: { date: { greater_than: since } },
      limit: 1000,
      ...opts,
    }),
    payload.count({
      collection: 'campaigns',
      where: { status: { equals: 'active' } },
      overrideAccess: true,
    }),
    payload.find({
      collection: 'listings',
      where: { status: { equals: 'pending' } },
      sort: '-createdAt',
      limit: 5,
      locale: 'pl',
      fallbackLocale: 'en',
      ...opts,
    }),
    payload.find({
      collection: 'inquiries',
      where: { status: { not_equals: 'spam' } },
      sort: '-createdAt',
      limit: 5,
      overrideAccess: true,
      depth: 1,
      locale: 'pl',
      fallbackLocale: 'en',
    }),
    getRates(),
    payload.count({
      collection: 'buyer-leads',
      where: { status: { equals: 'new' } },
      overrideAccess: true,
    }),
    payload.count({
      collection: 'buyer-leads',
      where: { createdAt: { greater_than: since } },
      overrideAccess: true,
    }),
    payload.count({
      collection: 'reports',
      where: { status: { equals: 'new' } },
      overrideAccess: true,
    }),
  ])

  // Kwoty w różnych walutach sumujemy w złotych (kurs NBP)
  const sumPln = (docs: Record<string, unknown>[], key: string) =>
    docs.reduce(
      (acc, d) =>
        acc +
        (typeof d[key] === 'number'
          ? (toPln(d[key] as number, d.currency as string, fx.rates) ?? 0)
          : 0),
      0,
    )
  const revenue = sumPln(invoices30.docs as never, 'totalNet')
  const costs = sumPln(expenses30.docs as never, 'amountNet')
  const result = revenue - costs

  // Każda rola widzi tylko swoje kafelki (admin i superadmin widzą wszystko)
  type Tile = {
    label: string
    value: string
    href: string
    hint?: string
    icon: React.ReactNode
    tone?: 'alert' | 'good' | 'bad'
    roles: Role[]
  }
  const allTiles: Tile[] = [
    {
      label: 'Do moderacji',
      value: num(pending.totalDocs),
      href: '/admin/collections/listings?where[status][equals]=pending',
      hint: pending.totalDocs ? 'ogłoszenia czekają na decyzję' : 'wszystko sprawdzone',
      icon: <Clock size={20} />,
      tone: pending.totalDocs ? 'alert' : undefined,
      roles: ['moderator', 'editor'],
    },
    {
      label: 'Opublikowane oferty',
      value: num(published.totalDocs),
      href: '/admin/collections/listings?where[status][equals]=published',
      hint: 'widoczne na stronie',
      icon: <Store size={20} />,
      roles: ['moderator', 'editor'],
    },
    {
      label: 'Nowe zapytania',
      value: num(newInquiries.totalDocs),
      href: '/admin/collections/inquiries?where[status][equals]=new',
      hint: `${num(inquiries30.totalDocs)} w ostatnich 30 dniach`,
      icon: <MessageSquareText size={20} />,
      tone: newInquiries.totalDocs ? 'alert' : undefined,
      roles: ['moderator'],
    },
    {
      label: 'Leady z kalkulatora',
      value: num(newLeads.totalDocs),
      href: '/admin/collections/buyer-leads?where[status][equals]=new',
      hint: `${num(leads30.totalDocs)} w ostatnich 30 dniach`,
      icon: <Calculator size={20} />,
      tone: newLeads.totalDocs ? 'alert' : undefined,
      roles: ['moderator', 'marketing'],
    },
    {
      label: 'Zgłoszenia ogłoszeń',
      value: num(newReports.totalDocs),
      href: '/admin/collections/reports?where[status][equals]=new',
      hint: newReports.totalDocs ? 'do sprawdzenia przez moderatora' : 'brak nowych zgłoszeń',
      icon: <Flag size={20} />,
      tone: newReports.totalDocs ? 'bad' : undefined,
      roles: ['moderator'],
    },
    {
      label: 'Nowi użytkownicy',
      value: num(users30.totalDocs),
      href: '/admin/collections/users',
      hint: 'ostatnie 30 dni',
      icon: <UserPlus size={20} />,
      roles: ['admin'],
    },
    {
      label: 'Przychód netto',
      value: pln(revenue),
      href: '/admin/collections/invoices',
      hint: `${num(invoices30.totalDocs)} faktur, 30 dni`,
      icon: <Wallet size={20} />,
      roles: ['finance'],
    },
    {
      label: 'Koszty netto',
      value: pln(costs),
      href: '/admin/collections/expenses',
      hint: `${num(expenses30.totalDocs)} pozycji, 30 dni`,
      icon: <Receipt size={20} />,
      roles: ['finance'],
    },
    {
      label: 'Wynik',
      value: pln(result),
      href: '/admin/collections/invoices',
      hint: 'przychód minus koszty, 30 dni',
      icon: <Scale size={20} />,
      tone: result > 0 ? 'good' : result < 0 ? 'bad' : undefined,
      roles: ['finance'],
    },
    {
      label: 'Aktywne kampanie',
      value: num(activeCampaigns.totalDocs),
      href: '/admin/collections/campaigns',
      hint: 'marketing i promocja',
      icon: <Megaphone size={20} />,
      roles: ['marketing', 'finance'],
    },
  ]

  const tiles = allTiles.filter((t) => hasRole(user, ...t.roles))

  const actions = [
    {
      label: 'Dodaj ogłoszenie',
      href: '/admin/collections/listings/create',
      icon: <Plus size={18} />,
      roles: ['moderator', 'editor'] as Role[],
    },
    {
      label: 'Wystaw fakturę',
      href: '/admin/collections/invoices/create',
      icon: <FilePlus2 size={18} />,
      roles: ['finance'] as Role[],
    },
    {
      label: 'Dodaj koszt',
      href: '/admin/collections/expenses/create',
      icon: <Receipt size={18} />,
      roles: ['finance', 'marketing'] as Role[],
    },
    {
      label: 'Napisz artykuł',
      href: '/admin/collections/posts/create',
      icon: <PenLine size={18} />,
      roles: ['editor', 'marketing'] as Role[],
    },
  ].filter((a) => hasRole(user, ...a.roles))
  const showModeration = hasRole(user, 'moderator', 'editor')
  const showInquiries = hasRole(user, 'moderator')
  const showFx = hasRole(user, 'finance')
  // Administrator widzi zakres wszystkich ról, pozostali tylko swoich
  const myRoles = ((user as { roles?: Role[] } | null)?.roles ?? []) as Role[]
  const seesAllRoles = myRoles.includes('admin') || myRoles.includes('superadmin')
  const roleScopes = ROLE_SCOPES.filter((r) => seesAllRoles || myRoles.includes(r.role))

  const today = new Intl.DateTimeFormat('pl-PL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Europe/Warsaw',
  }).format(new Date())

  return (
    <div className="mi-dash">
      <header className="mi-dash__hero">
        <div>
          <p className="mi-dash__date">{today}</p>
          <h1>Pulpit</h1>
          <p className="mi-dash__lead">
            Najważniejsze liczby i sprawy do załatwienia na Mobilny Interes.
          </p>
        </div>
        <div className="mi-dash__actions">
          {actions.map((a) => (
            <Link key={a.href} href={a.href} className="mi-btn">
              {a.icon}
              {a.label}
            </Link>
          ))}
          <a href="/" target="_blank" rel="noreferrer" className="mi-btn mi-btn--ghost">
            Zobacz stronę <ArrowUpRight size={16} />
          </a>
          {canImpersonate(user) && (
            <form method="post" action="/impersonate" className="mi-inline-form">
              <input type="hidden" name="user" value="demo" />
              <button
                type="submit"
                className="mi-btn mi-btn--ghost"
                title="Otwiera stronę jako zwykły użytkownik (konto demonstracyjne), bez hasła. Powrót jednym kliknięciem."
              >
                <Eye size={16} aria-hidden /> Zobacz jako użytkownik
              </button>
            </form>
          )}
        </div>
      </header>
      {!(user as { twoFactorEnabled?: boolean | null } | null)?.twoFactorEnabled && (
        <Link className="mi-2fa-banner" href="/admin/dwuetapowa">
          <ShieldAlert size={20} aria-hidden />
          <span><strong>Zabezpiecz konto kodem z telefonu.</strong> Włącz weryfikację dwuetapową: bez niej do panelu wystarczy samo hasło.</span>
        </Link>
      )}

      <section aria-label="Najważniejsze liczby" className="mi-dash__tiles">
        {tiles.map((t) => (
          <Link
            key={t.label}
            href={t.href}
            className={`mi-tile${t.tone ? ` mi-tile--${t.tone}` : ''}`}
          >
            <span className="mi-tile__icon" aria-hidden>
              {t.icon}
            </span>
            <span className="mi-tile__label">{t.label}</span>
            <span className="mi-tile__value">{t.value}</span>
            {t.hint && <span className="mi-tile__hint">{t.hint}</span>}
          </Link>
        ))}
      </section>

      <div className="mi-dash__cols">
        {showModeration && (
          <section className="mi-panel">
            <div className="mi-panel__head">
              <h2>
                <BadgeCheck size={18} aria-hidden /> Czeka na moderację
              </h2>
              <Link href="/admin/collections/listings?where[status][equals]=pending">
                Wszystkie
              </Link>
            </div>
            {pendingList.docs.length ? (
              <ul className="mi-list">
                {pendingList.docs.map((l) => (
                  <li key={l.id}>
                    <Link href={`/admin/collections/listings/${l.id}`}>
                      <span className="mi-list__title">{l.title}</span>
                      <span className="mi-list__meta">
                        {[l.city, countryName(l.country, 'pl')].filter(Boolean).join(', ')} ·{' '}
                        {date(l.createdAt)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mi-empty">Brak ogłoszeń do sprawdzenia.</p>
            )}
          </section>
        )}

        {showInquiries && (
          <section className="mi-panel">
            <div className="mi-panel__head">
              <h2>
                <MessageSquareText size={18} aria-hidden /> Najnowsze zapytania
              </h2>
              <Link href="/admin/collections/inquiries">Wszystkie</Link>
            </div>
            {latestInquiries.docs.length ? (
              <ul className="mi-list">
                {latestInquiries.docs.map((i) => (
                  <li key={i.id}>
                    <Link href={`/admin/collections/inquiries/${i.id}`}>
                      <span className="mi-list__title">
                        {i.name}
                        {i.status === 'new' && <em className="mi-badge">nowe</em>}
                      </span>
                      <span className="mi-list__meta">
                        {typeof i.listing === 'object' && i.listing
                          ? i.listing.title
                          : 'Zapytanie ogólne'}{' '}
                        · {date(i.createdAt)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mi-empty">
                Jeszcze nikt nie napisał. Zapytania z formularzy pojawią się tutaj.
              </p>
            )}
          </section>
        )}
      </div>

      {isSuperAdmin(user) && <UpdatesPanel />}

      {showFx && (
        <p className="mi-dash__note">
          <FileText size={14} aria-hidden /> Kwoty w złotych po średnim kursie NBP
          {fx.date ? ` z ${fx.date}` : ''}.
        </p>
      )}
      {roleScopes.length > 0 && (
        <section className="mi-panel mi-roles" aria-label="Role i uprawnienia">
          <div className="mi-panel__head">
            <h2>
              <ShieldCheck size={18} aria-hidden /> {seesAllRoles ? 'Role i uprawnienia' : 'Twoja rola'}
            </h2>
            {seesAllRoles && <Link href="/admin/collections/users">Zespół</Link>}
          </div>
          <ul className="mi-list">
            {roleScopes.map((r) => (
              <li key={r.role} className="mi-roles__item">
                <span className="mi-list__title">
                  {r.label}
                  {r.review && <em className="mi-badge mi-badge--review">może się zmienić</em>}
                </span>
                <span className="mi-list__meta">{r.scope}</span>
                {r.review && <span className="mi-roles__review">{r.review}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <h2 className="mi-dash__section">Moduły</h2>
    </div>
  )
}
