import type { AdminViewServerProps } from 'payload'
import Link from 'next/link'
import { redirect as goTo } from 'next/navigation'
import React from 'react'

import { STAFF_ROLES, rolesOf, twoFactorPending, twoFactorSetupRequired } from '@/access/roles'
import { safeLocalPath } from '@/lib/safePath'
import TwoFactorVerify from './TwoFactorVerify'

/** Bezpieczny adres powrotu w obrębie panelu (albo pulpitu Puls Firmy, który też wymaga kodu od administratora). */
export const adminRedirect = (value: unknown) => {
  const path = safeLocalPath(value, '/admin')
  const allowed = (base: string) => path === base || path.startsWith(`${base}/`) || path.startsWith(`${base}?`)
  return allowed('/admin') || allowed('/puls') ? path : '/admin'
}

/**
 * Zastępuje ekran „brak dostępu” panelu. Konto zespołu z włączoną weryfikacją dwuetapową,
 * które zalogowało się samym hasłem, trafia tu po kod. Pozostałe widzą zwykły komunikat.
 */
export default function TwoFactorGate({ initPageResult, searchParams }: AdminViewServerProps) {
  const user = initPageResult.req.user
  const redirect = adminRedirect(searchParams?.redirect)
  // Konto z obowiązkową weryfikacją dwuetapową najpierw ją włącza
  if (user && twoFactorSetupRequired(user) && rolesOf(user).some((r) => STAFF_ROLES.includes(r))) goTo('/admin/dwuetapowa?wymagane=1')
  if (user && twoFactorPending(user) && rolesOf(user).some((r) => STAFF_ROLES.includes(r))) {
    return <TwoFactorVerify email={String(user.email ?? '')} redirect={redirect} />
  }
  return (
    <div className="mi-2fa mi-2fa--gate">
      <h1>Brak dostępu</h1>
      <p className="mi-2fa__lead">To konto nie ma dostępu do panelu administracyjnego.</p>
      <Link className="btn btn--style-primary btn--size-large" href="/admin/logout">Wyloguj się</Link>
    </div>
  )
}
