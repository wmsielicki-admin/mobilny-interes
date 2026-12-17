import Link from 'next/link'
import { Suspense } from 'react'
import { ArrowDownRight, ArrowUpRight, FileSpreadsheet, PencilLine, Settings, TriangleAlert } from 'lucide-react'

import { compute, currentMonth, fmtPLN, fmtPct, monthLabel, prevMonth, type MonthResult } from '@/lib/puls/calc'
import { getFirm, getMonths, monthsWithData, pulsContext } from '@/lib/puls/server'
import { isMonth } from '@/lib/puls/types'
import { MonthPicker } from '../_components/MonthPicker'
import { DeptMarginChart, TrendChart } from '../_components/TrendChart'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Pulpit' }

function Delta({ now, before, invert = false }: { now: number; before: number | null; invert?: boolean }) {
  if (before == null || before === 0) return null
  const pct = ((now - before) / Math.abs(before)) * 100
  if (!Number.isFinite(pct) || Math.abs(pct) < 0.05) return <span className="p-muted">bez zmian</span>
  const good = invert ? pct < 0 : pct > 0
  const Icon = pct > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className={`p-delta ${good ? 'up' : 'down'}`}>
      <Icon size={14} aria-hidden />
      {Math.abs(pct).toLocaleString('pl-PL', { maximumFractionDigits: 1 })}%
    </span>
  )
}

export default async function Dashboard({ params, searchParams }: { params: Promise<{ firm: string }>; searchParams: Promise<{ m?: string; okres?: string }> }) {
  const { user, payload } = await pulsContext()
  const { firm: id } = await params
  const firm = (await getFirm(payload, user, id))!
  const sp = await searchParams
  const withData = await monthsWithData(payload, firm.id)
  const month = isMonth(sp.m) ? sp.m : (withData.at(-1) ?? currentMonth())
  const ytd = sp.okres === 'rok'

  const trendMonths = Array.from({ length: 12 }, (_, i) => prevMonth(month, 11 - i))
  const year = month.slice(0, 4)
  const ytdMonths = Array.from({ length: Number(month.slice(5)) }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
  const prev = prevMonth(month)
  const data = await getMonths(payload, firm.id, [...new Set([...trendMonths, ...ytdMonths, prev])])
  const linesOf = (ms: string[]) => ms.flatMap((m) => data.get(m)?.lines ?? [])

  const r: MonthResult = compute(firm.settings, ytd ? linesOf(ytdMonths) : linesOf([month]))
  const before = ytd ? null : compute(firm.settings, linesOf([prev]))
  const hasPrev = !ytd && (data.get(prev)?.lines.length ?? 0) > 0
  // Wykresy zaczynają się od pierwszego miesiąca z danymi: nowa firma nie ogląda pustych miesięcy
  const firstIdx = trendMonths.findIndex((m) => (data.get(m)?.lines.length ?? 0) > 0)
  const shown = firstIdx < 0 ? [month] : trendMonths.slice(firstIdx)
  const monthly = shown.map((m) => ({ month: m, r: compute(firm.settings, linesOf([m])), empty: (data.get(m)?.lines.length ?? 0) === 0 }))
  const trend = monthly.map(({ month: m, r: x }) => ({ month: m, ...x.totals }))
  const deptTrend = firm.settings.departments.map((d) => ({
    key: d.key,
    name: d.name,
    margins: monthly.map(({ r: x, empty: e }) => (e ? null : (x.departments.find((z) => z.key === d.key)?.margin ?? null))),
  }))
  const empty = linesOf(ytd ? ytdMonths : [month]).length === 0
  const q = (extra: string) => `/puls/${firm.id}?m=${month}${extra}`
  const imports = data.get(month)?.imports ?? []

  return (
    <>
      <div className="p-head">
        <div>
          <h1>Pulpit</h1>
          <p>{ytd ? `Od stycznia do ${monthLabel(month)} (narastająco)` : monthLabel(month)}</p>
        </div>
        <div className="p-inline">
          <div className="p-seg" role="group" aria-label="Okres">
            <Link href={q('')} aria-current={!ytd}>Miesiąc</Link>
            <Link href={q('&okres=rok')} aria-current={ytd}>Od początku roku</Link>
          </div>
          <Suspense>
            <MonthPicker month={month} />
          </Suspense>
        </div>
      </div>

      {withData.length === 0 ? (
        <div className="p-card">
          <h2 style={{ marginBottom: 12 }}>Zacznij w trzech krokach</h2>
          <ol className="p-steps">
            <li><span><Link href={`/puls/${firm.id}/ustawienia`}>Nazwij działy i składniki</Link> przychodów i kosztów (tak jak w Twoim arkuszu).</span></li>
            <li><span><Link href={`/puls/${firm.id}/wczytaj?m=${month}`}>Wczytaj raporty miesiąca</Link>: przychody z programu wewnętrznego, faktury i listy płac z Saldeo (Excel lub CSV). Albo <Link href={`/puls/${firm.id}/dane?m=${month}`}>wpisz kwoty ręcznie</Link>.</span></li>
            <li><span>Pulpit sam policzy przychód, koszty, wynik i rentowność każdego działu oraz całej firmy.</span></li>
          </ol>
        </div>
      ) : (
        <div className="p-stack">
          {empty && (
            <p className="p-msg warn">
              Brak danych za {ytd ? 'ten okres' : monthLabel(month)}.{' '}
              <Link href={`/puls/${firm.id}/wczytaj?m=${month}`}>Wczytaj raport</Link> albo <Link href={`/puls/${firm.id}/dane?m=${month}`}>wpisz kwoty</Link>.
            </p>
          )}
          {r.unassigned !== 0 && (
            <p className="p-msg warn">
              <TriangleAlert size={15} aria-hidden style={{ verticalAlign: -2 }} /> {fmtPLN(r.unassigned)} nie jest przypisane do żadnego składnika (np. usunięty składnik).{' '}
              <Link href={`/puls/${firm.id}/dane?m=${month}`}>Popraw w danych miesiąca</Link>.
            </p>
          )}

          <section className="p-grid p-kpis" aria-label="Wynik firmy">
            <div className="p-card">
              <div className="p-kpi-label">Przychód</div>
              <div className="p-kpi-value">{fmtPLN(r.totals.revenue)}</div>
              <div className="p-kpi-sub">{hasPrev && before && <Delta now={r.totals.revenue} before={before.totals.revenue} />} {hasPrev && 'vs poprzedni miesiąc'}</div>
            </div>
            <div className="p-card">
              <div className="p-kpi-label">Koszty</div>
              <div className="p-kpi-value">{fmtPLN(r.totals.cost)}</div>
              <div className="p-kpi-sub">{hasPrev && before && <Delta now={r.totals.cost} before={before.totals.cost} invert />} {hasPrev && 'vs poprzedni miesiąc'}</div>
            </div>
            <div className="p-card">
              <div className="p-kpi-label">Wynik finansowy</div>
              <div className={`p-kpi-value ${r.totals.result < 0 ? 'neg' : 'pos'}`}>{fmtPLN(r.totals.result)}</div>
              <div className="p-kpi-sub">{hasPrev && before && <Delta now={r.totals.result} before={before.totals.result} />} {hasPrev && 'vs poprzedni miesiąc'}</div>
            </div>
            <div className="p-card">
              <div className="p-kpi-label">Rentowność firmy</div>
              <div className={`p-kpi-value ${(r.totals.margin ?? 0) < 0 ? 'neg' : ''}`}>{fmtPct(r.totals.margin)}</div>
              <div className="p-kpi-sub">wynik ÷ przychód</div>
            </div>
          </section>

          <section className="p-grid p-depts" aria-label="Działy">
            {r.departments.map((d) => (
              <article key={d.key} className="p-card">
                <div className="p-dept-top">
                  <h2>{d.name}</h2>
                  <span className={`p-badge ${d.result < 0 ? 'neg' : 'pos'}`}>{d.result < 0 ? 'strata' : 'zysk'}</span>
                </div>
                <div className={`p-dept-margin ${(d.margin ?? 0) < 0 ? 'neg' : ''}`}>{fmtPct(d.margin)}</div>
                <div className="p-muted">rentowność działu</div>
                <ul className="p-rows">
                  <li><span>Przychód</span><span>{fmtPLN(d.revenue)}</span></li>
                  <li><span>Koszty działu</span><span>{fmtPLN(d.costDirect)}</span></li>
                  {r.shared.cost !== 0 && (
                    <li><span>Koszty wspólne ({Math.round(d.share * 100)}%)</span><span>{fmtPLN(d.costShared)}</span></li>
                  )}
                  <li className="total"><span>Wynik</span><span className={d.result < 0 ? 'neg' : 'pos'}>{fmtPLN(d.result)}</span></li>
                  {d.volume != null && (
                    <>
                      <li><span>{d.unit ? d.unit[0].toUpperCase() + d.unit.slice(1) : 'Sztuki'}</span><span>{d.volume.toLocaleString('pl-PL')}</span></li>
                      <li><span>Przychód na sztukę</span><span>{fmtUnit(d.revenuePerUnit)}</span></li>
                      <li><span>Koszt na sztukę</span><span>{fmtUnit(d.costPerUnit)}</span></li>
                    </>
                  )}
                </ul>
                {d.revenue > 0 && (
                  <div className="p-bar" aria-hidden title="Koszty jako część przychodu">
                    <i style={{ width: `${Math.min(100, (d.cost / d.revenue) * 100)}%`, background: '#f47230' }} />
                  </div>
                )}
                {d.revenue > 0 && <div className="p-muted" style={{ marginTop: 4 }}>Koszty to {Math.round((d.cost / d.revenue) * 100)}% przychodu</div>}
              </article>
            ))}
          </section>

          <section className="p-card">
            <div className="p-card-head">
              <div>
                <h2>{trend.length > 1 ? `Ostatnie ${trend.length} mies.` : 'Ten miesiąc'}: przychody, koszty i wynik</h2>
                <p>Cała firma. Najedź na miesiąc (na telefonie dotknij), żeby zobaczyć kwoty.</p>
              </div>
            </div>
            <TrendChart points={trend} />
          </section>

          <section className="p-card">
            <div className="p-card-head">
              <div>
                <h2>Rentowność działów</h2>
                <p>Wynik działu jako procent jego przychodu, miesiąc po miesiącu (z udziałem w kosztach wspólnych).</p>
              </div>
            </div>
            <DeptMarginChart months={shown} depts={deptTrend} />
          </section>

          <section className="p-card">
            <div className="p-card-head">
              <div>
                <h2>Struktura przychodów i kosztów</h2>
                <p>Składniki z kwotą w tym okresie (pozycje bez kwot są ukryte). Koszty wspólne dzielimy między działy według udziałów z ustawień.</p>
              </div>
              <Link className="p-btn small" href={`/puls/${firm.id}/dane?m=${month}`}><PencilLine aria-hidden /> Popraw kwoty</Link>
            </div>
            <div className="p-table-wrap">
              <table className="p-table">
                <thead>
                  <tr><th>Składnik</th><th className="num">Przychód</th><th className="num">Koszt</th></tr>
                </thead>
                <tbody>
                  {r.departments.map((d) => (
                    <DeptRows key={d.key} name={d.name} rows={d.components} />
                  ))}
                  {r.shared.components.length > 0 && <DeptRows name="Wspólne (dzielone między działy)" rows={r.shared.components} />}
                  <tr className="sum">
                    <td>Razem firma</td>
                    <td className="num">{fmtPLN(r.totals.revenue)}</td>
                    <td className="num">{fmtPLN(r.totals.cost)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {!ytd && (
            <section className="p-card">
              <div className="p-card-head">
                <div>
                  <h2>Źródła danych: {monthLabel(month)}</h2>
                  <p>{imports.length ? 'Wczytane raporty tego miesiąca.' : 'W tym miesiącu nie wczytano jeszcze raportów.'}</p>
                </div>
                <div className="p-inline">
                  <Link className="p-btn small primary" href={`/puls/${firm.id}/wczytaj?m=${month}`}><FileSpreadsheet aria-hidden /> Wczytaj raport</Link>
                  <Link className="p-btn small" href={`/puls/${firm.id}/ustawienia`}><Settings aria-hidden /> Ustawienia</Link>
                </div>
              </div>
              {imports.length > 0 && (
                <ul className="p-rows">
                  {imports.map((i) => (
                    <li key={i.id}><span>{i.fileName} · {i.rows} wierszy</span><span>{fmtPLN(i.total)}</span></li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}
    </>
  )
}

const fmtUnit = (n: number | null) => (n == null ? '–' : n.toLocaleString('pl-PL', { style: 'currency', currency: 'PLN', minimumFractionDigits: 2, maximumFractionDigits: 4 }))

type Row = { id: string; name: string; kind: 'revenue' | 'cost'; amount: number; group?: string }

/** Składniki działu; składniki z tą samą grupą (i rodzajem) jako podsuma „razem, w tym:”. */
function DeptRows({ name, rows: all }: { name: string; rows: Row[] }) {
  // Pozycje bez kwoty w tym okresie ukrywamy, żeby struktura pokazywała to, co faktycznie jest
  const rows = all.filter((r) => r.amount !== 0)
  if (!rows.length) return null
  const blocks: ({ type: 'one'; row: Row } | { type: 'group'; key: string; name: string; kind: Row['kind']; rows: Row[] })[] = []
  for (const c of rows) {
    if (!c.group) {
      blocks.push({ type: 'one', row: c })
      continue
    }
    const key = `${c.kind}:${c.group}`
    const found = blocks.find((b) => b.type === 'group' && b.key === key)
    if (found && found.type === 'group') found.rows.push(c)
    else blocks.push({ type: 'group', key, name: c.group, kind: c.kind, rows: [c] })
  }
  const cells = (kind: Row['kind'], amount: number) => (
    <>
      <td className="num">{kind === 'revenue' ? fmtPLN(amount) : ''}</td>
      <td className="num">{kind === 'cost' ? fmtPLN(amount) : ''}</td>
    </>
  )
  return (
    <>
      <tr className="group"><td colSpan={3}>{name}</td></tr>
      {blocks.map((b) =>
        b.type === 'one' ? (
          <tr key={b.row.id}><td>{b.row.name}</td>{cells(b.row.kind, b.row.amount)}</tr>
        ) : (
          [
            <tr key={b.key} className="p-subtotal"><td>{b.name} razem, w tym:</td>{cells(b.kind, b.rows.reduce((a, r) => a + r.amount, 0))}</tr>,
            ...b.rows.map((r) => <tr key={r.id} className="p-sub"><td>{r.name}</td>{cells(r.kind, r.amount)}</tr>),
          ]
        ),
      )}
    </>
  )
}
