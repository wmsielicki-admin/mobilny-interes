'use client'

import { CheckCircle2, Rocket, XCircle } from 'lucide-react'
import React, { useState } from 'react'

import { startDeployRun } from './deployProgress'

export type ReadyUpdate = { number: number; title: string; sha: string }
type Result = { number: number; ok: boolean; title?: string; sha?: string; error?: string }

/**
 * „Wdróż wszystkie”: jedno potwierdzenie hasłem, zmiany scalane po kolei (od najstarszej).
 * Używany na pulpicie i w sekcji Aktualizacje strony.
 */
export default function DeployAll({ updates, onDone }: { updates: ReadyUpdate[]; onDone?: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [results, setResults] = useState<Result[] | null>(null)
  if (!updates.length && !results) return null
  const label = updates.length > 1 ? `Wdróż wszystkie (${updates.length})` : 'Wdróż'

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const password = String(new FormData(e.currentTarget).get('password') ?? '')
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/updates/deploy-all', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ items: updates.map((u) => ({ number: u.number, sha: u.sha })), password }),
      })
      const json = await res.json()
      if (!res.ok) setError(json.error || 'Nie udało się wdrożyć.')
      else {
        const rs = json.results as Result[]
        setResults(rs)
        const ok = rs.filter((r) => r.ok && r.sha)
        if (ok.length) startDeployRun(String(ok[ok.length - 1].sha), ok.map((r) => r.title || `#${r.number}`))
        setOpen(false)
        onDone?.()
      }
    } catch {
      setError('Brak połączenia z serwerem. Spróbuj ponownie.')
    } finally {
      setBusy(false)
    }
  }

  const titleOf = (n: number) => updates.find((u) => u.number === n)?.title
  const okCount = results?.filter((r) => r.ok).length ?? 0

  return (
    <div className="mi-deployall">
      {results && (
        <div className="mi-deployall__results" role="status">
          <p className="mi-deployall__summary">
            {okCount === results.length
              ? `Wdrożono ${okCount === 1 ? '1 zmianę' : `wszystkie zmiany (${okCount})`}. Hostinger buduje nową wersję strony, zmiany będą widoczne za kilka minut.`
              : `Wdrożono ${okCount} z ${results.length}. Pozostałe opisano niżej.`}
          </p>
          <ul>
            {results.map((r) => (
              <li key={r.number} className={r.ok ? 'is-ok' : 'is-bad'}>
                {r.ok ? <CheckCircle2 size={16} aria-hidden /> : <XCircle size={16} aria-hidden />}
                <span>
                  <strong>{r.title || titleOf(r.number) || `Zmiana #${r.number}`}</strong>
                  {!r.ok && r.error ? `: ${r.error}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {updates.length > 0 && !open && (
        <button
          type="button"
          className="mi-btn"
          onClick={() => {
            setOpen(true)
            setError('')
            setResults(null)
          }}
        >
          <Rocket size={16} aria-hidden /> {label}
        </button>
      )}
      {open && (
        <form className="mi-updates__confirm" onSubmit={(e) => void submit(e)}>
          <p>
            {updates.length > 1 ? 'Te zmiany trafią' : 'Ta zmiana trafi'} na <strong>mobilny-interes.com</strong> i{' '}
            <strong>beta.mobilny-interes.com</strong> w ciągu kilku minut, po kolei:
          </p>
          <ol className="mi-deployall__list">
            {updates.map((u) => (
              <li key={u.number}>{u.title}</li>
            ))}
          </ol>
          <label>
            <span>Twoje hasło</span>
            <input name="password" type="password" required autoComplete="current-password" autoFocus />
          </label>
          <div className="mi-invite__actions">
            <button type="submit" className="mi-btn" disabled={busy}>
              {busy ? 'Wdrażam po kolei…' : 'Potwierdź wdrożenie'}
            </button>
            <button type="button" className="mi-btn mi-btn--outline" onClick={() => setOpen(false)} disabled={busy}>
              Anuluj
            </button>
          </div>
          {error && (
            <p className="mi-invite__error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  )
}
