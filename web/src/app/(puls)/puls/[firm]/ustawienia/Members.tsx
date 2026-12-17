'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { removeMemberAction, setManagerAction, type ActionResult } from '../../actions'

type Member = { id: number; email: string; name: string; manager: boolean }

/** Osoby z dostępem. Właściciel (i administrator) nadaje rolę właściciela i odbiera dostęp. */
export function Members({ firmId, members, canEdit, admin, selfId }: { firmId: number; members: Member[]; canEdit: boolean; admin: boolean; selfId: number }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState('')
  if (!members.length) return <p className="p-muted">Nikt jeszcze nie ma dostępu.</p>
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const res = await fn()
      setError(res.error ?? '')
      router.refresh()
    })
  return (
    <>
      {error && <p className="p-msg err" role="alert">{error}</p>}
      <ul className="p-rows p-members" style={{ marginTop: 0 }}>
        {members.map((m) => {
          const self = m.id === selfId
          return (
            <li key={m.id}>
              <span>
                {m.name ? `${m.name} · ` : ''}{m.email}
                {m.manager && <span className="p-badge">Właściciel</span>}
                {self && <span className="p-muted"> (Ty)</span>}
              </span>
              {canEdit && (
                <span className="p-inline" style={{ gap: 8 }}>
                  {(!self || admin) && (
                    <button className="p-btn small" disabled={pending} onClick={() => run(() => setManagerAction(firmId, m.id, !m.manager))}>
                      {m.manager ? 'Odbierz rolę właściciela' : 'Ustaw jako właściciela'}
                    </button>
                  )}
                  {!self && (admin || !m.manager) && (
                    <button className="p-btn small danger" disabled={pending} onClick={() => {
                      if (!window.confirm(`Odebrać dostęp osobie ${m.email}?`)) return
                      run(() => removeMemberAction(firmId, m.id))
                    }}>Odbierz dostęp</button>
                  )}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
