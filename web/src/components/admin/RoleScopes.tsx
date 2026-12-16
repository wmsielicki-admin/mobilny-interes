import { ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import React from 'react'

import { ROLE_SCOPES, type Role } from '../../access/roles'

/** Opis zakresu ról: wszystkie (strona Administracja) albo tylko role zalogowanej osoby (pulpit). */
export default function RoleScopes({ roles, all }: { roles: Role[]; all: boolean }) {
  const scopes = ROLE_SCOPES.filter((r) => all || roles.includes(r.role))
  if (!scopes.length) return null
  return (
    <section className="mi-panel mi-roles" aria-label="Role i uprawnienia">
      <div className="mi-panel__head">
        <h2>
          <ShieldCheck size={18} aria-hidden /> {all ? 'Role i uprawnienia' : 'Twoja rola'}
        </h2>
        {all && <Link href="/admin/collections/users">Zespół</Link>}
      </div>
      <ul className="mi-list">
        {scopes.map((r) => (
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
  )
}
