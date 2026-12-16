import Link from 'next/link'
import type { Payload, TypedUser } from 'payload'
import React from 'react'

import { hasRole } from '../../../access/roles'
import { loginSummary } from '../../../lib/stats'
import RecentLogins from './RecentLogins'
import './stats.scss'

/**
 * Widżet na pulpit: logowania z ostatnich 24 h, nieudane próby, nowe urządzenia
 * i kilka ostatnich wpisów. Tylko dla administratorów (dla innych nic nie rysuje).
 * Użycie (komponent serwerowy): <LoginActivityWidget payload={payload} user={user} />
 */
export default async function LoginActivityWidget({ payload, user, limit = 5 }: { payload: Payload; user: TypedUser | null | undefined; limit?: number }) {
  if (!hasRole(user, 'admin')) return null
  const { ok, failed, fresh } = await loginSummary(payload, 24)
  return (
    <section className="mi-stats-widget" aria-label="Logowania">
      <div className="mi-stats__section-head">
        <h2>Logowania (24 h)</h2>
        <span className="mi-stats-widget__links">
          <Link href="/admin/statystyki">Statystyki</Link>
          <Link href="/admin/collections/login-events">Cała historia</Link>
        </span>
      </div>
      <div className="mi-stats-widget__kpis">
        <div>
          <strong>{ok}</strong>
          <span>udanych</span>
        </div>
        <div className={failed > 0 ? 'is-bad' : undefined}>
          <strong>{failed}</strong>
          <span>nieudanych</span>
        </div>
        <div className={fresh > 0 ? 'is-warn' : undefined}>
          <strong>{fresh}</strong>
          <span>z nowego urządzenia</span>
        </div>
      </div>
      {limit > 0 && <RecentLogins payload={payload} limit={limit} />}
    </section>
  )
}
