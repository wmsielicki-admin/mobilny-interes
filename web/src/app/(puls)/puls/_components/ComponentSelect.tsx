'use client'

import { SHARED, type Settings } from '@/lib/puls/types'

/** Lista składników pogrupowana po działach (do przypisywania wierszy raportu). */
export function ComponentSelect({ settings, value, onChange, kind, label, id, dept }: { settings: Settings; value: string; onChange: (v: string) => void; kind?: 'revenue' | 'cost'; label: string; id?: string; dept?: string }) {
  const groups = [...settings.departments.map((d) => ({ key: d.key, name: d.name })), { key: SHARED, name: 'Wspólne' }].filter((g) => !dept || g.key === dept)
  return (
    <select id={id} className="p-select" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      <option value="">Wybierz składnik…</option>
      {groups.map((g) => {
        const comps = settings.components.filter((c) => c.department === g.key && (!kind || c.kind === kind))
        if (!comps.length) return null
        return (
          <optgroup key={g.key} label={g.name}>
            {comps.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.kind === 'revenue' ? 'przychód' : 'koszt'})
              </option>
            ))}
          </optgroup>
        )
      })}
    </select>
  )
}
