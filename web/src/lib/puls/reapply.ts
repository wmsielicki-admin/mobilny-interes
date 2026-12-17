import { matchRule } from './parse'
import type { Line, Settings } from './types'

/** Wczytane wiersze (nie wpisy ręczne) przypisane na nowo według reguł; bez pasującej reguły zostają. */
export function reapplyRulesCore(settings: Settings, lines: Line[]): { lines: Line[]; changed: number } {
  const ids = new Set(settings.components.map((c) => c.id))
  let changed = 0
  const out = lines.map((l) => {
    if (l.source === 'manual' || !l.text) return l
    const r = matchRule(l.text, settings.rules, l.source)
    if (!r || !ids.has(r.component) || r.component === l.component) return l
    changed++
    return { ...l, component: r.component }
  })
  return { lines: out, changed }
}
