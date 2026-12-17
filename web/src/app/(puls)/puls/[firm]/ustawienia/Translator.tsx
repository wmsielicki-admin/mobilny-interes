'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, RefreshCw, Search, Trash2, UserPlus } from 'lucide-react'

import { matchRule } from '@/lib/puls/parse'
import { IMPORT_SOURCES, payrollComponent, SHARED, SOURCE_LABELS, uid, type ImportSource, type Rule, type Settings } from '@/lib/puls/types'
import { ComponentSelect } from '../../_components/ComponentSelect'
import { reapplyRulesAction, type ActionResult } from '../../actions'
import { Msg } from '../../_components/Forms'

const SHORT: Record<ImportSource, string> = { revenue: 'Przychody', invoices: 'Faktury', payroll: 'Listy płac' }

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l')

/**
 * Tłumacz importu: jak teksty z plików (dostawca, opis, pracownik) zamieniają się na pozycje Pulsu
 * i które kolumny plików czytamy. Wszystko edytowalne bez pomocy (zapis przyciskiem „Zapisz ustawienia”).
 */
export function Translator({ firmId, s, up, saveBar, dirty }: { firmId: number; s: Settings; up: (next: Settings) => void; saveBar: React.ReactNode; dirty: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [applied, setApplied] = useState<ActionResult>({})
  const [q, setQ] = useState('')
  const [test, setTest] = useState('')
  const [testSource, setTestSource] = useState<ImportSource>('invoices')
  const compName = (id: string) => {
    const c = s.components.find((x) => x.id === id)
    if (!c) return null
    const dept = c.department === SHARED ? 'Wspólne' : (s.departments.find((d) => d.key === c.department)?.name ?? 'Wspólne')
    return `${dept} · ${c.name}`
  }
  const setRule = (id: string, patch: Partial<Rule>) => up({ ...s, rules: s.rules.map((x) => (x.id === id ? { ...x, ...patch } : x)) })
  const deptOf = (compId: string) => s.components.find((c) => c.id === compId)?.department ?? ''
  const [deptPick, setDeptPick] = useState<Record<string, string>>({})
  const depts = [...s.departments.map((d) => ({ key: d.key, name: d.name })), { key: SHARED, name: 'Wspólne' }]
  /** Nowa pozycja kosztu w wybranym dziale, nazwana jak reguła (np. agencja przeniesiona do Administracji). */
  const newItem = (r: Rule, dept: string) => {
    const id = uid()
    const name = r.match.trim() || 'Nowa pozycja'
    up({ ...s, components: [...s.components, { id, name, kind: r.source === 'revenue' ? 'revenue' : 'cost', department: dept }], rules: s.rules.map((x) => (x.id === r.id ? { ...x, component: id } : x)) })
  }
  const reapply = () =>
    start(async () => {
      setApplied(await reapplyRulesAction(firmId, []))
      router.refresh()
    })
  const nq = norm(q.trim())
  const found = (r: Rule) => !nq || norm(r.match).includes(nq) || norm(compName(r.component) ?? '').includes(nq)
  const shown = s.rules.filter((r) => r.source !== 'payroll' && found(r))
  // Pracownicy z list płac: reguły z rodzajem pliku „Listy płac”, alfabetycznie jak w Saldeo
  const staffAll = s.rules.filter((r) => r.source === 'payroll')
  const staff = staffAll.filter(found).sort((a, b) => (!a.match.trim() ? -1 : !b.match.trim() ? 1 : a.match.localeCompare(b.match, 'pl')))
  const staffByDept = depts
    .map((d) => ({ ...d, count: staffAll.filter((r) => r.match.trim() && deptOf(r.component) === d.key).length }))
    .filter((d) => d.count > 0)
  const staffMissing = staffAll.filter((r) => r.match.trim() && !compName(r.component)).length
  const hit = test.trim() ? matchRule(test, s.rules, testSource) : null
  const broken = s.rules.filter((r) => !compName(r.component)).length

  return (
    <section className="p-card" id="tlumacz">
      <div className="p-card-head">
        <div>
          <h2>Tłumacz importu</h2>
          <p>Jak wiersze z plików (np. eksportu z Saldeo) trafiają do pozycji. Jeśli opis wiersza zawiera podany tekst, wiersz trafia do wybranej pozycji. Gdy pasuje kilka reguł, wygrywa najdłuższy tekst. Reguły powstają też przy wczytywaniu („Zapamiętaj”). Tu możesz je poprawić, dodać albo usunąć.</p>
        </div>
        <button type="button" className="p-btn small" onClick={() => { setQ(''); up({ ...s, rules: [{ id: uid(), match: '', source: 'invoices', component: '' }, ...s.rules] }) }}><Plus aria-hidden /> Dodaj regułę</button>
      </div>

      <div className="p-grid p-two" style={{ marginBottom: 14 }}>
        <label className="p-field">Szukaj (dostawca, pracownik, pozycja)
          <span className="p-inline" style={{ flexWrap: 'nowrap' }}>
            <Search size={16} aria-hidden />
            <input className="p-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="np. Orange albo Kowalska" />
          </span>
        </label>
        <div className="p-field">Sprawdź, gdzie trafi wiersz
          <span className="p-inline" style={{ flexWrap: 'nowrap' }}>
            <input className="p-input" value={test} onChange={(e) => setTest(e.target.value)} placeholder="np. Orange Polska S.A." aria-label="Tekst do sprawdzenia" />
            <select className="p-select" style={{ width: 'auto' }} value={testSource} onChange={(e) => setTestSource(e.target.value as ImportSource)} aria-label="Rodzaj pliku">
              {IMPORT_SOURCES.map((src) => <option key={src} value={src}>{SOURCE_LABELS[src]}</option>)}
            </select>
          </span>
          {test.trim() && (
            <span className={`p-msg ${hit && compName(hit.component) ? 'ok' : 'warn'}`} role="status">
              {hit && compName(hit.component) ? <>Trafi do: <strong>{compName(hit.component)}</strong> (reguła „{hit.match}”)</> : 'Żadna reguła nie pasuje: przy wczytywaniu trzeba będzie wybrać pozycję ręcznie.'}
            </span>
          )}
        </div>
      </div>

      <div className="p-card-head" style={{ marginTop: 6 }}>
        <div>
          <h3 style={{ margin: 0 }}>Pracownicy z list płac</h3>
          <p>Lista płac z Saldeo jest alfabetyczna, bez działów. Każdego pracownika przypisz tu raz do działu (albo przy wczytywaniu listy płac): koszty jego wynagrodzenia trafią do tego działu w każdym miesiącu. Wpisz imię i nazwisko tak, jak na liście płac.</p>
        </div>
        <button type="button" className="p-btn small" onClick={() => { setQ(''); up({ ...s, rules: [{ id: uid(), match: '', source: 'payroll', component: '' }, ...s.rules] }) }}><UserPlus aria-hidden /> Dodaj pracownika</button>
      </div>
      {staffByDept.length > 0 && (
        <p className="p-inline" style={{ margin: '0 0 10px' }} aria-label="Pracownicy wg działów">
          {staffByDept.map((d) => <span key={d.key} className="p-badge">{d.name}: {d.count}</span>)}
          {staffMissing > 0 && <span className="p-badge warn" style={{ marginTop: 0 }}>Bez działu: {staffMissing}</span>}
        </p>
      )}
      {staffAll.length === 0 ? (
        <p className="p-muted">Nikogo jeszcze nie ma. Pracownicy dopiszą się sami przy wczytaniu listy płac, albo dodaj ich przyciskiem „Dodaj pracownika”.</p>
      ) : (
        <div className="p-table-wrap" style={{ marginBottom: 18 }}>
          <table className="p-table" style={{ minWidth: 720 }}>
            <thead><tr><th style={{ minWidth: 200 }}>Pracownik</th><th style={{ width: 230 }}>Dział</th><th style={{ minWidth: 250 }}>Pozycja płac</th><th style={{ width: 50 }} /></tr></thead>
            <tbody>
              {staff.map((r) => {
                const dept = deptPick[r.id] ?? deptOf(r.component)
                return (
                  <tr key={r.id}>
                    <td><input className="p-input" value={r.match} placeholder="np. Kowalska Anna" onChange={(e) => setRule(r.id, { match: e.target.value })} aria-label="Pracownik" /></td>
                    <td>
                      <select className="p-select" value={dept} onChange={(e) => {
                        const d = e.target.value
                        setDeptPick((p) => ({ ...p, [r.id]: d }))
                        setRule(r.id, { component: d ? payrollComponent(s, d) : '' })
                      }} aria-label={`Dział dla: ${r.match}`}>
                        <option value="">Wybierz dział…</option>
                        {depts.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
                      </select>
                    </td>
                    <td><ComponentSelect settings={s} kind="cost" dept={dept || undefined} value={compName(r.component) ? r.component : ''} onChange={(v) => setRule(r.id, { component: v })} label={`Pozycja płac dla: ${r.match}`} /></td>
                    <td><button type="button" className="p-btn small danger" aria-label={`Usuń pracownika ${r.match}`} onClick={() => up({ ...s, rules: s.rules.filter((x) => x.id !== r.id) })}><Trash2 aria-hidden /></button></td>
                  </tr>
                )
              })}
              {staff.length === 0 && <tr><td colSpan={4} className="p-muted">Nic nie pasuje do „{q}”.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      <h3 style={{ margin: '8px 0 8px' }}>Dostawcy i opisy</h3>
      {broken > 0 && <p className="p-msg warn">{broken} {broken === 1 ? 'reguła wskazuje' : 'reguły wskazują'} usuniętą pozycję. Wybierz nową pozycję albo usuń regułę.</p>}

      {s.rules.length === staffAll.length ? (
        <p className="p-muted">Brak reguł. Dodaj je tutaj albo przy pierwszym wczytaniu raportu („Zapamiętaj”).</p>
      ) : (
        <div className="p-table-wrap">
          <table className="p-table" style={{ minWidth: 860 }}>
            <thead><tr><th style={{ minWidth: 200 }}>Opis zawiera</th><th style={{ width: 130 }}>W pliku</th><th style={{ width: 230 }}>Dział</th><th style={{ minWidth: 250 }}>Trafia do pozycji</th><th style={{ width: 50 }} /></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td><input className="p-input" value={r.match} placeholder="np. Orange" onChange={(e) => setRule(r.id, { match: e.target.value })} aria-label="Opis zawiera" /></td>
                  <td>
                    <select className="p-select" value={r.source} onChange={(e) => setRule(r.id, { source: e.target.value as Rule['source'] })} aria-label="Rodzaj pliku">
                      <option value="any">Każdym</option>
                      {IMPORT_SOURCES.map((src) => <option key={src} value={src}>{SHORT[src]}</option>)}
                    </select>
                  </td>
                  <td>
                    <select className="p-select" value={deptPick[r.id] ?? deptOf(r.component)} onChange={(e) => setDeptPick((d) => ({ ...d, [r.id]: e.target.value }))} aria-label={`Dział dla: ${r.match}`}>
                      <option value="">Wszystkie działy</option>
                      {depts.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
                    </select>
                  </td>
                  <td>
                    <ComponentSelect settings={s} dept={deptPick[r.id] ?? deptOf(r.component) ?? undefined} value={compName(r.component) && (!deptPick[r.id] || deptOf(r.component) === deptPick[r.id]) ? r.component : ''} onChange={(v) => setRule(r.id, { component: v })} label={`Pozycja dla: ${r.match}`} />
                    {deptPick[r.id] && deptOf(r.component) !== deptPick[r.id] && (
                      <button type="button" className="p-btn small" style={{ marginTop: 6 }} onClick={() => newItem(r, deptPick[r.id])}>
                        <Plus aria-hidden /> Nowa pozycja „{r.match.trim() || 'Nowa pozycja'}” w tym dziale
                      </button>
                    )}
                  </td>
                  <td><button type="button" className="p-btn small danger" aria-label={`Usuń regułę ${r.match}`} onClick={() => up({ ...s, rules: s.rules.filter((x) => x.id !== r.id) })}><Trash2 aria-hidden /></button></td>
                </tr>
              ))}
              {shown.length === 0 && <tr><td colSpan={5} className="p-muted">Nic nie pasuje do „{q}”.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <p className="p-muted" style={{ marginTop: 8 }}>{s.rules.length - staffAll.length} reguł, {staffAll.length} pracowników. Puste reguły i reguły bez pozycji nie są zapisywane.</p>

      <div className="p-msg" style={{ background: 'var(--p-bg)', marginTop: 12 }}>
        <strong>Poprawki w już wczytanych miesiącach.</strong> Zmiana reguły działa od następnego wczytania. Żeby poprawić miesiące już wczytane (np. grudzień), zapisz ustawienia i kliknij przycisk poniżej. Wpisy ręczne zostają bez zmian.
        <div className="p-inline" style={{ marginTop: 10 }}>
          <button type="button" className="p-btn small primary" disabled={pending || dirty} onClick={reapply}><RefreshCw aria-hidden /> {pending ? 'Przypisuję…' : 'Zastosuj reguły do wczytanych danych'}</button>
          {dirty && <span className="p-muted">Najpierw zapisz ustawienia.</span>}
        </div>
        <div style={{ marginTop: 8 }}><Msg state={applied} /></div>
      </div>

      <h3 style={{ marginTop: 22 }}>Zapamiętane kolumny plików</h3>
      <p className="p-muted" style={{ marginTop: 2 }}>Przy pierwszym wczytaniu Puls zapamiętuje, z której kolumny brać kwotę, a z których opis. Wpisz nazwy kolumn dokładnie jak w nagłówku pliku. Po usunięciu Puls zapyta o kolumny przy następnym wczytaniu.</p>
      <div className="p-table-wrap">
        <table className="p-table" style={{ minWidth: 720 }}>
          <thead><tr><th style={{ width: 210 }}>Plik</th><th style={{ minWidth: 200 }}>Kolumna z kwotą</th><th style={{ minWidth: 260 }}>Kolumny z opisem (po przecinku, pierwsza = do reguł)</th><th style={{ width: 50 }} /></tr></thead>
          <tbody>
            {IMPORT_SOURCES.map((src) => {
              const m = s.mappings[src]
              const set = (patch: Partial<{ amountCol: string; textCols: string[] }>) =>
                up({ ...s, mappings: { ...s.mappings, [src]: { amountCol: m?.amountCol ?? '', textCols: m?.textCols ?? [], ...patch } } })
              return (
                <tr key={src}>
                  <td>{SOURCE_LABELS[src]}</td>
                  <td><input className="p-input" value={m?.amountCol ?? ''} placeholder="np. Wartość netto" onChange={(e) => set({ amountCol: e.target.value })} aria-label={`Kolumna z kwotą: ${SOURCE_LABELS[src]}`} /></td>
                  <td><input className="p-input" value={(m?.textCols ?? []).join(', ')} placeholder="np. Kontrahent, Opis" onChange={(e) => set({ textCols: e.target.value.split(',').map((x) => x.trimStart()) })} aria-label={`Kolumny z opisem: ${SOURCE_LABELS[src]}`} /></td>
                  <td>
                    {m && (
                      <button type="button" className="p-btn small danger" aria-label={`Usuń zapamiętane kolumny: ${SOURCE_LABELS[src]}`} onClick={() => {
                        const next = { ...s.mappings }
                        delete next[src]
                        up({ ...s, mappings: next })
                      }}><Trash2 aria-hidden /></button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 14 }}>{saveBar}</div>
    </section>
  )
}
