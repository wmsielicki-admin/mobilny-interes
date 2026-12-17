import { PULS_TEXTS } from './textCatalog'

/** Tekst oryginalny → nowy tekst; tylko teksty z katalogu ekranów Pulsu, bez pustych i niezmienionych. */
export function cleanOverrides(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const known = new Set(PULS_TEXTS.map(([t]) => t))
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!known.has(k) || typeof v !== 'string') continue
    const to = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400)
    if (to && to !== k) out[k] = to
  }
  return out
}

/** Nowa wartość tekstu z DOM (z zachowaniem spacji na brzegach) albo null, gdy tekst nie jest zmieniony. */
export function swapText(value: string, overrides: Record<string, string>): string | null {
  const key = value.replace(/\s+/g, ' ').trim()
  if (!key) return null
  const to = overrides[key]
  if (to == null) return null
  return (value.match(/^\s*/)?.[0] ?? '') + to + (value.match(/\s*$/)?.[0] ?? '')
}
