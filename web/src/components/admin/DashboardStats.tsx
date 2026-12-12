import type { Payload } from 'payload'
import React from 'react'

type Props = { payload: Payload }

const box: React.CSSProperties = {
  border: '1px solid var(--theme-elevation-150)',
  borderRadius: 8,
  padding: '16px 18px',
  background: 'var(--theme-elevation-50)',
  textDecoration: 'none',
  color: 'inherit',
}

const sum = (docs: { [k: string]: unknown }[], key: string) =>
  docs.reduce((acc, d) => acc + (typeof d[key] === 'number' ? (d[key] as number) : 0), 0)

const daysAgoISO = (days: number) => new Date(Date.now() - days * 24 * 3600 * 1000).toISOString()

const fmt = (n: number) => new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0 }).format(n)

/** Pulpit z najważniejszymi liczbami, widoczny nad listą kolekcji w /admin. */
export default async function DashboardStats({ payload }: Props) {
  const since = daysAgoISO(30)
  const opts = { overrideAccess: true } as const

  const [pending, published, newInquiries, inquiries30, users30, invoices30, expenses30, activeCampaigns] =
    await Promise.all([
      payload.count({ collection: 'listings', where: { status: { equals: 'pending' } }, ...opts }),
      payload.count({ collection: 'listings', where: { status: { equals: 'published' } }, ...opts }),
      payload.count({ collection: 'inquiries', where: { status: { equals: 'new' } }, ...opts }),
      payload.count({ collection: 'inquiries', where: { createdAt: { greater_than: since } }, ...opts }),
      payload.count({ collection: 'users', where: { createdAt: { greater_than: since } }, ...opts }),
      payload.find({ collection: 'invoices', where: { and: [{ issueDate: { greater_than: since } }, { status: { not_equals: 'cancelled' } }] }, limit: 1000, depth: 0, ...opts }),
      payload.find({ collection: 'expenses', where: { date: { greater_than: since } }, limit: 1000, depth: 0, ...opts }),
      payload.count({ collection: 'campaigns', where: { status: { equals: 'active' } }, ...opts }),
    ])

  const revenue = sum(invoices30.docs as never, 'totalNet')
  const costs = sum(expenses30.docs as never, 'amountNet')

  const tiles: { label: string; value: string; href: string; hint?: string }[] = [
    { label: 'Ogłoszenia do moderacji', value: fmt(pending.totalDocs), href: '/admin/collections/listings?where[status][equals]=pending' },
    { label: 'Opublikowane ogłoszenia', value: fmt(published.totalDocs), href: '/admin/collections/listings?where[status][equals]=published' },
    { label: 'Nowe zapytania', value: fmt(newInquiries.totalDocs), href: '/admin/collections/inquiries?where[status][equals]=new', hint: `${fmt(inquiries30.totalDocs)} w 30 dni` },
    { label: 'Nowi użytkownicy (30 dni)', value: fmt(users30.totalDocs), href: '/admin/collections/users' },
    { label: 'Przychód netto (30 dni)', value: fmt(revenue), href: '/admin/collections/invoices', hint: 'suma faktur, różne waluty' },
    { label: 'Koszty netto (30 dni)', value: fmt(costs), href: '/admin/collections/expenses' },
    { label: 'Aktywne kampanie', value: fmt(activeCampaigns.totalDocs), href: '/admin/collections/campaigns' },
  ]

  return (
    <div style={{ marginBottom: 32 }}>
      <h2 style={{ marginBottom: 12 }}>Pulpit</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
        {tiles.map((t) => (
          <a key={t.label} href={t.href} style={box}>
            <div style={{ fontSize: 13, opacity: 0.7 }}>{t.label}</div>
            <div style={{ fontSize: 28, fontWeight: 600, marginTop: 4 }}>{t.value}</div>
            {t.hint && <div style={{ fontSize: 12, opacity: 0.6 }}>{t.hint}</div>}
          </a>
        ))}
      </div>
    </div>
  )
}
