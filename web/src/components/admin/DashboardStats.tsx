import {
  ArrowUpRight,
  BookOpenText,
  Building2,
  Calculator,
  CalendarDays,
  CheckCircle2,
  Clock,
  FilePlus2,
  FileText,
  Flag,
  FolderOpen,
  ImageIcon,
  LogIn,
  Megaphone,
  MessageSquareText,
  MessagesSquare,
  PenLine,
  Plus,
  RadioTower,
  Receipt,
  ReceiptText,
  Scale,
  ShieldAlert,
  SquareUser,
  Store,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import type { Payload, SanitizedPermissions, TypedUser } from 'payload'
import Link from 'next/link'
import React from 'react'

import { getRates, toPln } from '../../lib/fx'
import { hasRole, isSuperAdmin, type Role } from '../../access/roles'
import RoleScopes from './RoleScopes'
import { sessionUser } from '../../lib/sessionUser'
import AdminSection from './AdminSection'
import UpdatesPanel from './UpdatesPanel'
import LoginActivityWidget from './stats/LoginActivityWidget'

type Props = {
  payload: Payload
  user?: TypedUser | null
  permissions?: SanitizedPermissions
  initPageResult?: { req?: { user?: TypedUser | null } }
}

const daysAgoISO = (days: number) => new Date(Date.now() - days * 24 * 3600 * 1000).toISOString()
const num = (n: number) => new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0 }).format(n)
const pln = (n: number) =>
  new Intl.NumberFormat('pl-PL', {
    style: 'currency',
    currency: 'PLN',
    maximumFractionDigits: 0,
  }).format(n)

/** „czeka od dziś / 1 dnia / 3 dni” dla najstarszej sprawy w kolejce */
function waiting(iso?: string | null) {
  if (!iso) return null
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / (24 * 3600 * 1000))
  if (days <= 0) return 'najstarsze czeka od dziś'
  return `najstarsze czeka ${days} ${days === 1 ? 'dzień' : 'dni'}`
}

/** Sekcje panelu w kolejności menu, z ikoną z menu. Kolekcje ukryte w menu (np. wiadomości) pomijamy. */
const SECTIONS: { group: string; items: { slug: string; global?: boolean; icon: React.ReactNode }[] }[] = [
  {
    group: 'Giełda firm',
    items: [
      { slug: 'listings', icon: <Store size={18} /> },
      { slug: 'inquiries', icon: <MessageSquareText size={18} /> },
      { slug: 'conversations', icon: <MessagesSquare size={18} /> },
      { slug: 'reports', icon: <Flag size={18} /> },
    ],
  },
  {
    group: 'Klienci',
    items: [
      { slug: 'users', icon: <Users size={18} /> },
      { slug: 'login-events', icon: <LogIn size={18} /> },
      { slug: 'contacts', icon: <SquareUser size={18} /> },
      { slug: 'buyer-leads', icon: <Calculator size={18} /> },
    ],
  },
  {
    group: 'Treści i marketing',
    items: [
      { slug: 'posts', icon: <BookOpenText size={18} /> },
      { slug: 'media', icon: <ImageIcon size={18} /> },
      { slug: 'channels', icon: <RadioTower size={18} /> },
      { slug: 'campaigns', icon: <Megaphone size={18} /> },
      { slug: 'content-plan', icon: <CalendarDays size={18} /> },
    ],
  },
  {
    group: 'Finanse',
    items: [
      { slug: 'invoices', icon: <FileText size={18} /> },
      { slug: 'expenses', icon: <ReceiptText size={18} /> },
      { slug: 'documents', icon: <FolderOpen size={18} /> },
      { slug: 'company-details', global: true, icon: <Building2 size={18} /> },
    ],
  },
]

const plLabel = (l: unknown, fallback: string): string => {
  if (typeof l === 'string') return l
  if (l && typeof l === 'object' && 'pl' in l) return String((l as { pl: string }).pl)
  return fallback
}

/**
 * Pulpit panelu, od góry: aktualizacje (superadmin), „Do zrobienia teraz” (tylko sprawy, które czekają,
 * każda z jednym przyciskiem), najważniejsze liczby, wszystkie sekcje z liczbą wpisów, na dole Setup.
 * Każda rola widzi tylko swoje sprawy, liczby i sekcje.
 */
export default async function DashboardStats(props: Props) {
  const { payload, permissions } = props
  // Role sprawdzamy na pełnym użytkowniku z sesji (props.user nie ma danych 2FA)
  const user = await sessionUser(payload, props, props.user)
  const since = daysAgoISO(30)
  const opts = { overrideAccess: true, depth: 0 } as const
  const now = new Date().toISOString()

  const [
    pending,
    oldestPending,
    published,
    newInquiries,
    oldestInquiry,
    inquiries30,
    users30,
    invoices30,
    expenses30,
    activeCampaigns,
    fx,
    newLeads,
    newReports,
    reviewConversations,
    overdueInvoices,
  ] = await Promise.all([
    payload.count({ collection: 'listings', where: { status: { equals: 'pending' } }, overrideAccess: true }),
    payload.find({ collection: 'listings', where: { status: { equals: 'pending' } }, sort: 'updatedAt', limit: 1, select: { updatedAt: true }, ...opts }),
    payload.count({ collection: 'listings', where: { status: { equals: 'published' } }, overrideAccess: true }),
    payload.count({ collection: 'inquiries', where: { status: { equals: 'new' } }, overrideAccess: true }),
    payload.find({ collection: 'inquiries', where: { status: { equals: 'new' } }, sort: 'createdAt', limit: 1, select: { createdAt: true }, ...opts }),
    payload.count({
      collection: 'inquiries',
      where: { and: [{ createdAt: { greater_than: since } }, { status: { not_equals: 'spam' } }] },
      overrideAccess: true,
    }),
    payload.count({ collection: 'users', where: { createdAt: { greater_than: since } }, overrideAccess: true }),
    payload.find({
      collection: 'invoices',
      where: { and: [{ issueDate: { greater_than: since } }, { status: { not_equals: 'cancelled' } }] },
      limit: 1000,
      ...opts,
    }),
    payload.find({ collection: 'expenses', where: { date: { greater_than: since } }, limit: 1000, ...opts }),
    payload.count({ collection: 'campaigns', where: { status: { equals: 'active' } }, overrideAccess: true }),
    getRates(),
    payload.count({ collection: 'buyer-leads', where: { status: { equals: 'new' } }, overrideAccess: true }),
    payload.count({ collection: 'reports', where: { status: { equals: 'new' } }, overrideAccess: true }),
    payload.count({ collection: 'conversations', where: { status: { equals: 'review' } }, overrideAccess: true }),
    payload.count({
      collection: 'invoices',
      where: {
        or: [
          { status: { equals: 'overdue' } },
          { and: [{ status: { equals: 'issued' } }, { dueDate: { less_than: now } }] },
        ],
      },
      overrideAccess: true,
    }),
  ])

  // Kwoty w różnych walutach sumujemy w złotych (kurs NBP)
  const sumPln = (docs: Record<string, unknown>[], key: string) =>
    docs.reduce(
      (acc, d) =>
        acc + (typeof d[key] === 'number' ? (toPln(d[key] as number, d.currency as string, fx.rates) ?? 0) : 0),
      0,
    )
  const revenue = sumPln(invoices30.docs as never, 'totalNet')
  const costs = sumPln(expenses30.docs as never, 'amountNet')
  const result = revenue - costs

  // 1. Do zrobienia teraz: tylko sprawy z liczbą > 0, w kolejności pilności
  type Todo = { count: number; title: string; hint: string; href: string; action: string; urgent?: boolean; roles: Role[] }
  const allTodos: Todo[] = [
    {
      count: pending.totalDocs,
      title: pending.totalDocs === 1 ? 'Ogłoszenie czeka na moderację' : 'Ogłoszenia czekają na moderację',
      hint: [waiting(oldestPending.docs[0]?.updatedAt), 'sprawdź dane i opublikuj albo odrzuć z uzasadnieniem'].filter(Boolean).join(' · '),
      href: '/admin/collections/listings?where[status][equals]=pending&sort=updatedAt',
      action: 'Sprawdź',
      urgent: true,
      roles: ['moderator', 'editor'],
    },
    {
      count: newReports.totalDocs,
      title: newReports.totalDocs === 1 ? 'Zgłoszenie ogłoszenia od użytkownika' : 'Zgłoszenia ogłoszeń od użytkowników',
      hint: 'ktoś uważa, że oferta łamie zasady',
      href: '/admin/collections/reports?where[status][equals]=new',
      action: 'Zobacz zgłoszenia',
      urgent: true,
      roles: ['moderator'],
    },
    {
      count: newInquiries.totalDocs,
      title: newInquiries.totalDocs === 1 ? 'Nowe zapytanie bez odpowiedzi' : 'Nowe zapytania bez odpowiedzi',
      hint: [waiting(oldestInquiry.docs[0]?.createdAt), 'kupujący pytają o oferty lub kontakt'].filter(Boolean).join(' · '),
      href: '/admin/collections/inquiries?where[status][equals]=new&sort=createdAt',
      action: 'Odpowiedz',
      roles: ['moderator'],
    },
    {
      count: reviewConversations.totalDocs,
      title: reviewConversations.totalDocs === 1 ? 'Rozmowa do sprawdzenia w komunikatorze' : 'Rozmowy do sprawdzenia w komunikatorze',
      hint: 'ktoś kilka razy próbował podać telefon lub e-mail',
      href: '/admin/collections/conversations',
      action: 'Otwórz komunikator',
      roles: ['moderator'],
    },
    {
      count: newLeads.totalDocs,
      title: newLeads.totalDocs === 1 ? 'Nowy kupujący z kalkulatora' : 'Nowi kupujący z kalkulatora',
      hint: 'zostawili kontakt i budżet, czekają na telefon lub e-mail',
      href: '/admin/collections/buyer-leads?where[status][equals]=new',
      action: 'Skontaktuj się',
      roles: ['moderator', 'marketing'],
    },
    {
      count: overdueInvoices.totalDocs,
      title: overdueInvoices.totalDocs === 1 ? 'Faktura po terminie płatności' : 'Faktury po terminie płatności',
      hint: 'przypomnij klientowi albo oznacz jako opłaconą',
      href: '/admin/collections/invoices?where[or][0][status][equals]=overdue&where[or][1][and][0][status][equals]=issued',
      action: 'Zobacz faktury',
      urgent: true,
      roles: ['finance'],
    },
  ]
  const myTodos = allTodos.filter((t) => hasRole(user, ...t.roles))
  const todos = myTodos.filter((t) => t.count > 0)

  // 2. Najważniejsze liczby: stan, nie kolejka (kolejki są wyżej); kolejność = ważność
  type Tile = { label: string; value: string; href: string; hint?: string; icon: React.ReactNode; tone?: 'good' | 'bad'; roles: Role[] }
  const allTiles: Tile[] = [
    { label: 'Opublikowane oferty', value: num(published.totalDocs), href: '/admin/collections/listings?where[status][equals]=published', hint: 'widoczne na stronie', icon: <Store size={20} />, roles: ['moderator', 'editor'] },
    { label: 'Zapytania', value: num(inquiries30.totalDocs), href: '/admin/collections/inquiries', hint: 'ostatnie 30 dni', icon: <MessageSquareText size={20} />, roles: ['moderator'] },
    { label: 'Przychód netto', value: pln(revenue), href: '/admin/collections/invoices', hint: `${num(invoices30.totalDocs)} faktur, 30 dni`, icon: <Wallet size={20} />, roles: ['finance'] },
    { label: 'Wynik', value: pln(result), href: '/admin/collections/invoices', hint: 'przychód minus koszty, 30 dni', icon: <Scale size={20} />, tone: result > 0 ? 'good' : result < 0 ? 'bad' : undefined, roles: ['finance'] },
    { label: 'Nowi użytkownicy', value: num(users30.totalDocs), href: '/admin/collections/users', hint: 'ostatnie 30 dni', icon: <UserPlus size={20} />, roles: ['admin'] },
    { label: 'Koszty netto', value: pln(costs), href: '/admin/collections/expenses', hint: `${num(expenses30.totalDocs)} pozycji, 30 dni`, icon: <Receipt size={20} />, roles: ['finance'] },
    { label: 'Aktywne kampanie', value: num(activeCampaigns.totalDocs), href: '/admin/collections/campaigns', hint: 'marketing i promocja', icon: <Megaphone size={20} />, roles: ['marketing', 'finance'] },
  ]
  // Najwyżej 5 liczb (jeden rząd), w kolejności ważności
  const tiles = allTiles.filter((t) => hasRole(user, ...t.roles)).slice(0, 5)

  // 3. Wszystkie sekcje: tylko te, które ta osoba może otworzyć (jak w menu), z liczbą wpisów
  const sections = (
    await Promise.all(
      SECTIONS.map(async (s) => {
        const items = (
          await Promise.all(
            s.items.map(async (item) => {
              if (item.global) {
                const g = payload.config.globals.find((x) => x.slug === item.slug)
                if (!g || !permissions?.globals?.[item.slug]?.read) return null
                return { href: `/admin/globals/${item.slug}`, label: plLabel(g.label, item.slug), count: null as number | null, icon: item.icon }
              }
              const c = payload.config.collections.find((x) => x.slug === item.slug)
              if (!c || !permissions?.collections?.[item.slug]?.read) return null
              const { totalDocs } = await payload
                .count({ collection: item.slug as 'listings', overrideAccess: true })
                .catch(() => ({ totalDocs: null as number | null }))
              return { href: `/admin/collections/${item.slug}`, label: plLabel(c.labels?.plural, item.slug), count: totalDocs, icon: item.icon }
            }),
          )
        ).filter((x): x is NonNullable<typeof x> => Boolean(x))
        return { group: s.group, items }
      }),
    )
  ).filter((s) => s.items.length)

  const actions = [
    { label: 'Dodaj ogłoszenie', href: '/admin/collections/listings/create', icon: <Plus size={18} />, roles: ['moderator', 'editor'] as Role[] },
    { label: 'Wystaw fakturę', href: '/admin/collections/invoices/create', icon: <FilePlus2 size={18} />, roles: ['finance'] as Role[] },
    { label: 'Dodaj koszt', href: '/admin/collections/expenses/create', icon: <Receipt size={18} />, roles: ['finance', 'marketing'] as Role[] },
    { label: 'Napisz artykuł', href: '/admin/collections/posts/create', icon: <PenLine size={18} />, roles: ['editor', 'marketing'] as Role[] },
  ].filter((a) => hasRole(user, ...a.roles))
  const showFx = hasRole(user, 'finance')
  const myRoles = ((user as { roles?: Role[] } | null)?.roles ?? []) as Role[]
  const seesAllRoles = myRoles.includes('admin') || myRoles.includes('superadmin')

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
          <p className="mi-dash__lead">Najpierw sprawy, które czekają; niżej liczby i wszystkie sekcje panelu.</p>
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
        </div>
      </header>
      {isSuperAdmin(user) && <UpdatesPanel />}
      {!(user as { twoFactorEnabled?: boolean | null } | null)?.twoFactorEnabled && (
        <Link className="mi-2fa-banner" href="/admin/dwuetapowa">
          <ShieldAlert size={20} aria-hidden />
          <span>
            <strong>Zabezpiecz konto kodem z telefonu.</strong> Włącz weryfikację dwuetapową: bez niej do panelu wystarczy samo hasło.
          </span>
        </Link>
      )}

      {myTodos.length > 0 && (
        <section className="mi-todo" aria-labelledby="mi-todo-h">
          <h2 id="mi-todo-h" className="mi-dash__section">
            <Clock size={18} aria-hidden /> Do zrobienia teraz
          </h2>
          {todos.length ? (
            <ul className="mi-todo__list">
              {todos.map((t) => (
                <li key={t.href} className="mi-todo__row">
                  <span className={`mi-todo__count${t.urgent ? ' mi-todo__count--urgent' : ''}`}>{num(t.count)}</span>
                  <span className="mi-todo__text">
                    <strong>{t.title}</strong>
                    <span>{t.hint}</span>
                  </span>
                  <Link href={t.href} className="mi-btn mi-todo__btn">
                    {t.action}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mi-todo__done">
              <CheckCircle2 size={20} aria-hidden /> Wszystko załatwione: nic nie czeka na Twoją decyzję.
            </p>
          )}
        </section>
      )}

      {tiles.length > 0 && (
        <section aria-labelledby="mi-nums-h">
          <h2 id="mi-nums-h" className="mi-dash__section">
            Najważniejsze liczby
          </h2>
          <div className="mi-dash__tiles">
            {tiles.map((t) => (
              <Link key={t.label} href={t.href} className={`mi-tile${t.tone ? ` mi-tile--${t.tone}` : ''}`}>
                <span className="mi-tile__icon" aria-hidden>
                  {t.icon}
                </span>
                <span className="mi-tile__label">{t.label}</span>
                <span className="mi-tile__value">{t.value}</span>
                {t.hint && <span className="mi-tile__hint">{t.hint}</span>}
              </Link>
            ))}
          </div>
          {showFx && (
            <p className="mi-dash__note">
              <FileText size={14} aria-hidden /> Kwoty w złotych po średnim kursie NBP{fx.date ? ` z ${fx.date}` : ''}.
            </p>
          )}
        </section>
      )}

      {/* Bezpieczeństwo kont: logowania z 24 h i link do pełnych statystyk (tylko administratorzy) */}
      <LoginActivityWidget payload={payload} user={user} limit={5} />

      {sections.length > 0 && (
        <section aria-labelledby="mi-sections-h">
          <h2 id="mi-sections-h" className="mi-dash__section">
            Wszystkie sekcje
          </h2>
          <div className="mi-sections">
            {sections.map((s) => (
              <nav key={s.group} className="mi-sections__box" aria-label={s.group}>
                <h3>{s.group}</h3>
                <ul>
                  {s.items.map((i) => (
                    <li key={i.href}>
                      <Link href={i.href}>
                        <span className="mi-sections__icon" aria-hidden>
                          {i.icon}
                        </span>
                        <span className="mi-sections__label">{i.label}</span>
                        {i.count != null && <span className="mi-sections__count">{num(i.count)}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </section>
      )}

      {/* Administratorzy widzą pełny opis ról w sekcji Setup */}
      {!seesAllRoles && <RoleScopes roles={myRoles} all={false} />}
      {user && <AdminSection user={user} />}
    </div>
  )
}
