'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CircleCheck, FileUp, Users, Receipt, TrendingUp } from 'lucide-react'

import { fmtPLN, monthLabel } from '@/lib/puls/calc'
import { detectHeaderRow, extractRows, guessMapping, headerNames, matchRule, readTable, type Workbook } from '@/lib/puls/parse'
import { payrollComponent, SHARED, SOURCE_LABELS, type ImportSource, type Mapping, type Settings } from '@/lib/puls/types'
import { importAction } from '../../actions'
import { ComponentSelect } from '../../_components/ComponentSelect'

const SOURCES: { value: ImportSource; icon: typeof Receipt; hint: string }[] = [
  { value: 'revenue', icon: TrendingUp, hint: 'Miesięczny raport z programu wewnętrznego, z rozbiciem na składniki.' },
  { value: 'invoices', icon: Receipt, hint: 'Eksport faktur kosztowych z Saldeo Smart (czynsze, agencje, materiały, najmy, leasingi).' },
  { value: 'payroll', icon: Users, hint: 'Lista płac z Saldeo Smart: pracownik i koszt pracodawcy.' },
]

type Row = { text: string; key: string; amount: number; component: string; byRule: boolean; remember: boolean; include: boolean }

export function Importer({ firmId, month, settings, existing }: { firmId: number; month: string; settings: Settings; existing: ImportSource[] }) {
  const router = useRouter()
  const [source, setSource] = useState<ImportSource>('invoices')
  const [fileName, setFileName] = useState('')
  const [wb, setWb] = useState<Workbook | null>(null)
  const [sheet, setSheet] = useState(0)
  const [headerRow, setHeaderRow] = useState(0)
  const [mapping, setMapping] = useState<Mapping>({ textCols: [], amountCol: '' })
  const [rows, setRows] = useState<Row[]>([])
  const [error, setError] = useState('')
  const [replace, setReplace] = useState(true)
  const [bulk, setBulk] = useState('')
  const [pending, start] = useTransition()

  const table = wb?.sheets[sheet]?.rows ?? []
  const headers = headerNames(table[headerRow] ?? [])

  const build = (t: string[][], h: number, m: Mapping, src: ImportSource) => {
    const out = extractRows(t, h, m).map((r) => {
      const rule = matchRule(r.text, settings.rules, src)
      return { ...r, component: rule?.component ?? '', byRule: Boolean(rule), remember: false, include: true }
    })
    setRows(out)
    setDeptPick({})
  }

  const pickMapping = (t: string[][], h: number, src: ImportSource) => {
    const hs = headerNames(t[h] ?? [])
    const saved = settings.mappings[src]
    // Zapamiętane kolumny z poprzedniego razu, jeśli nadal są w pliku
    const m = saved && hs.includes(saved.amountCol) ? { amountCol: saved.amountCol, textCols: saved.textCols.filter((c) => hs.includes(c)) } : guessMapping(hs, src)
    setMapping(m)
    build(t, h, m, src)
  }

  const onFile = async (file: File | undefined) => {
    setError('')
    setWb(null)
    setRows([])
    if (!file) return
    if (file.size > 15 * 1024 * 1024) return setError('Plik jest za duży (maks. 15 MB).')
    try {
      const book = await readTable(file.name, await file.arrayBuffer())
      // Arkusz z największą liczbą wierszy to zwykle właściwe dane
      const best = book.sheets.reduce((bi, s, i, arr) => (s.rows.length > arr[bi].rows.length ? i : bi), 0)
      const h = detectHeaderRow(book.sheets[best].rows)
      setFileName(file.name)
      setWb(book)
      setSheet(best)
      setHeaderRow(h)
      pickMapping(book.sheets[best].rows, h, source)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się odczytać pliku.')
    }
  }

  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  /** Przypisanie wiersza; inne nieprzypisane wiersze tej samej osoby/dostawcy dostają tę samą pozycję. */
  const assign = (i: number, component: string) =>
    setRows((rs) => {
      const key = rs[i]?.key.trim().toLowerCase()
      return rs.map((r, j) => {
        if (j === i) return { ...r, component, byRule: false, remember: Boolean(component) }
        if (component && key && !r.component && r.key.trim().toLowerCase() === key) return { ...r, component, byRule: false, remember: false }
        return r
      })
    })
  const payroll = source === 'payroll'
  const deptOf = (compId: string) => settings.components.find((c) => c.id === compId)?.department ?? ''
  const depts = [...settings.departments.map((d) => ({ key: d.key, name: d.name })), { key: SHARED, name: 'Wspólne' }]
  const [deptPick, setDeptPick] = useState<Record<number, string>>({})
  const included = rows.filter((r) => r.include)
  const unassigned = included.filter((r) => !r.component).length
  const total = included.reduce((a, r) => a + r.amount, 0)
  const sums = new Map<string, number>()
  for (const r of included) if (r.component) sums.set(r.component, (sums.get(r.component) ?? 0) + r.amount)
  const byComponent = [...sums.entries()].map(([id, amount]) => ({ name: settings.components.find((c) => c.id === id)?.name ?? id, dept: settings.departments.find((d) => d.key === settings.components.find((c) => c.id === id)?.department)?.name ?? 'Wspólne', amount }))

  const people = depts
    .map((d) => {
      const rs = included.filter((r) => r.component && deptOf(r.component) === d.key)
      return { name: d.name, count: new Set(rs.map((r) => r.key.trim().toLowerCase())).size, amount: rs.reduce((a, r) => a + r.amount, 0) }
    })
    .filter((d) => d.count > 0)

  const save = () =>
    start(async () => {
      setError('')
      const res = await importAction({
        firmId,
        month,
        source,
        fileName,
        mapping,
        replace: replace && existing.includes(source),
        rows: included.map((r) => ({ text: r.text, amount: r.amount, component: r.component })),
        newRules: rows.filter((r) => r.include && r.remember && r.component && !r.byRule).map((r) => ({ match: r.key, component: r.component })),
      })
      if (res.error) return setError(res.error)
      router.push(`/puls/${firmId}?m=${month}`)
      router.refresh()
    })

  return (
    <div className="p-stack">
      <section className="p-card">
        <h2 style={{ marginBottom: 12 }}>1. Jaki to raport?</h2>
        <div className="p-grid p-depts" role="radiogroup" aria-label="Rodzaj raportu">
          {SOURCES.map((s) => (
            <label key={s.value} className="p-card" style={{ cursor: 'pointer', borderColor: source === s.value ? 'var(--p-accent)' : undefined, boxShadow: source === s.value ? '0 0 0 1px var(--p-accent)' : undefined, margin: 0 }}>
              <input
                type="radio"
                name="source"
                value={s.value}
                checked={source === s.value}
                onChange={() => {
                  setSource(s.value)
                  if (wb) pickMapping(table, headerRow, s.value)
                }}
                style={{ position: 'absolute', opacity: 0 }}
              />
              <div className="p-inline"><s.icon size={18} color="#4338ca" aria-hidden /><strong>{SOURCE_LABELS[s.value]}</strong></div>
              <p className="p-muted" style={{ margin: '6px 0 0' }}>{s.hint}</p>
              {existing.includes(s.value) && <p className="p-muted" style={{ margin: '6px 0 0' }}><CircleCheck size={13} aria-hidden style={{ verticalAlign: -2 }} /> Już wczytany w tym miesiącu</p>}
            </label>
          ))}
        </div>
      </section>

      <section className="p-card">
        <h2 style={{ marginBottom: 12 }}>2. Wybierz plik</h2>
        <label className="p-drop" style={{ display: 'block', cursor: 'pointer' }}>
          <FileUp size={26} color="#4338ca" aria-hidden />
          <div style={{ fontWeight: 600, marginTop: 6 }}>{fileName || 'Kliknij, żeby wybrać plik Excel (.xlsx) albo CSV'}</div>
          <div className="p-muted">PDF i stary .xls: pobierz ten sam raport jako .xlsx albo CSV.</div>
          <input type="file" accept=".xlsx,.csv,.txt" onChange={(e) => onFile(e.target.files?.[0])} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
        </label>
        {error && <p className="p-msg err" role="alert" style={{ marginTop: 12 }}>{error}</p>}
      </section>

      {wb && (
        <section className="p-card">
          <h2 style={{ marginBottom: 4 }}>3. Które kolumny czytać?</h2>
          <p className="p-muted" style={{ marginTop: 0 }}>Ustawiliśmy je automatycznie; następnym razem zapamiętamy Twój wybór.</p>
          <div className="p-grid p-depts">
            {wb.sheets.length > 1 && (
              <label className="p-field">Arkusz
                <select className="p-select" value={sheet} onChange={(e) => {
                  const i = Number(e.target.value)
                  const h = detectHeaderRow(wb.sheets[i].rows)
                  setSheet(i)
                  setHeaderRow(h)
                  pickMapping(wb.sheets[i].rows, h, source)
                }}>
                  {wb.sheets.map((s, i) => <option key={i} value={i}>{s.name} ({s.rows.length} wierszy)</option>)}
                </select>
              </label>
            )}
            <label className="p-field">Wiersz z nagłówkami
              <select className="p-select" value={headerRow} onChange={(e) => {
                const h = Number(e.target.value)
                setHeaderRow(h)
                pickMapping(table, h, source)
              }}>
                {table.slice(0, 30).map((r, i) => <option key={i} value={i}>{i + 1}: {r.filter(Boolean).slice(0, 4).join(' | ').slice(0, 60)}</option>)}
              </select>
            </label>
            <label className="p-field">Kolumna z kwotą<small>Zwykle netto (faktury) albo koszt pracodawcy (płace).</small>
              <select className="p-select" value={mapping.amountCol} onChange={(e) => {
                const m = { ...mapping, amountCol: e.target.value }
                setMapping(m)
                build(table, headerRow, m, source)
              }}>
                <option value="">Wybierz…</option>
                {headers.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </label>
          </div>
          <fieldset style={{ border: 0, padding: 0, margin: '14px 0 0' }}>
            <legend className="p-field" style={{ marginBottom: 6 }}>Kolumny z opisem (po nich przypisujemy wiersze do działów; pierwsza zaznaczona jest zapamiętywana jako reguła)</legend>
            <div className="p-inline">
              {headers.filter((h) => h !== mapping.amountCol).map((h) => (
                <label key={h} className="p-badge" style={{ cursor: 'pointer', padding: '6px 10px' }}>
                  <input type="checkbox" checked={mapping.textCols.includes(h)} onChange={(e) => {
                    const textCols = e.target.checked ? [...mapping.textCols, h] : mapping.textCols.filter((c) => c !== h)
                    const m = { ...mapping, textCols }
                    setMapping(m)
                    build(table, headerRow, m, source)
                  }} /> {h}
                </label>
              ))}
            </div>
          </fieldset>
        </section>
      )}

      {wb && (
        <section className="p-card">
          <div className="p-card-head">
            <div>
              <h2>{payroll ? '4. Przypisz pracowników do działów' : '4. Przypisz wiersze do działów'}</h2>
              {payroll && <p>Każdego pracownika przypisujesz tylko raz: zapamiętamy go i przy następnej liście płac trafi do działu sam. Przypisania zmienisz w Ustawieniach, w Tłumaczu importu (Pracownicy z list płac).</p>}
              <p>{rows.length} wierszy z kwotą · razem {fmtPLN(total, true)} · {unassigned ? `${unassigned} do przypisania` : 'wszystkie przypisane'}</p>
            </div>
            {unassigned > 0 && (
              <div className="p-inline">
                <div style={{ minWidth: 220 }}><ComponentSelect settings={settings} value={bulk} onChange={setBulk} label="Składnik dla wszystkich nieprzypisanych" /></div>
                <button className="p-btn small" disabled={!bulk} onClick={() => setRows((rs) => rs.map((r) => (r.include && !r.component ? { ...r, component: bulk, remember: false } : r)))}>Przypisz nieprzypisane</button>
              </div>
            )}
          </div>
          {rows.length === 0 ? (
            <p className="p-msg warn">Nie znaleźliśmy wierszy z kwotą. Sprawdź wiersz nagłówków i kolumnę z kwotą powyżej.</p>
          ) : (
            <div className="p-table-wrap">
              <table className="p-table">
                <thead><tr><th style={{ width: 40 }}>Licz</th><th>{payroll ? 'Pracownik' : 'Opis z raportu'}</th><th className="num">Kwota</th>{payroll && <th style={{ minWidth: 230 }}>Dział</th>}<th style={{ minWidth: 230 }}>{payroll ? 'Pozycja płac' : 'Składnik'}</th><th>Zapamiętaj</th></tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} style={{ opacity: r.include ? 1 : 0.45 }}>
                      <td><input type="checkbox" checked={r.include} onChange={(e) => setRow(i, { include: e.target.checked })} aria-label={`Licz wiersz: ${r.text}`} /></td>
                      <td>{r.text}{r.byRule ? <div className="p-muted">{payroll ? 'zapamiętany pracownik' : 'przypisane wg reguły'}</div> : payroll && <div><span className="p-badge warn">nowy pracownik</span></div>}</td>
                      <td className="num">{fmtPLN(r.amount, true)}</td>
                      {payroll && (
                        <td>
                          <select className="p-select" style={{ minWidth: 210 }} value={deptPick[i] ?? deptOf(r.component)} onChange={(e) => {
                            const d = e.target.value
                            setDeptPick((p) => ({ ...p, [i]: d }))
                            assign(i, d ? payrollComponent(settings, d) : '')
                          }} aria-label={`Dział dla: ${r.text}`}>
                            <option value="">Wybierz dział…</option>
                            {depts.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
                          </select>
                        </td>
                      )}
                      <td><ComponentSelect settings={settings} kind={payroll ? 'cost' : undefined} dept={payroll ? (deptPick[i] ?? deptOf(r.component)) || undefined : undefined} value={r.component} onChange={(v) => assign(i, v)} label={`Składnik dla: ${r.text}`} /></td>
                      <td>{!r.byRule && r.component && (
                        <label className="p-muted" title={`Następnym razem wiersze zawierające „${r.key}” przypiszą się same`}>
                          <input type="checkbox" checked={r.remember} onChange={(e) => setRow(i, { remember: e.target.checked })} /> „{r.key.slice(0, 30)}”
                        </label>
                      )}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {wb && rows.length > 0 && (
        <section className="p-card">
          <h2 style={{ marginBottom: 10 }}>5. Sprawdź i zapisz</h2>
          {payroll && people.length > 0 && (
            <ul className="p-rows" style={{ marginTop: 0 }} aria-label="Płace wg działów">
              {people.map((d) => <li key={d.name}><span>{d.name} · {d.count} {d.count === 1 ? 'osoba' : d.count % 10 >= 2 && d.count % 10 <= 4 && (d.count % 100 < 12 || d.count % 100 > 14) ? 'osoby' : 'osób'}</span><span>{fmtPLN(d.amount, true)}</span></li>)}
              <li className="total"><span>Razem</span><span>{fmtPLN(total, true)}</span></li>
            </ul>
          )}
          {!payroll && byComponent.length > 0 && (
            <ul className="p-rows" style={{ marginTop: 0 }}>
              {byComponent.map((c) => <li key={c.name + c.dept}><span>{c.dept} · {c.name}</span><span>{fmtPLN(c.amount, true)}</span></li>)}
              <li className="total"><span>Razem</span><span>{fmtPLN(total, true)}</span></li>
            </ul>
          )}
          {existing.includes(source) && (
            <label className="p-inline" style={{ marginTop: 12 }}>
              <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
              Zastąp poprzednio wczytany raport tego rodzaju za {monthLabel(month)} (zalecane przy poprawionym pliku)
            </label>
          )}
          {error && <p className="p-msg err" role="alert" style={{ marginTop: 12 }}>{error}</p>}
          <div className="p-inline" style={{ marginTop: 14 }}>
            <button className="p-btn primary" onClick={save} disabled={pending || unassigned > 0 || !included.length}>
              {pending ? 'Zapisywanie…' : `Zapisz ${included.length} wierszy za ${monthLabel(month)}`}
            </button>
            {unassigned > 0 && <span className="p-muted">Przypisz albo odznacz jeszcze {unassigned} wierszy.</span>}
          </div>
        </section>
      )}
    </div>
  )
}
