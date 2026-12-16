'use client'

import { useAuth } from '@payloadcms/ui'
import { ExternalLink, LayoutDashboard, RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import React, { useEffect, useState } from 'react'

import UpdatesDialog, { openUpdates } from './UpdatesDialog'

/**
 * Przyciski w górnym pasku panelu, widoczne zawsze (także gdy menu boczne jest zwinięte):
 * powrót do pulpitu z każdej podstrony i przejście na stronę główną.
 */
/** Liczba czekających aktualizacji (tylko superadministrator); widoczna także przy zwiniętym menu. */
function useUpdatesCount(enabled: boolean) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let alive = true
    fetch('/api/updates', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { pending?: unknown[] } | null) => alive && setCount(Array.isArray(j?.pending) ? j.pending.length : 0))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [enabled])
  return count
}

export default function HeaderDashboard() {
  const pathname = usePathname()
  const onDashboard = pathname === '/admin' || pathname === '/admin/'
  const { user } = useAuth()
  const isSuper = ((user as { roles?: string[] } | null)?.roles ?? []).includes('superadmin')
  const updates = useUpdatesCount(isSuper)
  return (
    <div className="mi-headnav">
      {isSuper && <UpdatesDialog />}
      {updates > 0 && (
        <button type="button" onClick={openUpdates} className="mi-headnav__link mi-headnav__link--update" title="Czekające aktualizacje strony: wdróż">
          <RefreshCw size={16} aria-hidden /> <span>Aktualizuj</span> <em>{updates}</em>
        </button>
      )}
      {!onDashboard && (
        <Link href="/admin" className="mi-headnav__link mi-headnav__link--primary">
          <LayoutDashboard size={16} aria-hidden /> <span>Pulpit</span>
        </Link>
      )}
      {/* Strona ma własny layout, więc pełne przeładowanie jest zamierzone */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className="mi-headnav__link" title="Strona główna">
        <ExternalLink size={16} aria-hidden /> <span>Strona</span>
      </a>
    </div>
  )
}
