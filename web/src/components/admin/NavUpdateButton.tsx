'use client'

import { RefreshCw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import React, { useCallback, useEffect, useState } from 'react'

type State = { kind: 'loading' } | { kind: 'pending'; count: number } | { kind: 'current' } | { kind: 'unknown' }

const waiting = (n: number) =>
  n === 1
    ? 'Czeka 1 aktualizacja'
    : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)
      ? `Czekają ${n} aktualizacje`
      : `Czeka ${n} aktualizacji`

/**
 * Blok aktualizacji w stopce menu: przycisk „Aktualizuj” z numerem wersji i linia statusu.
 * Gdy coś czeka, przycisk prowadzi na pulpit („Wdróż wszystkie”); gdy nie, sprawdza ponownie w GitHubie.
 */
export default function NavUpdateButton({ version, deployed, title }: { version: string; deployed: string; title: string }) {
  const router = useRouter()
  const [state, setState] = useState<State>({ kind: 'loading' })

  const check = useCallback((fresh: boolean) => {
    return fetch(`/api/updates${fresh ? '?fresh=1' : ''}`, { credentials: 'include' })
      .then(async (res) => {
        const json = (await res.json()) as { pending?: unknown[]; error?: string }
        if (!res.ok || json.error || !Array.isArray(json.pending)) setState({ kind: 'unknown' })
        else setState(json.pending.length ? { kind: 'pending', count: json.pending.length } : { kind: 'current' })
      })
      .catch(() => setState({ kind: 'unknown' }))
  }, [])

  useEffect(() => {
    void check(false)
  }, [check])

  const count = state.kind === 'pending' ? state.count : 0
  const onClick = () => {
    if (count) {
      router.push('/admin#aktualizacje-pulpit')
      return
    }
    setState({ kind: 'loading' })
    void check(true)
  }

  const status =
    state.kind === 'loading'
      ? { dot: 'is-busy', text: 'Sprawdzam aktualizacje…' }
      : count
        ? { dot: 'is-warn', text: waiting(count) }
        : state.kind === 'current'
          ? { dot: 'is-ok', text: deployed ? `Strona aktualna · ${deployed}` : 'Strona aktualna' }
          : { dot: 'is-off', text: 'Nie udało się sprawdzić' }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        className={`mi-navfoot__btn${count ? ' has-updates' : ''}`}
        title={count ? 'Przejdź do pulpitu i wdróż wszystkie zmiany' : 'Sprawdź, czy są nowe zmiany'}
        aria-busy={state.kind === 'loading'}
      >
        <RefreshCw size={16} aria-hidden className={state.kind === 'loading' ? 'is-spinning' : undefined} />
        <span className="mi-navfoot__btnlabel">Aktualizuj</span>
        {count > 0 && <span className="mi-navfoot__count">{count}</span>}
        <span className="mi-navfoot__version" title={title || undefined}>
          {version}
        </span>
      </button>
      <p className="mi-navfoot__status" role="status">
        <span className={`mi-navfoot__dot ${status.dot}`} aria-hidden />
        <span>{status.text}</span>
      </p>
    </>
  )
}
