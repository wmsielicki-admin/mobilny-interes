'use client'

import { Loader2, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { AreaResponse, AreaResult } from '@/lib/area/service'
import { distance } from '@/lib/area/analysis'
import { href, intlLocale, type Locale } from '@/lib/i18n'
import { areaDict } from '@/lib/i18nArea'
import { AreaMap } from './AreaMap'

type Text = ReturnType<typeof areaDict>
const POLL_MS = 4000
const MAX_POLLS = 30

/** Zakładka „Mapa i konkurencja”. Dane pobiera dopiero, gdy ktoś ją otworzy. */
export function AreaAnalysis({ slug, locale, place, testSite }: { slug: string; locale: Locale; place: string; testSite: boolean }) {
  const t = areaDict(locale)
  const root = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [area, setArea] = useState<AreaResult | 'loading' | 'failed'>('loading')

  useEffect(() => {
    const el = root.current
    if (!el || visible) return
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: '200px' })
    io.observe(el)
    return () => io.disconnect()
  }, [visible])

  useEffect(() => {
    if (!visible) return
    const stop = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const load = async (left: number) => {
      try {
        const res = await fetch(href(locale, `/listings/${slug}/area`), { signal: stop.signal })
        const data = (await res.json()) as AreaResponse
        if (data.status === 'ready') setArea(data)
        else if (data.status === 'pending' && left > 0) timer = setTimeout(() => void load(left - 1), POLL_MS)
        else setArea('failed')
      } catch {
        if (!stop.signal.aborted) setArea('failed')
      }
    }
    void load(MAX_POLLS)
    return () => {
      stop.abort()
      clearTimeout(timer)
    }
  }, [visible, attempt, slug, locale])

  const retry = useCallback(() => {
    setArea('loading')
    setAttempt((n) => n + 1)
  }, [])

  return (
    <div ref={root} className="area">
      {testSite && <p className="alert">{t.testNote}</p>}
      {area === 'loading' ? (
        <p className="area-wait" role="status"><Loader2 aria-hidden size={18} /> {t.loading}</p>
      ) : area === 'failed' ? (
        <>
          <p className="alert">{t.failed}</p>
          <button type="button" className="button small secondary" onClick={retry}><RotateCcw aria-hidden size={16} /> {t.retry}</button>
        </>
      ) : (
        <Ready area={area} locale={locale} place={place} t={t} />
      )}
    </div>
  )
}

function Ready({ area, locale, place, t }: { area: AreaResult; locale: Locale; place: string; t: Text }) {
  const [view, setView] = useState<'places' | 'density'>('places')
  const [type, setType] = useState('')
  const nf = new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 1 })
  const pct = new Intl.NumberFormat(intlLocale(locale), { style: 'percent', maximumFractionDigits: 0 })
  const dist = (m: number) => (m >= 1000 ? `${nf.format(m / 1000)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`)
  const name = (id: string) => area.labels[id] ?? id
  const s = area.stats
  const from = area.precision === 'city' ? t.from.city(place) : area.precision === 'region' ? t.region : t.from[area.precision]
  const updated = new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'long' }).format(new Date(area.updatedAt))

  const nearest = area.pois
    .map((p) => ({ ...p, d: distance(area.centre, p) }))
    .filter((p) => p.d <= area.radius && (!type || p.type === type))
    .sort((a, b) => Number(b.direct) - Number(a.direct) || a.d - b.d)
    .slice(0, 25)

  return (
    <>
      {s && area.market ? (
        <>
          <h2 className="h3">{t.heading(area.market, dist(area.radius))}</h2>
          <p className="muted">{from} {t.why[area.areaSize]} {area.population ? t.population(nf.format(area.population)) : ''}</p>
          <dl className="area-tiles">
            <div><dt>{t.tiles.total}</dt><dd>{s.total}</dd></div>
            <div><dt>{t.tiles.direct}</dt><dd>{s.direct ?? '–'}</dd><dd className="muted">{area.focus ?? t.tiles.noKind}</dd></div>
            <div><dt>{t.tiles.nearest}</dt><dd>{s.nearestDirect === null ? t.tiles.none : dist(s.nearestDirect)}</dd></div>
            <div><dt>{t.tiles.density}</dt><dd>{nf.format(s.perKm2)}</dd><dd className="muted">{t.tiles.perKm}</dd></div>
          </dl>
        </>
      ) : (
        <p className="muted">{area.precision === 'region' ? t.region : t.noMarket}</p>
      )}

      {s && s.total > 0 && (
        <div className="area-controls">
          <div className="area-switch" role="group" aria-label={t.view}>
            <button type="button" aria-pressed={view === 'places'} onClick={() => setView('places')}>{t.viewPlaces}</button>
            <button type="button" aria-pressed={view === 'density'} onClick={() => setView('density')}>{t.viewDensity}</button>
          </div>
          {view === 'places' && s.types.length > 1 && (
            <label>{t.filter}<select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">{t.all}</option>
              {s.types.map((x) => <option key={x.id} value={x.id}>{name(x.id)}</option>)}
            </select></label>
          )}
        </div>
      )}
      <AreaMap area={area} locale={locale} view={view} type={type} />
      <ul className="area-legend">
        {area.precision === 'area' && <li><i className="ring" /> {t.legend.blur}</li>}
        {area.precision === 'exact' && <li><i className="dot navy" /> {t.legend.exact}</li>}
        {s && <li><i className="dash" /> {t.legend.reach}</li>}
        {s && s.total > 0 && view === 'places' && (
          <>
            {area.focus && <li><i className="dot direct" /> {t.legend.direct(area.focus)}</li>}
            <li><i className="dot other" /> {t.legend.others}</li>
          </>
        )}
        {s && s.total > 0 && view === 'density' && <li><i className="scale" /> {t.legend.density}</li>}
      </ul>

      {s && (
        <>
          <Insights s={s} area={area} t={t} nf={nf} pct={pct} />
          {s.total > 0 && (
            <div className="area-charts">
              <Bars title={t.typesHead} rows={s.types.map((x) => ({ label: name(x.id), n: x.count }))} t={t} />
              {s.cuisines.length > 0 && <Bars title={t.cuisinesHead} rows={s.cuisines.map((x) => ({ label: name(x.id), n: x.count }))} note={t.cuisinesNote(s.cuisineKnown, s.cuisineBase)} t={t} />}
              {s.districts.length > 1 && <Bars title={t.districtsHead} rows={s.districts.map((x) => ({ label: x.id, n: x.count }))} note={t.districtsNote} t={t} />}
              <Bars title={t.ringsHead} rows={s.rings.map((x) => ({ label: `${x.from === 0 ? '0' : dist(x.from)}–${dist(x.to)}`, n: x.count }))} t={t} />
            </div>
          )}
          {nearest.length > 0 && (
            <details className="area-list">
              <summary>{t.listHead(nearest.length)}</summary>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th scope="col">{t.colName}</th><th scope="col">{t.colType}</th><th scope="col">{t.colDistance}</th></tr></thead>
                  <tbody>
                    {nearest.map((p, i) => (
                      <tr key={i}><th scope="row">{p.name || t.unnamed}</th><td>{[name(p.type), ...p.cuisines.map(name)].join(', ')}</td><td>{dist(p.d)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          {s.total > 0 && <p className="muted">{t.selfNote}</p>}
        </>
      )}
      <p className="muted">
        {t.source(updated)}{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">{t.licence}</a>{' · '}
        <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">{t.fixMap}</a>
      </p>
    </>
  )
}

/** Wnioski tylko z policzonych danych, bez ocen typu „dobra lokalizacja”. */
function Insights({ s, area, t, nf, pct }: { s: NonNullable<AreaResult['stats']>; area: AreaResult; t: Text; nf: Intl.NumberFormat; pct: Intl.NumberFormat }) {
  const lines: string[] = []
  if (s.total === 0) lines.push(t.insight.empty)
  else {
    if (area.focus && s.direct !== null) lines.push(s.direct === 0 ? t.insight.noDirect(area.focus, s.directBy === 'cuisine' ? s.cuisineBase - s.cuisineKnown : 0) : t.insight.direct(s.direct, pct.format(s.direct / s.total), area.focus))
    const top = s.cuisines.find((c) => c.id !== 'other')
    if (top && top.count > 1) lines.push(t.insight.topCuisine(area.labels[top.id], top.count))
    const d = s.districts[0]
    if (s.districts.length > 1 && s.total >= 10) lines.push(t.insight.topDistrict(d.id, pct.format(d.count / s.total)))
    if (s.centreRatio !== null && s.centreRatio >= 1.5) lines.push(t.insight.centreDense(nf.format(s.centreRatio)))
    else if (s.centreRatio !== null && s.centreRatio > 0 && s.centreRatio <= 1 / 1.5) lines.push(t.insight.centreSparse(nf.format(1 / s.centreRatio)))
  }
  if (!lines.length) return null
  return (
    <section className="area-insights">
      <h3 className="h3">{t.insightsHead}</h3>
      <ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    </section>
  )
}

const MAX_ROWS = 8

function Bars({ title, rows, note, t }: { title: string; rows: { label: string; n: number }[]; note?: string; t: Text }) {
  const shown = rows.slice(0, MAX_ROWS)
  const rest = rows.slice(MAX_ROWS).reduce((a, r) => a + r.n, 0)
  const max = Math.max(1, ...shown.map((r) => r.n))
  return (
    <section className="area-bars">
      <h3 className="h3">{title}</h3>
      <ul>
        {shown.map((r) => (
          <li key={r.label}>
            <span>{r.label}</span><strong>{r.n}</strong>
            <span className="track" aria-hidden><span style={{ width: `${(r.n / max) * 100}%` }} /></span>
          </li>
        ))}
      </ul>
      {rest > 0 && <p className="muted">{t.more(rest)}</p>}
      {note && <p className="muted">{note}</p>}
    </section>
  )
}
