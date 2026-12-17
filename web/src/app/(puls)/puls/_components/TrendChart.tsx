import { fmtPLN, fmtPct, monthShort } from '@/lib/puls/calc'

export type TrendPoint = { month: string; revenue: number; cost: number; result: number; margin: number | null }

const REV = '#257de0'
const COST = '#f47230'

/** Przychody i koszty z 12 miesięcy: słupki obok siebie, podpowiedź po najechaniu, tabela pod spodem. */
export function TrendChart({ points }: { points: TrendPoint[] }) {
  const W = 760
  const H = 240
  const pad = { l: 8, r: 8, t: 12, b: 26 }
  const max = Math.max(1, ...points.flatMap((p) => [p.revenue, p.cost]))
  const step = (W - pad.l - pad.r) / points.length
  const barW = Math.max(4, Math.min(18, step / 2 - 4))
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - Math.max(0, v) / max)
  const base = H - pad.b
  const grid = [0.25, 0.5, 0.75, 1].map((f) => max * f)
  const bar = (x: number, v: number, color: string, label: string) => {
    const top = y(v)
    const h = Math.max(0, base - top)
    if (h <= 0) return null
    const r = Math.min(4, h, barW / 2)
    // Zaokrąglony tylko koniec z danymi (góra), podstawa płaska
    const d = `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${base} Z`
    return (
      <path d={d} fill={color}>
        <title>{label}</title>
      </path>
    )
  }
  return (
    <figure style={{ margin: 0 }}>
      <div className="p-chart-scroll">
      <svg className="p-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Przychody i koszty w ostatnich 12 miesiącach">
        {grid.map((g) => (
          <line key={g} x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} stroke="#eef0f3" />
        ))}
        <line x1={pad.l} x2={W - pad.r} y1={base} y2={base} stroke="#d1d5db" />
        {points.map((p, i) => {
          const cx = pad.l + step * i + step / 2
          return (
            <g key={p.month}>
              {/* Szeroki, niewidoczny obszar najechania z pełnym opisem miesiąca */}
              <rect x={cx - step / 2} y={pad.t} width={step} height={base - pad.t} fill="transparent">
                <title>{`${monthShort(p.month)}: przychód ${fmtPLN(p.revenue)}, koszty ${fmtPLN(p.cost)}, wynik ${fmtPLN(p.result)} (${fmtPct(p.margin)})`}</title>
              </rect>
              {bar(cx - barW - 1, p.revenue, REV, `Przychód ${monthShort(p.month)}: ${fmtPLN(p.revenue)}`)}
              {bar(cx + 1, p.cost, COST, `Koszty ${monthShort(p.month)}: ${fmtPLN(p.cost)}`)}
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill="#6b7280">
                {monthShort(p.month)}
              </text>
            </g>
          )
        })}
      </svg>
      </div>
      <figcaption className="p-legend">
        <span><i style={{ background: REV }} />Przychody</span>
        <span><i style={{ background: COST }} />Koszty</span>
        <span className="p-muted">Najedź na miesiąc, żeby zobaczyć kwoty. Skala do {fmtPLN(max)}.</span>
      </figcaption>
      <details style={{ marginTop: 10 }}>
        <summary className="p-muted" style={{ cursor: 'pointer' }}>Pokaż jako tabelę</summary>
        <div className="p-table-wrap">
          <table className="p-table">
            <thead>
              <tr><th>Miesiąc</th><th className="num">Przychód</th><th className="num">Koszty</th><th className="num">Wynik</th><th className="num">Rentowność</th></tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.month}>
                  <td>{monthShort(p.month)}</td>
                  <td className="num">{fmtPLN(p.revenue)}</td>
                  <td className="num">{fmtPLN(p.cost)}</td>
                  <td className={`num ${p.result < 0 ? 'neg' : ''}`}>{fmtPLN(p.result)}</td>
                  <td className="num">{fmtPct(p.margin)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
