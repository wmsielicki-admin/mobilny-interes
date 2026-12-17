'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { removeMemberAction } from '../../actions'

export function Members({ firmId, members, canEdit, selfId }: { firmId: number; members: { id: number; email: string; name: string }[]; canEdit: boolean; selfId: number }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  if (!members.length) return <p className="p-muted">Nikt jeszcze nie ma dostępu.</p>
  return (
    <ul className="p-rows" style={{ marginTop: 0 }}>
      {members.map((m) => (
        <li key={m.id}>
          <span>{m.name ? `${m.name} · ` : ''}{m.email}</span>
          {canEdit && m.id !== selfId && (
            <button className="p-btn small danger" disabled={pending} onClick={() => {
              if (!window.confirm(`Odebrać dostęp osobie ${m.email}?`)) return
              start(async () => {
                await removeMemberAction(firmId, m.id)
                router.refresh()
              })
            }}>Odbierz dostęp</button>
          )}
        </li>
      ))}
    </ul>
  )
}
