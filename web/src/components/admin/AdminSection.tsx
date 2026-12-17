import { BadgePercent, Building2, Eye, Settings, ShieldCheck, Type, Users } from 'lucide-react'
import Link from 'next/link'
import type { TypedUser } from 'payload'
import React from 'react'

import { hasRole, type Role } from '../../access/roles'
import { canImpersonate } from '../../lib/impersonate'
import RoleScopes from './RoleScopes'

/** Sekcja „Setup” na dole pulpitu (tylko administratorzy): skróty, podgląd jako użytkownik, role. */
export default function AdminSection({ user }: { user: TypedUser }) {
  if (!hasRole(user, 'admin')) return null
  const myRoles = ((user as { roles?: Role[] }).roles ?? []) as Role[]
  const links = [
    {
      href: '/admin/collections/users',
      label: 'Zespół i konta',
      hint: 'Role, zaproszenia, blokady kont',
      icon: <Users size={20} aria-hidden />,
    },
    {
      href: '/admin/globals/site-settings',
      label: 'Ustawienia strony',
      hint: 'Teksty, kontakt, powiadomienia',
      icon: <Settings size={20} aria-hidden />,
    },
    {
      href: '/admin/globals/company-details',
      label: 'Dane firmy',
      hint: 'Dane do faktur, logo i stopka',
      icon: <Building2 size={20} aria-hidden />,
    },
    {
      href: '/puls/teksty',
      label: 'Teksty Pulsu Firmy',
      hint: 'Wszystkie napisy ekranów Pulsu',
      icon: <Type size={20} aria-hidden />,
    },
  ]

  return (
    <section id="setup" className="mi-adminsec" aria-labelledby="mi-adminsec-h">
      <div className="mi-adminsec__head">
        <h2 id="mi-adminsec-h" className="mi-dash__section">
          <ShieldCheck size={18} aria-hidden /> Setup
        </h2>
        {canImpersonate(user) && (
          <form method="post" action="/impersonate" className="mi-inline-form">
            <input type="hidden" name="user" value="demo" />
            <button
              type="submit"
              className="mi-btn mi-btn--outline"
              title="Otwiera stronę jako zwykły użytkownik (konto demonstracyjne), bez hasła. Powrót jednym kliknięciem."
            >
              <Eye size={16} aria-hidden /> Zobacz jako użytkownik
            </button>
          </form>
        )}
      </div>
      <div className="mi-dash__tiles mi-adminpage__links">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="mi-tile">
            <span className="mi-tile__icon">{l.icon}</span>
            <span className="mi-tile__label">{l.label}</span>
            <span className="mi-tile__hint">{l.hint}</span>
          </Link>
        ))}
      </div>
      <details className="mi-adminsec__roles">
        <summary>Role i uprawnienia zespołu</summary>
        <RoleScopes roles={myRoles} all />
      </details>
    </section>
  )
}
