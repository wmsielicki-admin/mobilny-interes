'use client'

import { CheckCircle2, Hammer, Rocket, X } from 'lucide-react'
import React from 'react'

import { clearDeployRun, DEPLOY_TIMEOUT_MS, elapsed, useDeployRun } from './deployProgress'

/** Postęp wdrożenia na żywo: scalono → Hostinger buduje (licznik czasu) → nowa wersja online. */
export default function DeployProgress() {
  const { run, now } = useDeployRun()
  if (!run) return null
  const building = !run.online && !run.failed
  const took = elapsed((run.online ?? now) - run.startedAt)
  const steps = [
    { key: 'merged', label: 'Scalono w GitHubie', state: 'done' },
    {
      key: 'build',
      label: run.online ? `Hostinger zbudował nową wersję (${took})` : run.failed ? 'Budowanie trwa dłużej niż zwykle' : `Hostinger buduje nową wersję… ${took}`,
      state: run.online ? 'done' : run.failed ? 'warn' : 'live',
    },
    { key: 'online', label: run.online ? 'Nowa wersja jest online' : 'Nowa wersja online', state: run.online ? 'done' : 'todo' },
  ]
  return (
    <section className={`mi-deployrun${run.online ? ' is-done' : ''}`} aria-live="polite" aria-label="Postęp wdrożenia">
      <div className="mi-deployrun__head">
        <strong>
          {run.online ? <CheckCircle2 size={18} aria-hidden /> : building ? <Hammer size={18} aria-hidden /> : <Rocket size={18} aria-hidden />}
          {run.online ? 'Wdrożone' : 'Wdrażanie w toku'}
        </strong>
        {!building && (
          <button type="button" className="mi-deployrun__close" onClick={clearDeployRun} aria-label="Ukryj postęp wdrożenia">
            <X size={16} aria-hidden />
          </button>
        )}
      </div>
      {run.titles.length > 0 && <p className="mi-deployrun__titles">{run.titles.join(' · ')}</p>}
      <ol className="mi-deployrun__steps">
        {steps.map((s) => (
          <li key={s.key} className={`is-${s.state}`}>
            <span className="mi-deployrun__dot" aria-hidden />
            {s.label}
          </li>
        ))}
      </ol>
      {run.online && <p className="mi-deployrun__hint">Odśwież stronę (F5), żeby zobaczyć zmiany.</p>}
      {run.failed && (
        <p className="mi-deployrun__hint">
          Minęło ponad {Math.round(DEPLOY_TIMEOUT_MS / 60_000)} minut. Budowanie mogło się nie udać: Claude sprawdzi logi w Hostingerze.
        </p>
      )}
    </section>
  )
}
