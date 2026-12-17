'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2 } from 'lucide-react'

import { fmtPLN } from '@/lib/puls/calc'
import { splitAmounts } from '@/lib/puls/parse'
import { SHARED, SOURCE_LABELS, qtyId, type ImportInfo, type Line, type Settings } from '@/lib/puls/types'
import { deleteImportAction, reassignLineAction, saveManualAction, type ActionResult } from '../../actions'
import { ComponentSelect } from '../../_components/ComponentSelect'
import { Msg } from '../../_components/Forms'

export function MonthEditor({ firmId, month, settings, lines, imports }: { firmId: number; month: string; settings: Settings; lines: Line[]; imports: ImportInfo[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [state, setState] = useState<ActionResult>({})
  const imported = useMemo(() => {
    const m = new Map<string, number>()
    for (const l of lines) if (l.source !== 'manual') m.set(l.component, (m.get(l.component) ?? 0) + l.amount)
    return m
  }, [lines])
  // Kilka kwot w jednym polu („12 000 + 13 500”, np. faktura za I i II połowę) zapisujemy osobno i sumujemy
  const [manual, setManual] = useState<Record<string, string>>(() => {
    const parts: Record<string, string[]> = {}
    for (const l of lines) if (l.source === 'manual') (parts[l.component] ??= []).push(l.component.startsWith('qty:') ? String(l.amount) : l.amount.toFixed(2).replace('.', ','))
    return Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.join(' + ')]))
  })
  const units = settings.departments.filter((d) => d.unit)
  const groups = [...settings.departments.map((d) => ({ key: d.key, name: d.name })), { key: SHARED, name: 'Wspólne (dzielone między działy)' }]

  const save = () =>
    start(async () => {
      const amounts: Record<string, (number | null)[]> = {}
      for (const [k, v] of Object.entries(manual)) amounts[k] = splitAmounts(v)
      setState(await saveManualAction(firmId, month, amounts))
      router.refresh()
    })

  return (
    <div className="p-stack">
      <section className="p-card">
        <div className="p-card-head">
          <div>
            <h2>Kwoty na składniki</h2>
            <p>„Z raportów” liczy się samo z wczytanych plików. W kolumnie „Wpis ręczny” dopisz to, czego nie ma w raportach (albo całą kwotę, jeśli nie wczytujesz plików). Dwie faktury w miesiącu (I i II połowa)? Wpisz obie ze znakiem plus, np. <strong>12 000 + 13 500</strong>.</p>
          </div>
          <button className="p-btn primary" onClick={save} disabled={pending}>{pending ? 'Zapisywanie…' : 'Zapisz kwoty'}</button>
        </div>
        <Msg state={state} />
        {units.length > 0 && (
          <div className="p-grid p-depts" style={{ margin: '10px 0 16px' }}>
            {units.map((d) => (
              <label key={d.key} className="p-field">{d.name}: {d.unit} w miesiącu
                <small>Do przychodu i kosztu na sztukę. Też można wpisać dwie liczby z plusem.</small>
                <input className="p-input num" inputMode="decimal" placeholder="np. 552 594" value={manual[qtyId(d.key)] ?? ''} aria-label={`${d.name}: ${d.unit}`} onChange={(e) => setManual((s) => ({ ...s, [qtyId(d.key)]: e.target.value }))} />
              </label>
            ))}
          </div>
        )}
        <div className="p-table-wrap">
          <table className="p-table">
            <thead>
              <tr><th>Składnik</th><th>Rodzaj</th><th className="num">Z raportów</th><th className="num" style={{ width: 170 }}>Wpis ręczny</th><th className="num">Razem</th></tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const comps = settings.components.filter((c) => c.department === g.key)
                if (!comps.length) return null
                return [
                  <tr key={g.key} className="group"><td colSpan={5}>{g.name}</td></tr>,
                  ...comps.map((c) => {
                    const imp = imported.get(c.id) ?? 0
                    const man = splitAmounts(manual[c.id] ?? '').reduce<number>((a, b) => a + (b ?? 0), 0)
                    return (
                      <tr key={c.id}>
                        <td>{c.group ? <span className="p-muted">{c.group} · </span> : null}{c.name}</td>
                        <td className="p-muted">{c.kind === 'revenue' ? 'przychód' : 'koszt'}{c.negative ? ' (odejmowany)' : ''}</td>
                        <td className="num">{imp ? fmtPLN(imp, true) : '–'}</td>
                        <td className="num">
                          <input
                            className="p-input num"
                            inputMode="decimal"
                            placeholder="0,00"
                            value={manual[c.id] ?? ''}
                            aria-label={`Wpis ręczny: ${c.name}`}
                            onChange={(e) => setManual((s) => ({ ...s, [c.id]: e.target.value }))}
                          />
                        </td>
                        <td className="num">{fmtPLN(c.negative ? -Math.abs(imp + man) : imp + man, true)}</td>
                      </tr>
                    )
                  }),
                ]
              })}
            </tbody>
          </table>
        </div>
      </section>

      {imports.map((imp) => (
        <ImportBlock key={imp.id} firmId={firmId} month={month} settings={settings} info={imp} lines={lines.filter((l) => l.importId === imp.id)} />
      ))}
    </div>
  )
}

function ImportBlock({ firmId, month, settings, info, lines }: { firmId: number; month: string; settings: Settings; info: ImportInfo; lines: Line[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState('')
  const remove = () => {
    if (!window.confirm(`Usunąć wczytany plik „${info.fileName}” i jego ${info.rows} wierszy z tego miesiąca?`)) return
    start(async () => {
      const r = await deleteImportAction(firmId, month, info.id)
      if (r.error) setError(r.error)
      router.refresh()
    })
  }
  const reassign = (lineId: string, component: string) =>
    start(async () => {
      const r = await reassignLineAction(firmId, month, lineId, component)
      if (r.error) setError(r.error)
      router.refresh()
    })
  return (
    <section className="p-card">
      <div className="p-card-head">
        <div>
          <h2>{SOURCE_LABELS[info.source]}</h2>
          <p>{info.fileName} · {info.rows} wierszy · {fmtPLN(info.total, true)} · wczytano {new Date(info.at).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' })}</p>
        </div>
        <button className="p-btn small danger" onClick={remove} disabled={pending}><Trash2 aria-hidden /> Usuń ten plik</button>
      </div>
      {error && <p className="p-msg err">{error}</p>}
      <details>
        <summary className="p-muted" style={{ cursor: 'pointer' }}>Pokaż wiersze i zmień przypisanie</summary>
        <div className="p-table-wrap" style={{ marginTop: 10 }}>
          <table className="p-table">
            <thead><tr><th>Z raportu</th><th className="num">Kwota</th><th style={{ minWidth: 220 }}>Składnik</th></tr></thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id}>
                  <td>{l.text}</td>
                  <td className="num">{fmtPLN(l.amount, true)}</td>
                  <td><ComponentSelect settings={settings} value={l.component} onChange={(v) => v && reassign(l.id, v)} label={`Składnik dla: ${l.text}`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  )
}

