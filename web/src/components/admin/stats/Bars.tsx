import React from 'react'

type Point = { day: string; value: number }

const dayLabel = (iso: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pl-PL', { ...opts, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))

/**
 * Prosty wykres słupkowy (SVG, bez bibliotek). Jedna seria, więc bez legendy;
 * wartość dnia w podpowiedzi po najechaniu i w tekście dla czytników ekranu.
 */
export default function Bars({ points, label }: { points: Point[]; label: string }) {
  const W = 600
  const H = 120
  const max = Math.max(1, ...points.map((p) => p.value))
  const n = Math.max(1, points.length)
  const slot = W / n
  const gap = n > 40 ? 1 : 2
  const bar = Math.max(1, slot - gap)
  const first = points[0]?.day
  const last = points[points.length - 1]?.day
  const total = points.reduce((s, p) => s + p.value, 0)
  return (
    <figure className="mi-stats-bars">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${label}: razem ${total}, najwięcej ${max} dziennie`}>
        <line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} className="mi-stats-bars__base" />
        {points.map((p, i) => {
          const h = p.value === 0 ? 0 : Math.max(3, (p.value / max) * (H - 6))
          return (
            <g key={p.day} className="mi-stats-bars__slot">
              {/* Pole najechania na cały słupek dnia, większe niż sam znak */}
              <rect x={i * slot} y={0} width={slot} height={H} className="mi-stats-bars__hit">
                <title>{`${dayLabel(p.day, { weekday: 'short', day: 'numeric', month: 'long' })}: ${p.value}`}</title>
              </rect>
              {h > 0 && <rect x={i * slot + gap / 2} y={H - h} width={bar} height={h} rx={Math.min(3, bar / 2)} className="mi-stats-bars__bar" />}
            </g>
          )
        })}
      </svg>
      {first && last && (
        <figcaption className="mi-stats-bars__axis">
          <span>{dayLabel(first, { day: 'numeric', month: 'short' })}</span>
          <span>{total === 0 ? 'brak w tym okresie' : `maks. ${max} / dzień`}</span>
          <span>{dayLabel(last, { day: 'numeric', month: 'short' })}</span>
        </figcaption>
      )}
    </figure>
  )
}
