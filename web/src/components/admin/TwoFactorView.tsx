import type { AdminViewServerProps } from 'payload'
import { redirect } from 'next/navigation'
import React from 'react'

import { STAFF_ROLES, rolesOf, twoFactorPending, twoFactorSetupRequired } from '@/access/roles'
import TwoFactorSettings from './TwoFactorSettings'

/** /admin/dwuetapowa: włączanie i zarządzanie weryfikacją dwuetapową własnego konta. */
export default function TwoFactorView({ initPageResult, searchParams }: AdminViewServerProps) {
  const user = initPageResult.req.user
  // Widoki własne panelu nie są chronione przez Payload, więc sprawdzamy dostęp tutaj
  if (!user) redirect('/admin/login?redirect=%2Fadmin%2Fdwuetapowa')
  if (twoFactorPending(user)) redirect('/admin/unauthorized?redirect=%2Fadmin%2Fdwuetapowa')
  if (!rolesOf(user).some((r) => STAFF_ROLES.includes(r))) redirect('/admin/unauthorized')
  return <TwoFactorSettings lowCodes={searchParams?.['malo-kodow'] === '1'} required={twoFactorSetupRequired(user)} />
}
