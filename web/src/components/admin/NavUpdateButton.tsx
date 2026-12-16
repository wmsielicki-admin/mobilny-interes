'use client'

import { CheckCircle2, RefreshCw } from 'lucide-react'
import Link from 'next/link'
import React, { useEffect, useState } from 'react'

type State = { kind: 'loading' } | { kind: 'pending'; count: number } | { kind: 'current' } | { kind: 'unknown' }

/** Przycisk „Aktualizuj” w stopce menu: liczba czekających zmian, prowadzi do sekcji na pulpicie. */
export default function NavUpdateButton() {
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    let alive = true
    fetch('/api/updates', { credentials: 'include' })
      .then(async (res) => {
        const json = (await res.json()) as { pending?: unknown[]; error?: string }
        if (!alive) return
        if (!res.ok || json.error || !Array.isArray(json.pending)) setState({ kind: 'unknown' })
        else setState(json.pending.length ? { kind: 'pending', count: json.pending.length } : { kind: 'current' })
      })
      .catch(() => alive && setState({ kind: 'unknown' }))
    return () => {
      alive = false
    }
  }, [])

  if (state.kind === 'current')
    return (
      <p className="mi-navfoot__ok">
        <CheckCircle2 size={16} aria-hidden /> Strona jest aktualna
      </p>
    )

  const count = state.kind === 'pending' ? state.count : 0
  return (
    <Link href="/admin/administracja#aktualizacje" className={`mi-navfoot__btn${count ? ' has-updates' : ''}`}>
      <RefreshCw size={16} aria-hidden />
      <span>{state.kind === 'loading' ? 'Sprawdzam aktualizacje…' : count ? 'Aktualizuj' : 'Aktualizacje'}</span>
      {count > 0 && (
        <span className="mi-navfoot__count" aria-label={`${count} czekające`}>
          {count}
        </span>
      )}
    </Link>
  )
}
