'use client'

import { ArrowUpRight, CheckCircle2, ChevronDown, History, RefreshCw, Rocket } from 'lucide-react'
import React, { useCallback, useEffect, useState } from 'react'

import DeployProgress from './DeployProgress'
import { startDeployRun } from './deployProgress'

import DeployAll from './DeployAll'

type Pending = {
  number: number
  title: string
  summary: string
  details: string[]
  url: string
  sha: string
  createdAt: string
  state: 'ready' | 'checking' | 'conflict' | 'blocked' | 'draft'
}
type Overview = {
  canDeploy: boolean
  pending: Pending[]
  recent: { number: number; title: string; url: string; mergedAt: string }[]
  error?: string
}

const STATE: Record<Pending['state'], { label: string; tone: string; hint?: string }> = {
  ready: { label: 'Gotowa do wdrożenia', tone: 'ok' },
  checking: { label: 'GitHub sprawdza', tone: 'info', hint: 'Lista odświeży się sama za kilka sekund.' },
  conflict: { label: 'Wymaga odświeżenia', tone: 'bad', hint: 'Ta zmiana nie pasuje już do nowszej wersji strony. Claude musi ją odświeżyć, potem pojawi się „Wdróż”.' },
  blocked: { label: 'Wstrzymana', tone: 'warn', hint: 'GitHub nie pozwala teraz jej scalić.' },
  draft: { label: 'Wersja robocza', tone: 'info', hint: 'Jeszcze w przygotowaniu.' },
}

const date = (iso: string) =>
  new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' }).format(
    new Date(iso),
  )

const fetchOverview = async (fresh: boolean): Promise<Overview> => {
  try {
    const res = await fetch(`/api/updates${fresh ? '?fresh=1' : ''}`, { credentials: 'include' })
    const json = await res.json()
    return res.ok ? json : { canDeploy: false, pending: [], recent: [], error: json.error || 'Nie udało się pobrać aktualizacji.' }
  } catch {
    return { canDeploy: false, pending: [], recent: [], error: 'Brak połączenia z serwerem.' }
  }
}

/** Pulpit → „Aktualizacje strony”: czekające zmiany z opisem i przycisk „Wdróż” (tylko superadministrator). */
export default function UpdatesPanel() {
  const [data, setData] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(true)
  const [confirming, setConfirming] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  const load = useCallback(async (fresh = false) => {
    setLoading(true)
    setData(await fetchOverview(fresh))
    setLoading(false)
  }, [])

  // Gdy GitHub jeszcze sprawdza zmianę, odpytujemy ponownie (maks. 3 razy co 5 s)
  const [retries, setRetries] = useState(0)
  const checking = Boolean(data?.pending.some((u) => u.state === 'checking'))
  useEffect(() => {
    if (!checking || retries >= 3) return
    const t = setTimeout(() => {
      setRetries((r) => r + 1)
      void fetchOverview(true).then(setData)
    }, 5000)
    return () => clearTimeout(t)
  }, [checking, retries])

  useEffect(() => {
    let alive = true
    void fetchOverview(false).then((o) => {
      if (!alive) return
      setData(o)
      setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [])

  const deploy = async (e: React.FormEvent<HTMLFormElement>, u: Pending) => {
    e.preventDefault()
    const password = String(new FormData(e.currentTarget).get('password') ?? '')
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/updates/deploy', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ number: u.number, sha: u.sha, password }),
      })
      const json = await res.json()
      if (!res.ok) setError(json.error || 'Nie udało się wdrożyć.')
      else {
        setConfirming(null)
        if (json.sha) startDeployRun(String(json.sha), [u.title])
        setDone(`Wdrożono „${u.title}”. Hostinger buduje nową wersję strony, zmiany będą widoczne za kilka minut.`)
        await load(true)
      }
    } catch {
      setError('Brak połączenia z serwerem. Spróbuj ponownie.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="aktualizacje" className="mi-panel mi-updates" aria-label="Aktualizacje strony">
      <div className="mi-panel__head">
        <h2>
          <Rocket size={18} aria-hidden /> Aktualizacje strony
        </h2>
        <button type="button" className="mi-updates__refresh" onClick={() => void load(true)} disabled={loading}>
          <RefreshCw size={14} aria-hidden /> Odśwież
        </button>
      </div>

      <DeployProgress />

      {done && (
        <p className="mi-updates__done" role="status">
          <CheckCircle2 size={16} aria-hidden /> {done}
        </p>
      )}

      {data?.canDeploy && data.pending.filter((u) => u.state === 'ready').length > 1 && (
        <div className="mi-updates__all">
          <DeployAll updates={data.pending.filter((u) => u.state === 'ready')} onDone={() => void load(true)} />
        </div>
      )}

      {loading && !data ? (
        <p className="mi-empty">Sprawdzam, czy są nowe aktualizacje…</p>
      ) : data?.error ? (
        <p className="mi-invite__error" role="alert">
          {data.error}
        </p>
      ) : !data?.pending.length ? (
        <p className="mi-empty">Brak czekających aktualizacji. Strona ma najnowszą wersję.</p>
      ) : (
        <ul className="mi-updates__list">
          {data.pending.map((u) => {
            const s = STATE[u.state]
            return (
              <li key={u.number} className="mi-updates__item">
                <div className="mi-updates__top">
                  <span className="mi-list__title">{u.title}</span>
                  <span className={`mi-pill mi-pill--${s.tone}`}>{s.label}</span>
                </div>
                {u.summary && <p className="mi-updates__summary">{u.summary}</p>}
                {u.details.length > 0 && (
                  <details className="mi-updates__details">
                    <summary>
                      Szczegóły zmian <ChevronDown size={14} aria-hidden className="mi-updates__chev" />
                    </summary>
                    <ul>
                      {u.details.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </details>
                )}
                <p className="mi-list__meta">
                  Przygotowana {date(u.createdAt)} ·{' '}
                  <a href={u.url} target="_blank" rel="noreferrer">
                    Zobacz na GitHubie <ArrowUpRight size={12} aria-hidden />
                  </a>
                </p>
                {s.hint && <p className="mi-updates__hint">{s.hint}</p>}

                {u.state === 'ready' && data.canDeploy && confirming !== u.number && (
                  <button
                    type="button"
                    className="mi-btn"
                    onClick={() => {
                      setConfirming(u.number)
                      setError('')
                      setDone('')
                    }}
                  >
                    <Rocket size={16} aria-hidden /> Wdróż
                  </button>
                )}
                {u.state === 'ready' && data.canDeploy && confirming === u.number && (
                  <form className="mi-updates__confirm" onSubmit={(e) => void deploy(e, u)}>
                    <p>
                      Zmiana trafi na <strong>mobilny-interes.com</strong> i <strong>beta.mobilny-interes.com</strong> w ciągu kilku minut.
                      Potwierdź swoim hasłem do panelu.
                    </p>
                    <label>
                      <span>Twoje hasło</span>
                      <input name="password" type="password" required autoComplete="current-password" autoFocus />
                    </label>
                    <div className="mi-invite__actions">
                      <button type="submit" className="mi-btn" disabled={busy}>
                        {busy ? 'Wdrażam…' : 'Potwierdź wdrożenie'}
                      </button>
                      <button type="button" className="mi-btn mi-btn--outline" onClick={() => { setConfirming(null); setError('') }} disabled={busy}>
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
                {u.state === 'ready' && !data.canDeploy && (
                  <p className="mi-updates__hint">
                    Wdrożenie z panelu włączy się po dodaniu klucza GitHub w ustawieniach serwera. Do tego czasu scal zmianę na GitHubie.
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {data && data.recent.length > 0 && (
        <details className="mi-updates__recent">
          <summary>
            <History size={14} aria-hidden /> Ostatnio wdrożone <ChevronDown size={14} aria-hidden className="mi-updates__chev" />
          </summary>
          <ul>
            {data.recent.map((r) => (
              <li key={r.number}>
                <a href={r.url} target="_blank" rel="noreferrer">
                  {r.title}
                </a>
                <span className="mi-list__meta"> · {date(r.mergedAt)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
