'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'

import { cashSummary, fmtPLN } from '@/lib/puls/calc'
import { parseAmount } from '@/lib/puls/parse'
import { CASH_LABELS, uid, type CashRow, type CashType } from '@/lib/puls/types'
import { saveCashAction, type ActionResult } from '../../actions'
import { Msg } from '../../_components/Forms'

const HINTS: Record<CashType, string> = {
  account: 'Stan każdego konta na dzień rozliczenia.',
  in: 'Wpływy, które jeszcze wejdą (np. zapłata od klienta).',
  out: 'Duże płatności do zrobienia (przewoźnicy, ZUS, podatki).',
}
const PLACEHOLDER: Record<CashType, string> = { account: 'np. Konto PKO', in: 'np. Wpływ od klienta', out: 'np. ZUS' }

const fmt = (n: number | null) => (n == null ? '' : n.toFixed(2).replace('.', ','))

export function CashEditor({ firmId, month, initial, saved }: { firmId: number; month: string; initial: CashRow[]; saved: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [state, setState] = useState<ActionResult>({})
  const [rows, setRows] = useState(() => initial.map((r) => ({ ...r, text: fmt(r.amount) })))
  const parsed: CashRow[] = rows.map(({ text, ...r }) => ({ ...r, amount: parseAmount(text) }))
  const sum = cashSummary(parsed)
  const set = (id: string, patch: Partial<(typeof rows)[number]>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  const save = () =>
    start(async () => {
      setState(await saveCashAction(firmId, month, parsed))
      router.refresh()
    })

  return (
    <div className="p-grid p-cash">
      <section className="p-card">
        <div className="p-card-head">
          <div>
            <h2>Pozycje</h2>
            <p>{saved ? 'Zapisane kwoty tego miesiąca.' : 'Nowy miesiąc: pozycje z poprzedniego, wpisz kwoty.'}</p>
          </div>
          <button className="p-btn primary" onClick={save} disabled={pending}>{pending ? 'Zapisywanie…' : 'Zapisz'}</button>
        </div>
        <Msg state={state} />
        {(Object.keys(CASH_LABELS) as CashType[]).map((t) => (
          <div key={t} className="p-cash-group">
            <h3>{CASH_LABELS[t]}</h3>
            <p className="p-muted">{HINTS[t]}</p>
            {rows.filter((r) => r.type === t).map((r) => (
              <div key={r.id} className="p-cash-row">
                <input className="p-input" value={r.name} placeholder={PLACEHOLDER[t]} onChange={(e) => set(r.id, { name: e.target.value })} aria-label="Nazwa pozycji" />
                <input className="p-input num" inputMode="decimal" placeholder="0,00" value={r.text} onChange={(e) => set(r.id, { text: e.target.value })} aria-label={`Kwota: ${r.name}`} />
                <button type="button" className="p-btn small danger" aria-label={`Usuń ${r.name}`} onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}><Trash2 aria-hidden /></button>
              </div>
            ))}
            <button type="button" className="p-btn small" onClick={() => setRows((rs) => [...rs, { id: uid(), type: t, name: '', amount: null, text: '' }])}><Plus aria-hidden /> Dodaj</button>
          </div>
        ))}
      </section>
      <section className="p-card p-cash-sum" aria-label="Podsumowanie gotówki">
        <h2>Podsumowanie</h2>
        <ul className="p-rows">
          <li><span>Środki na kontach</span><span>{fmtPLN(sum.accounts, true)}</span></li>
          <li><span>Wpływy</span><span>{fmtPLN(sum.inflow, true)}</span></li>
          <li className="total"><span>Razem do dyspozycji</span><span>{fmtPLN(sum.available, true)}</span></li>
          <li><span>Wypłaty</span><span>−{fmtPLN(sum.outflow, true)}</span></li>
        </ul>
        <div className="p-kpi-label" style={{ marginTop: 16 }}>Zostaje</div>
        <div className={`p-kpi-value ${sum.left < 0 ? 'neg' : 'pos'}`}>{fmtPLN(sum.left, true)}</div>
        {sum.left < 0 && <p className="p-msg warn" style={{ marginTop: 10 }}>Brakuje {fmtPLN(-sum.left, true)} na opłacenie wypłat.</p>}
      </section>
    </div>
  )
}
