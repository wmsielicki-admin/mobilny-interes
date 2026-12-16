'use client'

import { ArrowRight, Rocket } from 'lucide-react'
import Link from 'next/link'
import React, { useCallback, useEffect, useState } from 'react'

import DeployAll, { type ReadyUpdate } from './DeployAll'

type Overview = { canDeploy: boolean; pending: (ReadyUpdate & { state: string })[]; error?: string }

const load = async (fresh: boolean): Promise<Overview | null> => {
  try {
    const res = await fetch(`/api/updates${fresh ? '?fresh=1' : ''}`, { credentials: 'include' })
    return res.ok ? ((await res.json()) as Overview) : null
  } catch {
    return null
  }
}

/** „Czeka 1 aktualizacja”, „Czekają 3 aktualizacje”, „Czeka 5 aktualizacji” (odmiana polska). */
export const waitingLabel = (n: number) => {
  if (n === 1) return 'Czeka 1 aktualizacja strony'
  const few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)
  return few ? `Czekają ${n} aktualizacje strony` : `Czeka ${n} aktualizacji strony`
}

/** Pasek na pulpicie (superadmin): czekające aktualizacje i „Wdróż wszystkie”. Ukryty, gdy nic nie czeka. */
export default function UpdatesBanner() {
  const [data, setData] = useState<Overview | null>(null)
  const [deployed, setDeployed] = useState(false)

  useEffect(() => {
    let alive = true
    void load(false).then((o) => alive && setData(o))
    return () => {
      alive = false
    }
  }, [])
  const refresh = useCallback(() => {
    setDeployed(true)
    void load(true).then(setData)
  }, [])

  if (!data || data.error || (!data.pending.length && !deployed)) return null
  const ready = data.pending.filter((u) => u.state === 'ready')
  const waiting = data.pending.length - ready.length

  return (
    <section id="aktualizacje-pulpit" className="mi-updbanner" aria-label="Czekające aktualizacje">
      <div className="mi-updbanner__text">
        <Rocket size={20} aria-hidden />
        <div>
          <strong>
            {data.pending.length ? waitingLabel(data.pending.length) : 'Aktualizacje wysłane do wdrożenia'}
          </strong>
          {ready.length > 0 && <span>{ready.map((u) => u.title).join(' · ')}</span>}
          {waiting > 0 && <span className="mi-updbanner__muted">{waiting === 1 ? '1 zmiana wymaga' : `${waiting} zmiany wymagają`} odświeżenia przez Claude, szczegóły w Administracji.</span>}
        </div>
      </div>
      <div className="mi-updbanner__actions">
        {data.canDeploy && <DeployAll updates={ready} onDone={refresh} />}
        <Link href="/admin/administracja#aktualizacje" className="mi-btn mi-btn--outline">
          Szczegóły <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
    </section>
  )
}
