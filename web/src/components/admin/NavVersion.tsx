import { GitCommitHorizontal, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import type { TypedUser } from 'payload'
import React from 'react'

import { hasRole, isSuperAdmin, isStaffUser } from '../../access/roles'
import { currentBuildInfo, versionLabel } from '../../lib/buildInfo'
import NavUpdateButton from './NavUpdateButton'

const when = (iso: string) =>
  iso
    ? new Intl.DateTimeFormat('pl-PL', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Warsaw',
      }).format(new Date(iso))
    : ''

/** Przypięta stopka menu panelu: aktualna wersja, czas wdrożenia i (superadmin) przycisk aktualizacji. */
export default async function NavVersion({ user }: { user?: TypedUser | null }) {
  if (!isStaffUser(user)) return null
  const b = await currentBuildInfo()
  const label = versionLabel(b)
  return (
    <div className="mi-navfoot" aria-label="Wersja strony">
      <p className="mi-navfoot__ver" title={b.title || undefined}>
        <GitCommitHorizontal size={16} aria-hidden /> Wersja <strong>{label}</strong>
      </p>
      {b.time && <p className="mi-navfoot__time">Wdrożona {when(b.time)}</p>}
      {isSuperAdmin(user) && <NavUpdateButton />}
      {hasRole(user, 'admin') && (
        <Link href="/admin/administracja" className="mi-navfoot__link">
          <ShieldCheck size={16} aria-hidden /> Administracja
        </Link>
      )}
    </div>
  )
}
