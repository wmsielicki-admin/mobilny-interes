'use client'

import { useEffect, useState } from 'react'

/** Wdrożenie w toku, zapamiętane w przeglądarce (przetrwa restart serwera i odświeżenie strony). */
export type DeployRun = { target: string; startedAt: number; titles: string[]; online?: number; failed?: boolean }

const KEY = 'mi-deploy-run'
const EVENT = 'mi:deploy-run'
/** Po tym czasie przestajemy czekać i pokazujemy, gdzie sprawdzić logi. */
export const DEPLOY_TIMEOUT_MS = 20 * 60_000
const POLL_MS = 8_000

const read = (): DeployRun | null => {
  try {
    const raw = window.localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as DeployRun) : null
  } catch {
    return null
  }
}
const write = (run: DeployRun | null) => {
  try {
    if (run) window.localStorage.setItem(KEY, JSON.stringify(run))
    else window.localStorage.removeItem(KEY)
  } catch {
    /* brak localStorage: postęp widać tylko do odświeżenia */
  }
  window.dispatchEvent(new Event(EVENT))
}

/** Zapisuje start wdrożenia: `target` to commit scalenia, na który czekamy na serwerze. */
export const startDeployRun = (target: string, titles: string[]) =>
  write({ target, startedAt: Date.now(), titles })
export const clearDeployRun = () => write(null)

/** Czy działająca wersja to już ta scalona (albo zbudowana po starcie wdrożenia). */
export const isOnline = (run: DeployRun, v: { sha?: string; time?: string }) =>
  Boolean(
    (v.sha && run.target && (v.sha.startsWith(run.target) || run.target.startsWith(v.sha))) ||
      (v.time && Date.parse(v.time) > run.startedAt),
  )

/**
 * Stan wdrożenia na żywo: co kilka sekund pyta serwer o działającą wersję.
 * Gdy serwer się restartuje (nowa wersja), zapytania chwilowo nie przechodzą: to normalne.
 */
export function useDeployRun() {
  const [run, setRun] = useState<DeployRun | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const sync = () => setRun(read())
    sync()
    window.addEventListener(EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const active = Boolean(run && !run.online && !run.failed)
  useEffect(() => {
    if (!active) return
    const tick = setInterval(() => setNow(Date.now()), 1000)
    let alive = true
    const poll = async () => {
      const cur = read()
      if (!cur || cur.online || cur.failed) return
      if (Date.now() - cur.startedAt > DEPLOY_TIMEOUT_MS) return write({ ...cur, failed: true })
      try {
        const res = await fetch('/api/updates/version', { credentials: 'include', cache: 'no-store' })
        if (!alive || !res.ok) return
        const v = (await res.json()) as { sha?: string; time?: string }
        if (isOnline(cur, v)) write({ ...cur, online: Date.now() })
      } catch {
        /* serwer się restartuje */
      }
    }
    void poll()
    const t = setInterval(() => void poll(), POLL_MS)
    return () => {
      alive = false
      clearInterval(t)
      clearInterval(tick)
    }
  }, [active])

  return { run, now }
}

export const elapsed = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
