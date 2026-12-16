import Link from 'next/link'
import type { Payload } from 'payload'
import React from 'react'

import type { LoginEvent, User } from '../../../payload-types'

export const OUTCOME_LABEL: Record<string, string> = {
  success: 'Zalogowano',
  failed: 'Złe hasło',
  unknown_email: 'Nieznany e-mail',
  locked: 'Konto zablokowane',
  twofa_ok: 'Kod 2FA poprawny',
  twofa_failed: 'Zły kod 2FA',
}
const SOURCE_LABEL: Record<string, string> = { panel: 'Panel', site: 'Strona', register: 'Rejestracja', confirm: 'Potwierdzenie hasłem' }
const DEVICE_LABEL: Record<string, string> = { desktop: 'Komputer', mobile: 'Telefon', tablet: 'Tablet', bot: 'Program / bot', unknown: 'Nieznane' }

export const whenShort = (iso: string) =>
  new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' }).format(new Date(iso))

const isFailure = (o: string) => o !== 'success' && o !== 'twofa_ok'

/** Tabela ostatnich logowań (pulpit, statystyki). Tylko dla administratorów: sprawdza wywołujący. */
export default async function RecentLogins({ payload, limit = 10, onlyFailures = false }: { payload: Payload; limit?: number; onlyFailures?: boolean }) {
  const res = await payload.find({
    collection: 'login-events',
    sort: '-createdAt',
    limit,
    depth: 1,
    overrideAccess: true,
    where: onlyFailures ? { outcome: { in: ['failed', 'unknown_email', 'locked', 'twofa_failed'] } } : { outcome: { not_equals: 'twofa_ok' } },
    select: { createdAt: true, outcome: true, email: true, user: true, source: true, device: true, browser: true, os: true, ipMasked: true, country: true, newDevice: true },
  })
  if (!res.docs.length) return <p className="mi-stats-empty">Brak wpisów. Pierwsze pojawią się po najbliższym logowaniu.</p>
  return (
    <div className="mi-stats-table-wrap">
      <table className="mi-stats-table">
        <thead>
          <tr>
            <th>Kiedy</th>
            <th>Kto</th>
            <th>Wynik</th>
            <th>Gdzie</th>
            <th>Urządzenie</th>
            <th>Skąd (IP)</th>
          </tr>
        </thead>
        <tbody>
          {(res.docs as LoginEvent[]).map((e) => {
            const u = typeof e.user === 'object' && e.user ? (e.user as User) : null
            return (
              <tr key={e.id}>
                <td className="mi-stats-nowrap">
                  <Link href={`/admin/collections/login-events/${e.id}`}>{whenShort(e.createdAt)}</Link>
                </td>
                <td>
                  {u ? <Link href={`/admin/collections/users/${u.id}`}>{u.name || u.email}</Link> : <span>{e.email || 'bez adresu'}</span>}
                  {u?.name && <div className="mi-stats-sub">{u.email}</div>}
                </td>
                <td>
                  <span className={`mi-stats-pill ${isFailure(e.outcome) ? 'mi-stats-pill--bad' : 'mi-stats-pill--ok'}`}>{OUTCOME_LABEL[e.outcome] ?? e.outcome}</span>
                  {e.newDevice && <span className="mi-stats-pill mi-stats-pill--warn">Nowe urządzenie</span>}
                </td>
                <td>{SOURCE_LABEL[e.source ?? ''] ?? '–'}</td>
                <td>
                  {DEVICE_LABEL[e.device ?? 'unknown']}
                  {(e.browser || e.os) && <div className="mi-stats-sub">{[e.browser, e.os].filter(Boolean).join(' · ')}</div>}
                </td>
                <td className="mi-stats-nowrap">
                  {e.ipMasked || '–'}
                  {e.country && <div className="mi-stats-sub">{e.country}</div>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
