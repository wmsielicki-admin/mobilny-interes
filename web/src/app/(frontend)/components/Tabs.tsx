'use client'

import { useRef, useState, useSyncExternalStore } from 'react'

export type Tab = { id: string; label: string; content: React.ReactNode }

/**
 * Zakładki zgodne z wzorcem WAI-ARIA (strzałki, Home/End). Wszystkie panele są w HTML
 * (wyszukiwarki i czytniki widzą treść), nieaktywne są ukryte. Adres #id otwiera zakładkę.
 */
export function Tabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash.slice(1), () => '')
  const [picked, setPicked] = useState<string | null>(null)
  const active = picked ?? (tabs.some((t) => t.id === hash) ? hash : tabs[0]?.id)
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})

  const select = (id: string, focus = false) => {
    setPicked(id)
    window.history.replaceState(null, '', `#${id}`)
    if (focus) refs.current[id]?.focus()
  }

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const last = tabs.length - 1
    const to = e.key === 'ArrowRight' ? (i === last ? 0 : i + 1) : e.key === 'ArrowLeft' ? (i === 0 ? last : i - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : null
    if (to === null) return
    e.preventDefault()
    select(tabs[to].id, true)
  }

  return (
    <div className="tabs">
      <div role="tablist" aria-label={label} className="tablist">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => { refs.current[t.id] = el }}
            role="tab"
            type="button"
            id={`tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => select(t.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={active !== t.id} tabIndex={0} className="tabpanel">
          {t.content}
        </div>
      ))}
    </div>
  )
}

function subscribeHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}
