import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter, SetStepNav } from '@payloadcms/ui'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'
import React from 'react'

import { hasRole, twoFactorPending } from '../../../access/roles'
import { LOGIN_LOG_RETENTION_DAYS } from '../../../lib/loginLog'
import { STATS_RANGES, loadStats, parseRange, type Series } from '../../../lib/stats'
import Bars from './Bars'
import RecentLogins from './RecentLogins'
import './stats.scss'

const fmt = (n: number) => new Intl.NumberFormat('pl-PL').format(n)

function Delta({ s, days }: { s: Series; days: number }) {
  const before = `Poprzednie ${days} dni: ${fmt(s.previous)}`
  if (s.previous === 0) return <span className="mi-stats-delta">{before}</span>
  const pct = Math.round(((s.total - s.previous) / s.previous) * 100)
  return (
    <span className={`mi-stats-delta ${pct > 0 ? 'is-up' : pct < 0 ? 'is-down' : ''}`}>
      {before} ({pct > 0 ? '+' : ''}
      {pct}%)
    </span>
  )
}

/** /admin/statystyki: aktywność na platformie dzień po dniu (tylko administratorzy). */
export default async function StatsView({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req, permissions, visibleEntities, locale } = initPageResult
  const user = req.user
  // Widoki własne nie są chronione przez Payload, więc sprawdzamy dostęp tutaj
  if (!user) redirect('/admin/login?redirect=%2Fadmin%2Fstatystyki')
  if (twoFactorPending(user)) redirect('/admin/unauthorized?redirect=%2Fadmin%2Fstatystyki')
  if (!hasRole(user, 'admin')) redirect('/admin')
  const days = parseRange(searchParams?.dni)
  const series = await loadStats(req.payload, days)

  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={locale}
      params={params}
      payload={req.payload}
      permissions={permissions}
      req={req}
      searchParams={searchParams}
      user={user}
      visibleEntities={visibleEntities}
    >
      <SetStepNav nav={[{ label: 'Statystyki' }]} />
      <Gutter>
        <div className="mi-stats">
          <header className="mi-stats__head">
            <div>
              <h1>Statystyki</h1>
              <p>Aktywność na platformie dzień po dniu (czas polski). Najedź na słupek, żeby zobaczyć dzień i liczbę.</p>
            </div>
            <nav className="mi-stats__ranges" aria-label="Zakres">
              {STATS_RANGES.map((r) => (
                <Link key={r} href={`/admin/statystyki?dni=${r}`} className={r === days ? 'is-active' : undefined} aria-current={r === days ? 'page' : undefined}>
                  {r} dni
                </Link>
              ))}
            </nav>
          </header>

          <section className="mi-stats__grid">
            {series.map((s) => (
              <article key={s.key} className="mi-stats-card">
                <div className="mi-stats-card__top">
                  <h2>{s.label}</h2>
                  <span className="mi-stats-card__value">{fmt(s.total)}</span>
                </div>
                <p className="mi-stats-card__hint">{s.hint}</p>
                <p className="mi-stats-card__hint">
                  <Delta s={s} days={days} />
                </p>
                <Bars points={s.days} label={s.label} />
              </article>
            ))}
          </section>

          <section className="mi-stats__section">
            <div className="mi-stats__section-head">
              <h2>Ostatnie logowania</h2>
              <Link href="/admin/collections/login-events">Pełna historia logowań</Link>
            </div>
            <RecentLogins payload={req.payload} limit={15} />
          </section>

          <section className="mi-stats__section">
            <div className="mi-stats__section-head">
              <h2>Ostatnie nieudane próby</h2>
              <Link href="/admin/collections/login-events?where[outcome][not_in][0]=success&where[outcome][not_in][1]=twofa_ok">Wszystkie nieudane</Link>
            </div>
            <RecentLogins payload={req.payload} limit={10} onlyFailures />
          </section>

          <p className="mi-stats__note">
            Logowania zapisujemy od wdrożenia tej funkcji. Adres IP jest skrócony, a wpisy są usuwane po {LOGIN_LOG_RETENTION_DAYS} dniach (RODO). Rejestracje, ogłoszenia, zapytania i wiadomości liczone są z
            całej historii.
          </p>
        </div>
      </Gutter>
    </DefaultTemplate>
  )
}
