'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { RotateCcw, Search } from 'lucide-react'

import { PULS_TEXTS } from '@/lib/puls/textCatalog'
import { savePulsTextsAction, type ActionResult } from '../actions'
import { Msg } from '../_components/Forms'

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l')

export function TextsEditor({ initial }: { initial: Record<string, string> }) {
  const router = useRouter()
  const [values, setValues] = useState<Record<string, string>>(initial)
  const [saved, setSaved] = useState<Record<string, string>>(initial)
  const [q, setQ] = useState('')
  const [onlyChanged, setOnlyChanged] = useState(false)
  const [state, setState] = useState<ActionResult>({})
  const [pending, start] = useTransition()

  const changed = (t: string) => Boolean(values[t]?.trim()) && values[t].trim() !== t
  const dirty = JSON.stringify(clean(values)) !== JSON.stringify(clean(saved))
  const nq = norm(q.trim())
  const groups = useMemo(() => {
    const g = new Map<string, string[]>()
    for (const [t, screen] of PULS_TEXTS) {
      if (nq && !norm(t).includes(nq) && !norm(values[t] ?? '').includes(nq)) continue
      if (onlyChanged && !(values[t]?.trim() && values[t].trim() !== t)) continue
      g.set(screen, [...(g.get(screen) ?? []), t])
    }
    return [...g.entries()]
  }, [nq, onlyChanged, values])
  const total = Object.keys(clean(values)).length

  const save = () =>
    start(async () => {
      const res = await savePulsTextsAction(clean(values))
      setState(res)
      if (res.ok) {
        setSaved(clean(values))
        router.refresh()
      }
    })

  return (
    <div className="p-stack" data-puls-raw>
      <section className="p-card p-texts-bar">
        <label className="p-field">Szukaj tekstu
          <span className="p-inline" style={{ flexWrap: 'nowrap' }}>
            <Search size={16} aria-hidden />
            <input className="p-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="np. Rentowność" />
          </span>
        </label>
        <label className="p-inline p-check-line">
          <input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} /> Tylko zmienione ({total})
        </label>
        <div className="p-inline">
          <button type="button" className="p-btn primary" disabled={pending || !dirty} onClick={save}>{pending ? 'Zapisywanie…' : 'Zapisz teksty'}</button>
          {total > 0 && <button type="button" className="p-btn" disabled={pending} onClick={() => setValues({})}><RotateCcw aria-hidden /> Przywróć wszystkie</button>}
          {dirty && <span className="p-muted">Niezapisane zmiany</span>}
        </div>
        <Msg state={state} />
      </section>

      <p className="p-muted" style={{ margin: 0 }}>Napisy z liczbami (np. „Zapisz 5 wierszy”) są złożone z kilku części: każdą część zmieniasz osobno. Nazwy działów, składników i osób zmieniasz w Ustawieniach firmy.</p>

      {groups.length === 0 && <p className="p-muted">Nic nie pasuje{q ? ` do „${q}”` : ''}.</p>}
      {groups.map(([screen, texts]) => (
        <details key={screen} className="p-card p-texts-group" open={Boolean(nq) || onlyChanged || groups.length === 1}>
          <summary><h2>{screen}</h2><span className="p-muted">{texts.length} {plural(texts.length)}{texts.some(changed) ? ` · zmienione: ${texts.filter(changed).length}` : ''}</span></summary>
          <div className="p-texts-list">
            {texts.map((t) => {
              const v = values[t] ?? t
              const long = t.length > 70 || v.length > 70
              const set = (nv: string) => setValues((s) => ({ ...s, [t]: nv }))
              return (
                <div key={t} className={`p-texts-row${changed(t) ? ' is-changed' : ''}`}>
                  <div className="p-texts-orig">{t}</div>
                  {long ? (
                    <textarea className="p-input" rows={2} value={v} onChange={(e) => set(e.target.value)} aria-label={`Tekst: ${t.slice(0, 60)}`} />
                  ) : (
                    <input className="p-input" value={v} onChange={(e) => set(e.target.value)} aria-label={`Tekst: ${t}`} />
                  )}
                  <div className="p-texts-reset">
                    {changed(t) && (
                      <button type="button" className="p-btn small" onClick={() => setValues((s) => { const n = { ...s }; delete n[t]; return n })}>
                        <RotateCcw aria-hidden /> Przywróć
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </details>
      ))}
    </div>
  )
}

/** Tylko faktycznie zmienione teksty. */
function clean(values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(values)) if (v?.trim() && v.trim() !== k) out[k] = v.trim()
  return out
}

const plural = (n: number) => (n === 1 ? 'tekst' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'teksty' : 'tekstów')
