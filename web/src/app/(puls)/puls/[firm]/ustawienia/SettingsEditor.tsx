'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Download, Plus, Trash2 } from 'lucide-react'

import { SHARED, SOURCE_LABELS, uid, type Component, type Settings } from '@/lib/puls/types'
import { courierTemplate } from '@/lib/puls/templates'
import { saveSettingsAction, type ActionResult } from '../../actions'
import { ComponentSelect } from '../../_components/ComponentSelect'
import { Msg } from '../../_components/Forms'

export function SettingsEditor({ firmId, name, initial }: { firmId: number; name: string; initial: Settings }) {
  const router = useRouter()
  const [firmName, setFirmName] = useState(name)
  const [s, setS] = useState<Settings>(initial)
  const [state, setState] = useState<ActionResult>({})
  const [pending, start] = useTransition()
  const [dirty, setDirty] = useState(false)
  const up = (next: Settings) => {
    setS(next)
    setDirty(true)
  }
  const groups = [...s.departments.map((d) => ({ key: d.key, name: d.name })), { key: SHARED, name: 'Wspólne (dzielone między działy)' }]
  const setComp = (id: string, patch: Partial<Component>) => up({ ...s, components: s.components.map((c) => (c.id === id ? { ...c, ...patch } : c)) })
  const splitSum = s.departments.reduce((a, d) => a + (Number(s.split[d.key]) || 0), 0)

  const save = () =>
    start(async () => {
      const r = await saveSettingsAction(firmId, firmName, s)
      setState(r)
      if (r.ok) setDirty(false)
      router.refresh()
    })

  const SaveBar = (
    <div className="p-inline">
      <button className="p-btn primary" onClick={save} disabled={pending}>{pending ? 'Zapisywanie…' : 'Zapisz ustawienia'}</button>
      {dirty && <span className="p-muted">Masz niezapisane zmiany.</span>}
    </div>
  )

  return (
    <>
      <section className="p-card">
        <div className="p-card-head">
          <div>
            <h2>Firma i działy</h2>
            <p>Rentowność liczymy dla każdego działu osobno i dla całej firmy.</p>
          </div>
          {SaveBar}
        </div>
        <Msg state={state} />
        <div className="p-grid p-depts" style={{ marginTop: 10 }}>
          <label className="p-field">Nazwa firmy<input className="p-input" value={firmName} onChange={(e) => { setFirmName(e.target.value); setDirty(true) }} /></label>
          {s.departments.map((d, i) => (
            <div key={d.key} className="p-field">
              <label className="p-field">Dział {i + 1}
              <div className="p-inline" style={{ flexWrap: 'nowrap' }}>
                <input className="p-input" value={d.name} placeholder="np. Magazyn" onChange={(e) => up({ ...s, departments: s.departments.map((x) => (x.key === d.key ? { ...x, name: e.target.value } : x)) })} />
                {s.departments.length > 1 && (
                  <button type="button" className="p-btn small danger" aria-label={`Usuń dział ${d.name}`} onClick={() => {
                    if (!window.confirm(`Usunąć dział „${d.name}”? Jego składniki przejdą do kosztów wspólnych.`)) return
                    up({ ...s, departments: s.departments.filter((x) => x.key !== d.key), components: s.components.map((c) => (c.department === d.key ? { ...c, department: SHARED } : c)) })
                  }}><Trash2 aria-hidden /></button>
                )}
              </div>
              </label>
              <label className="p-field">Liczone sztuki (opcjonalnie)
                <small>Np. paczki: pulpit pokaże przychód i koszt na sztukę.</small>
                <input className="p-input" value={d.unit ?? ''} placeholder="np. paczki" onChange={(e) => up({ ...s, departments: s.departments.map((x) => (x.key === d.key ? { ...x, unit: e.target.value } : x)) })} />
              </label>
            </div>
          ))}
        </div>
        {s.departments.length < 12 && (
          <button type="button" className="p-btn small" style={{ marginTop: 12 }} onClick={() => up({ ...s, departments: [...s.departments, { key: `d${uid()}`, name: `Dział ${s.departments.length + 1}` }] })}><Plus aria-hidden /> Dodaj dział</button>
        )}
      </section>

      <section className="p-card">
        <div className="p-card-head">
          <div>
            <h2>Składniki przychodów i kosztów</h2>
            <p>Tak jak w Twoim arkuszu: każdy składnik należy do działu albo do kosztów wspólnych (np. czynsz całego zakładu). „Grupa” tworzy podsumę „w tym” (np. Przewoźnicy razem). „Na minus”: redukcje, korekty i kompensaty pomniejszają sumę.</p>
          </div>
          <button type="button" className="p-btn small" onClick={() => {
            if (!window.confirm('Wczytać układ z arkusza (Serwis kurierski, Operacje magazynowe, Administracja, ok. 70 pozycji, reguły dostawców i widok gotówki)? Obecne działy i składniki zostaną zastąpione. Zmiany zapiszesz przyciskiem „Zapisz ustawienia”.')) return
            up(courierTemplate())
          }}><Download aria-hidden /> Wczytaj układ z arkusza</button>
        </div>
        <div className="p-table-wrap">
          <table className="p-table">
            <thead><tr><th style={{ minWidth: 280 }}>Nazwa</th><th style={{ width: 190 }}>Grupa „w tym”</th><th style={{ width: 120 }}>Rodzaj</th><th style={{ width: 80 }} title="Kwota pomniejsza sumę: redukcje, korekty, kompensaty">Na minus</th><th style={{ width: 190 }}>Dział</th><th style={{ width: 50 }} /></tr></thead>
            <tbody>
              {groups.map((g) => {
                const comps = s.components.filter((c) => c.department === g.key)
                return [
                  <tr key={`g-${g.key}`} className="group">
                    <td colSpan={6}>
                      <div className="p-inline" style={{ justifyContent: 'space-between' }}>
                        <span>{g.name}</span>
                        <span className="p-inline">
                          <button type="button" className="p-btn small" onClick={() => up({ ...s, components: [...s.components, { id: uid(), name: '', kind: 'revenue', department: g.key }] })}><Plus aria-hidden /> Przychód</button>
                          <button type="button" className="p-btn small" onClick={() => up({ ...s, components: [...s.components, { id: uid(), name: '', kind: 'cost', department: g.key }] })}><Plus aria-hidden /> Koszt</button>
                        </span>
                      </div>
                    </td>
                  </tr>,
                  ...comps.map((c) => (
                    <tr key={c.id}>
                      <td><input className="p-input" value={c.name} placeholder={c.kind === 'revenue' ? 'np. Usługi magazynowe' : 'np. Agencja pracy'} onChange={(e) => setComp(c.id, { name: e.target.value })} aria-label="Nazwa składnika" /></td>
                      <td><input className="p-input" value={c.group ?? ''} placeholder="np. Przewoźnicy" onChange={(e) => setComp(c.id, { group: e.target.value })} aria-label={`Grupa: ${c.name}`} /></td>
                      <td>
                        <select className="p-select" value={c.kind} onChange={(e) => setComp(c.id, { kind: e.target.value as Component['kind'] })} aria-label="Rodzaj">
                          <option value="revenue">Przychód</option>
                          <option value="cost">Koszt</option>
                        </select>
                      </td>
                      <td style={{ textAlign: 'center' }}><input type="checkbox" checked={Boolean(c.negative)} onChange={(e) => setComp(c.id, { negative: e.target.checked })} aria-label={`Na minus: ${c.name}`} /></td>
                      <td>
                        <select className="p-select" value={c.department} onChange={(e) => setComp(c.id, { department: e.target.value })} aria-label="Dział">
                          {groups.map((x) => <option key={x.key} value={x.key}>{x.key === SHARED ? 'Wspólne' : x.name}</option>)}
                        </select>
                      </td>
                      <td>
                        <button type="button" className="p-btn small danger" aria-label={`Usuń ${c.name}`} onClick={() => {
                          if (!window.confirm(`Usunąć składnik „${c.name || 'bez nazwy'}”? Kwoty już do niego przypisane trzeba będzie przypisać na nowo.`)) return
                          up({ ...s, components: s.components.filter((x) => x.id !== c.id), rules: s.rules.filter((r) => r.component !== c.id) })
                        }}><Trash2 aria-hidden /></button>
                      </td>
                    </tr>
                  )),
                ]
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="p-card">
        <div className="p-card-head">
          <div>
            <h2>Podział kosztów wspólnych</h2>
            <p>Jaką część kosztów wspólnych ponosi każdy dział (np. wg powierzchni lub liczby pracowników). Puste pola = po równo.</p>
          </div>
        </div>
        <div className="p-grid p-depts">
          {s.departments.map((d) => (
            <label key={d.key} className="p-field">{d.name}
              <div className="p-inline" style={{ flexWrap: 'nowrap' }}>
                <input className="p-input num" inputMode="decimal" value={s.split[d.key] ?? ''} placeholder="np. 40" onChange={(e) => {
                  const v = e.target.value.replace(',', '.')
                  up({ ...s, split: { ...s.split, [d.key]: v === '' ? (undefined as unknown as number) : Number(v) } })
                }} />
                <span>%</span>
              </div>
            </label>
          ))}
        </div>
        {splitSum > 0 && Math.abs(splitSum - 100) > 0.01 && <p className="p-msg warn" style={{ marginTop: 12 }}>Udziały sumują się do {splitSum}%. Przeliczymy je proporcjonalnie do 100%.</p>}
      </section>

      <section className="p-card">
        <div className="p-card-head">
          <div>
            <h2>Reguły przypisania</h2>
            <p>Wiersz raportu, którego opis zawiera podany tekst, trafia sam do wybranego składnika. Reguły powstają też przy wczytywaniu raportu („Zapamiętaj”).</p>
          </div>
          <button type="button" className="p-btn small" onClick={() => up({ ...s, rules: [...s.rules, { id: uid(), match: '', source: 'any', component: '' }] })}><Plus aria-hidden /> Dodaj regułę</button>
        </div>
        {s.rules.length === 0 ? (
          <p className="p-muted">Brak reguł. Najprościej utworzyć je przy pierwszym wczytaniu raportu.</p>
        ) : (
          <div className="p-table-wrap">
            <table className="p-table">
              <thead><tr><th>Opis zawiera</th><th style={{ width: 210 }}>W raporcie</th><th style={{ minWidth: 230 }}>Składnik</th><th style={{ width: 50 }} /></tr></thead>
              <tbody>
                {s.rules.map((r) => (
                  <tr key={r.id}>
                    <td><input className="p-input" value={r.match} placeholder="np. Randstad" onChange={(e) => up({ ...s, rules: s.rules.map((x) => (x.id === r.id ? { ...x, match: e.target.value } : x)) })} aria-label="Opis zawiera" /></td>
                    <td>
                      <select className="p-select" value={r.source} onChange={(e) => up({ ...s, rules: s.rules.map((x) => (x.id === r.id ? { ...x, source: e.target.value as typeof r.source } : x)) })} aria-label="Rodzaj raportu">
                        <option value="any">Każdym</option>
                        <option value="revenue">{SOURCE_LABELS.revenue}</option>
                        <option value="invoices">{SOURCE_LABELS.invoices}</option>
                        <option value="payroll">{SOURCE_LABELS.payroll}</option>
                      </select>
                    </td>
                    <td><ComponentSelect settings={s} value={r.component} onChange={(v) => up({ ...s, rules: s.rules.map((x) => (x.id === r.id ? { ...x, component: v } : x)) })} label="Składnik" /></td>
                    <td><button type="button" className="p-btn small danger" aria-label="Usuń regułę" onClick={() => up({ ...s, rules: s.rules.filter((x) => x.id !== r.id) })}><Trash2 aria-hidden /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ marginTop: 14 }}>{SaveBar}</div>
      </section>
    </>
  )
}
