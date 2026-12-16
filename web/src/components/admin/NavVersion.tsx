import { KeyRound, Settings, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import type { Payload, TypedUser } from 'payload'
import React from 'react'

import { hasRole, isSuperAdmin, isStaffUser, ROLES, rolesOf, STAFF_ROLES } from '../../access/roles'
import { currentBuildInfo, versionLabel } from '../../lib/buildInfo'
import { sessionUser } from '../../lib/sessionUser'
import NavUpdateButton from './NavUpdateButton'

const when = (iso: string) =>
  iso
    ? new Intl.DateTimeFormat('pl-PL', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Warsaw',
      }).format(new Date(iso))
    : ''

const SHORT_ROLE: Record<string, string> = {
  superadmin: 'Superadmin',
  admin: 'Admin',
  moderator: 'Moderator',
  editor: 'Redaktor',
  finance: 'Finanse',
  marketing: 'Marketing',
}

/** Najważniejsza rola zespołu w krótkiej formie (kolejność jak w ROLES). */
const mainRole = (user: TypedUser) => {
  const mine = rolesOf(user)
  const top = ROLES.find((r) => STAFF_ROLES.includes(r.value) && mine.includes(r.value))
  return top ? SHORT_ROLE[top.value] || top.label.pl : ''
}

/**
 * Przypięta stopka menu panelu (wzór: kompaktowy blok aktualizacji):
 * przycisk „Aktualizuj” z wersją, linia statusu z kropką, konto · rola · Wyloguj.
 */
export default async function NavVersion(props: { user?: TypedUser | null; payload: Payload }) {
  // Pełny użytkownik z sesji: props.user nie ma danych 2FA, więc przy włączonym 2FA stopka by znikała
  const user = await sessionUser(props.payload, undefined, props.user)
  if (!user || !isStaffUser(user)) return null
  const b = await currentBuildInfo()
  const label = versionLabel(b)
  const deployed = when(b.time)
  const settings = hasRole(user, 'admin')
    ? { href: '/admin#setup', label: 'Setup', admin: true }
    : hasRole(user, 'editor')
      ? { href: '/admin/globals/site-settings', label: 'Ustawienia', admin: false }
      : hasRole(user, 'finance')
        ? { href: '/admin/globals/pricing', label: 'Cennik', admin: false }
        : null
  const email = typeof user.email === 'string' ? user.email : ''
  return (
    <div className="mi-navfoot" aria-label="Wersja strony i konto">
      {isSuperAdmin(user) ? (
        <NavUpdateButton version={label} deployed={deployed} title={b.title || ''} />
      ) : (
        <p className="mi-navfoot__status" title={b.title || undefined}>
          <span className="mi-navfoot__dot is-ok" aria-hidden />
          <span>
            Wersja <strong>{label}</strong>
            {deployed && ` · ${deployed}`}
          </span>
        </p>
      )}
      <p className="mi-navfoot__who">
        <span className="mi-navfoot__email" title={email}>
          {email}
        </span>
        <span aria-hidden>·</span>
        <span>{mainRole(user)}</span>
      </p>
      <div className="mi-navfoot__links">
        {settings && (
          <Link href={settings.href} className="mi-navfoot__link">
            {settings.admin ? <ShieldCheck size={14} aria-hidden /> : <Settings size={14} aria-hidden />} {settings.label}
          </Link>
        )}
        <Link href="/admin/dwuetapowa" className="mi-navfoot__link" title="Weryfikacja dwuetapowa (kod z telefonu)">
          <KeyRound size={14} aria-hidden /> 2FA
        </Link>
        <Link href="/admin/logout" className="mi-navfoot__out">
          Wyloguj
        </Link>
      </div>
    </div>
  )
}
