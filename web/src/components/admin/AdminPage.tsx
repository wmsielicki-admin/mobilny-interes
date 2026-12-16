import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter, SetStepNav } from '@payloadcms/ui'
import { BadgePercent, Building2, Eye, Settings, Users } from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'
import React from 'react'

import { hasRole, isSuperAdmin, twoFactorPending, type Role } from '../../access/roles'
import { currentBuildInfo, versionLabel } from '../../lib/buildInfo'
import { canImpersonate } from '../../lib/impersonate'
import RoleScopes from './RoleScopes'
import UpdatesPanel from './UpdatesPanel'

const when = (iso: string) =>
  iso
    ? new Intl.DateTimeFormat('pl-PL', {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: 'Europe/Warsaw',
      }).format(new Date(iso))
    : 'nieznany'

/** /admin/administracja: sprawy administracyjne poza pulpitem (tylko administratorzy). */
export default async function AdminPage({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req, permissions, visibleEntities, locale } = initPageResult
  const user = req.user
  // Widoki własne panelu nie są chronione przez Payload, więc sprawdzamy dostęp tutaj
  if (!user) redirect('/admin/login?redirect=%2Fadmin%2Fadministracja')
  if (twoFactorPending(user)) redirect('/admin/unauthorized?redirect=%2Fadmin%2Fadministracja')
  if (!hasRole(user, 'admin')) redirect('/admin')
  const myRoles = ((user as { roles?: Role[] }).roles ?? []) as Role[]
  const b = await currentBuildInfo()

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
  ]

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
      <SetStepNav nav={[{ label: 'Administracja' }]} />
      <Gutter className="mi-adminpage-wrap">
        <div className="mi-dash mi-adminpage">
          <header className="mi-dash__hero">
            <div>
              <h1>Administracja</h1>
              <p className="mi-dash__lead">
                Wersja {versionLabel(b)}, wdrożona {when(b.time)}.
              </p>
            </div>
            {canImpersonate(user) && (
              <div className="mi-dash__actions">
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
              </div>
            )}
          </header>

          <section aria-label="Skróty" className="mi-dash__tiles mi-adminpage__links">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="mi-tile">
                <span className="mi-tile__icon">{l.icon}</span>
                <span className="mi-tile__label">{l.label}</span>
                <span className="mi-tile__hint">{l.hint}</span>
              </Link>
            ))}
          </section>

          {isSuperAdmin(user) && <UpdatesPanel />}
          <RoleScopes roles={myRoles} all />
        </div>
      </Gutter>
    </DefaultTemplate>
  )
}
