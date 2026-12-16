'use client'

import { RefreshCw } from 'lucide-react'
import React, { useCallback, useEffect, useState } from 'react'

import { elapsed, useDeployRun } from './deployProgress'
import { openUpdates } from './UpdatesDialog'

type State = { kind: 'loading' } | { kind: 'pending'; count: number } | { kind: 'current' } | { kind: 'unknown' }

const waiting = (n: number) =>
  n === 1
    ? 'Czeka 1 aktualizacja'
    : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)
      ? `Czekają ${n} aktualizacje`
      : `Czeka ${n} aktualizacji`

/**
 * Blok aktualizacji w stopce menu: przycisk „Aktualizuj” z numerem wersji i linia statusu.
 * Kliknięcie otwiera okno aktualizacji (na pulpicie: przewija do listy) i sprawdza ponownie w GitHubie.
 */
export default function NavUpdateButton({ version, deployed, title }: { version: string; deployed: string; title: string }) {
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
  // Zawsze otwiera listę aktualizacji (z „Wdróż”), a przy okazji sprawdza świeży stan w GitHubie
  const onClick = () => {
    openUpdates()
    void check(true)
  }

  const { run, now } = useDeployRun()
  const building = run && !run.online && !run.failed
  const status = building
    ? { dot: 'is-build', live: true, text: `Hostinger buduje nową wersję… ${elapsed(now - run.startedAt)}` }
    : run?.online && now - run.online < 10 * 60_000
      ? { dot: 'is-ok', live: true, text: 'Nowa wersja online, odśwież (F5)' }
      : state.kind === 'loading'
      ? { dot: 'is-busy', live: false, text: 'Sprawdzam aktualizacje…' }
      : count
        ? { dot: 'is-warn', live: false, text: waiting(count) }
        : state.kind === 'current'
          ? { dot: 'is-ok', live: false, text: 'Strona aktualna' }
          : { dot: 'is-off', live: false, text: 'Nie udało się sprawdzić aktualizacji' }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        className={`mi-navfoot__btn${count ? ' has-updates' : ''}`}
        title={count ? 'Pokaż czekające zmiany i wdróż' : 'Sprawdź, czy są nowe zmiany'}
        aria-busy={state.kind === 'loading'}
      >
        <RefreshCw size={16} aria-hidden className={state.kind === 'loading' ? 'is-spinning' : undefined} />
        <span className="mi-navfoot__btnlabel">Aktualizuj</span>
        {count > 0 && <span className="mi-navfoot__count">{count}</span>}
        <span className="mi-navfoot__version" title={title || undefined}>
          {version}
        </span>
      </button>
      <p className="mi-navfoot__status" role="status" title={status.text}>
        <span className={`mi-navfoot__dot ${status.dot}`} aria-hidden />
        <span>
          {status.text}
          {!status.live && deployed && ` · ${deployed}`}
        </span>
      </p>
    </>
  )
}
