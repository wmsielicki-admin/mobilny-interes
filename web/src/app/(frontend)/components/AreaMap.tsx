'use client'

import 'leaflet/dist/leaflet.css'
import type { LayerGroup, Map as LeafletMap } from 'leaflet'
import { useEffect, useRef, useState } from 'react'

import type { AreaResult } from '@/lib/area/service'
import { areaDict } from '@/lib/i18nArea'

/** Kolory sprawdzone pod kątem rozróżnialności (także dla daltonistów) i kontrastu z mapą. */
export const DIRECT = '#D9601A'
export const OTHER = '#1478B5'
const NAVY = '#0B2F4A'
const LEVELS = ['#9FD8CD', '#4DB8A5', '#0B8C77', '#075447']

type Props = { area: AreaResult; locale: 'pl' | 'en'; view: 'places' | 'density'; type: string }

/** Mapa Leaflet. Biblioteka ładuje się dopiero, gdy ktoś otworzy zakładkę. */
export function AreaMap({ area, locale, view, type }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [ctx, setCtx] = useState<{ L: typeof import('leaflet'); map: LeafletMap; layer: LayerGroup } | null>(null)

  useEffect(() => {
    let map: LeafletMap | undefined
    let gone = false
    void import('leaflet').then((mod) => {
      const L = mod.default
      if (gone || !box.current) return
      const t = areaDict(locale)
      const c: [number, number] = [area.centre.lat, area.centre.lng]
      map = L.map(box.current, { minZoom: 9, maxZoom: 18, scrollWheelZoom: false, attributionControl: true, zoomSnap: 0.5 })
      map.attributionControl.setPrefix(false)
      map.fitBounds(L.latLng(c).toBounds(area.radius * 2))
      map.setMaxBounds(L.latLng(c).toBounds(area.radius * 5))
      L.tileLayer(area.tiles, { minZoom: 9, maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map)
      if (area.stats) L.circle(c, { radius: area.radius, color: NAVY, weight: 1.5, dashArray: '6 6', fill: false, interactive: false }).addTo(map)
      if (area.precision === 'area') L.circle(c, { radius: area.blur, color: NAVY, weight: 2, fillColor: NAVY, fillOpacity: 0.12, interactive: false }).addTo(map)
      else if (area.precision === 'exact') L.circleMarker(c, { radius: 10, color: '#fff', weight: 3, fillColor: NAVY, fillOpacity: 1 }).bindTooltip(t.legend.exact).addTo(map)
      // Na telefonie jeden palec przewija stronę, a mapę przesuwa się dwoma lub przyciskami
      if (L.Browser.mobile) map.dragging.disable()
      setCtx({ L, map, layer: L.layerGroup().addTo(map) })
    })
    return () => {
      gone = true
      map?.remove()
    }
  }, [area, locale])

  useEffect(() => {
    if (!ctx) return
    const { L, layer } = ctx
    const t = areaDict(locale)
    layer.clearLayers()
    if (view === 'density') {
      for (const c of area.stats?.cells ?? []) {
        L.rectangle([[c.south, c.west], [c.north, c.east]], { color: '#fff', weight: 1, fillColor: LEVELS[c.level - 1], fillOpacity: 0.65 }).bindTooltip(t.cell(c.count)).addTo(layer)
      }
      return
    }
    // Najbliżsi rywale na wierzchu
    for (const p of [...area.pois].sort((a, b) => Number(a.direct) - Number(b.direct))) {
      if (type && p.type !== type) continue
      // Nazwy z OpenStreetMap może wpisać każdy: wstawiamy je jako tekst, nigdy jako HTML
      const tip = document.createElement('div')
      const name = document.createElement('strong')
      name.textContent = p.name || t.unnamed
      const what = document.createElement('div')
      what.textContent = [area.labels[p.type], ...p.cuisines.map((c) => area.labels[c])].filter(Boolean).join(', ')
      tip.append(name, what)
      L.circleMarker([p.lat, p.lng], { radius: p.direct ? 8 : 5.5, color: '#fff', weight: p.direct ? 2 : 1.5, fillColor: p.direct ? DIRECT : OTHER, fillOpacity: 0.95 }).bindTooltip(tip).addTo(layer)
    }
  }, [ctx, area, locale, view, type])

  return <div ref={box} className="area-map" role="region" aria-label={areaDict(locale).mapLabel} />
}
