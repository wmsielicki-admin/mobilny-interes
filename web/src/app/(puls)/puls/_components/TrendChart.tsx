'use client'

import { useEffect, useRef, useState } from 'react'

import { fmtPLN, fmtPct, monthLabel, monthShort } from '@/lib/puls/calc'

export type TrendPoint = { month: string; revenue: number; cost: number; result: number; margin: number | null }
export type DeptTrend = { key: string; name: string; margins: (number | null)[] }

// Paleta sprawdzona walidatorem (rozróżnialna także przy daltonizmie): przychód, koszty, wynik
const REV = '#257de0'
const COST = '#f47230'
const RES = '#00b894'
// Działy: osobna, również sprawdzona paleta (kolor idzie za działem, nie za kolejnością na wykresie)
export const DEPT_COLORS = ['#6a4ce2', '#f2a600', '#e24d8b', '#008a17', '#257de0', '#f47230', '#00b894']

/** „Ładne” wartości osi (1, 2, 2,5, 5 × 10^n). */
function niceTicks(min: number, max: number, count = 4) {
  if (max === min) max = min + 1
  const raw = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100)
  return ticks
}

/** Podpis wartości na wykresie: małe kwoty dokładnie, duże w tys./mln. */
const labelPLN = (v: number) => (Math.abs(v) < 10_000 ? fmtPLN(v) : `${compactPLN(v)} zł`)

const compactPLN = (v: number) => {
  const a = Math.abs(v)
  if (a >= 1_000_000) return `${(v / 1_000_000).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} mln`
  if (a >= 1000) return `${Math.round(v / 1000).toLocaleString('pl-PL')} tys.`
  return v.toLocaleString('pl-PL')
}

function useWidth(initial = 760) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(initial)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver((e) => setW(Math.max(280, Math.round(e[0].contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function Tooltip({ x, width, children }: { x: number; width: number; children: React.ReactNode }) {
  const left = Math.min(Math.max(x - 110, 0), width - 220)
  return (
    <div className="p-tip" style={{ left }} role="status">
      {children}
    </div>
  )
}

/** Przychody i koszty (słupki) oraz wynik (linia) w złotych: jedna oś, podpowiedź po najechaniu, tabela pod spodem. */
export function TrendChart({ points }: { points: TrendPoint[] }) {
  const [ref, W] = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  const H = 280
  const pad = { l: 64, r: 12, t: 16, b: 30 }
  const values = points.flatMap((p) => [p.revenue, p.cost, p.result])
  const ticks = niceTicks(Math.min(0, ...values), Math.max(1, ...values))
  const lo = ticks[0]
  const hi = ticks[ticks.length - 1]
  const plotW = W - pad.l - pad.r
  const plotH = H - pad.t - pad.b
  const y = (v: number) => pad.t + plotH * (1 - (v - lo) / (hi - lo))
  const step = plotW / Math.max(points.length, 1)
  const barW = Math.max(6, Math.min(28, step * 0.3))
  const cx = (i: number) => pad.l + step * i + step / 2
  const zero = y(0)

  const bar = (x: number, v: number, color: string) => {
    if (!v) return null
    const top = Math.min(y(v), zero)
    const h = Math.abs(y(v) - zero)
    const r = Math.min(4, h, barW / 2)
    // Zaokrąglony tylko koniec z danymi, podstawa przy osi płaska
    const d =
      v >= 0
        ? `M${x},${zero} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${zero} Z`
        : `M${x},${zero} V${top + h - r} Q${x},${top + h} ${x + r},${top + h} H${x + barW - r} Q${x + barW},${top + h} ${x + barW},${top + h - r} V${zero} Z`
    return <path d={d} fill={color} />
  }
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${cx(i)},${y(p.result)}`).join(' ')
  const h = hover != null ? points[hover] : null

  return (
    <figure style={{ margin: 0 }}>
      <div className="p-legend" style={{ marginTop: 0, marginBottom: 8 }}>
        <span><i style={{ background: REV }} />Przychody</span>
        <span><i style={{ background: COST }} />Koszty</span>
        <span><i style={{ background: RES, borderRadius: 99 }} />Wynik</span>
      </div>
      <div ref={ref} style={{ position: 'relative' }} onMouseLeave={() => setHover(null)}>
        <svg width={W} height={H} className="p-chart" role="img" aria-label="Przychody, koszty i wynik firmy w kolejnych miesiącach. Kwoty w tabeli pod wykresem.">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#9ca3af' : '#eef0f3'} />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6b7280">{compactPLN(t)}</text>
            </g>
          ))}
          {hover != null && <rect x={cx(hover) - step / 2 + 2} y={pad.t} width={step - 4} height={plotH} rx={6} fill="#f3f4f6" />}
          {points.map((p, i) => (
            <g key={p.month}>
              {bar(cx(i) - barW - 1, p.revenue, REV)}
              {bar(cx(i) + 1, p.cost, COST)}
              {(step >= 44 || (points.length - 1 - i) % 2 === 0) && (
                <text x={cx(i)} y={H - 10} textAnchor="middle" fontSize="11" fill={hover === i ? '#111827' : '#6b7280'} fontWeight={hover === i ? 600 : 400}>
                  {monthShort(p.month)}
                </text>
              )}
            </g>
          ))}
          {/* Przy 1–3 miesiącach podpisujemy wartości wprost na wykresie */}
          {points.length <= 3 &&
            points.map((p, i) => (
              <g key={`lbl-${p.month}`} fontSize="11" fontWeight={600} fill="#374151" textAnchor="middle">
                {p.revenue !== 0 && <text x={cx(i) - barW / 2 - 1} y={Math.min(y(p.revenue), zero) - 6}>{labelPLN(p.revenue)}</text>}
                {p.cost !== 0 && <text x={cx(i) + barW / 2 + 1} y={Math.min(y(p.cost), zero) - 6}>{labelPLN(p.cost)}</text>}
                <text x={cx(i) + 12} y={y(p.result) + 4} textAnchor="start" fill={p.result < 0 ? '#b91c1c' : '#047857'}>wynik {labelPLN(p.result)}</text>
              </g>
            ))}
          {points.length > 1 && <path d={line} fill="none" stroke={RES} strokeWidth={2} strokeLinejoin="round" />}
          {points.map((p, i) => (
            <circle key={p.month} cx={cx(i)} cy={y(p.result)} r={hover === i ? 5.5 : 4} fill={RES} stroke="#fff" strokeWidth={2} />
          ))}
          {/* Obszary najechania szersze niż słupki */}
          {points.map((p, i) => (
            <rect key={p.month} x={cx(i) - step / 2} y={0} width={step} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
          ))}
        </svg>
        {h && hover != null && (
          <Tooltip x={cx(hover)} width={W}>
            <strong>{monthLabel(h.month)}</strong>
            <span><i style={{ background: REV }} />Przychody<b>{fmtPLN(h.revenue)}</b></span>
            <span><i style={{ background: COST }} />Koszty<b>{fmtPLN(h.cost)}</b></span>
            <span><i style={{ background: RES, borderRadius: 99 }} />Wynik<b className={h.result < 0 ? 'neg' : ''}>{fmtPLN(h.result)}</b></span>
            <span className="p-tip-foot">Rentowność<b>{fmtPct(h.margin)}</b></span>
          </Tooltip>
        )}
      </div>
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
                  <td>{monthLabel(p.month)}</td>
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

/** Rentowność działów w % (linie, jedna oś w procentach). */
export function DeptMarginChart({ months, depts }: { months: string[]; depts: DeptTrend[] }) {
  const [ref, W] = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  const H = 240
  const pad = { l: 52, r: 12, t: 14, b: 30 }
  const vals = depts.flatMap((d) => d.margins.filter((m): m is number => m != null))
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(10, ...vals))
  const lo = ticks[0]
  const hi = ticks[ticks.length - 1]
  const plotW = W - pad.l - pad.r
  const plotH = H - pad.t - pad.b
  const y = (v: number) => pad.t + plotH * (1 - (v - lo) / (hi - lo))
  const step = plotW / Math.max(months.length, 1)
  const cx = (i: number) => pad.l + step * i + step / 2
  const path = (ms: (number | null)[]) => {
    let d = ''
    let pen = false
    ms.forEach((m, i) => {
      if (m == null) {
        pen = false
        return
      }
      d += `${pen ? 'L' : 'M'}${cx(i)},${y(m)} `
      pen = true
    })
    return d
  }
  return (
    <figure style={{ margin: 0 }}>
      <div className="p-legend" style={{ marginTop: 0, marginBottom: 8 }}>
        {depts.map((d, i) => (
          <span key={d.key}><i style={{ background: DEPT_COLORS[i % DEPT_COLORS.length], borderRadius: 99 }} />{d.name}</span>
        ))}
      </div>
      <div ref={ref} style={{ position: 'relative' }} onMouseLeave={() => setHover(null)}>
        <svg width={W} height={H} className="p-chart" role="img" aria-label="Rentowność działów w procentach w kolejnych miesiącach.">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#9ca3af' : '#eef0f3'} />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6b7280">{`${t.toLocaleString('pl-PL')}%`}</text>
            </g>
          ))}
          {hover != null && <line x1={cx(hover)} x2={cx(hover)} y1={pad.t} y2={pad.t + plotH} stroke="#9ca3af" strokeDasharray="3 3" />}
          {months.map((m, i) => (step >= 44 || (months.length - 1 - i) % 2 === 0) && (
            <text key={m} x={cx(i)} y={H - 10} textAnchor="middle" fontSize="11" fill={hover === i ? '#111827' : '#6b7280'} fontWeight={hover === i ? 600 : 400}>{monthShort(m)}</text>
          ))}
          {depts.map((d, di) => (
            <g key={d.key}>
              <path d={path(d.margins)} fill="none" stroke={DEPT_COLORS[di % DEPT_COLORS.length]} strokeWidth={2} strokeLinejoin="round" />
              {d.margins.map((m, i) => (m == null ? null : (
                <circle key={i} cx={cx(i)} cy={y(m)} r={hover === i ? 5 : 3.5} fill={DEPT_COLORS[di % DEPT_COLORS.length]} stroke="#fff" strokeWidth={2} />
              )))}
            </g>
          ))}
          {months.map((m, i) => (
            <rect key={m} x={cx(i) - step / 2} y={0} width={step} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
          ))}
        </svg>
        {hover != null && (
          <Tooltip x={cx(hover)} width={W}>
            <strong>{monthLabel(months[hover])}</strong>
            {depts.map((d, di) => (
              <span key={d.key}><i style={{ background: DEPT_COLORS[di % DEPT_COLORS.length], borderRadius: 99 }} />{d.name}<b className={(d.margins[hover] ?? 0) < 0 ? 'neg' : ''}>{fmtPct(d.margins[hover])}</b></span>
            ))}
          </Tooltip>
        )}
      </div>
    </figure>
  )
}
