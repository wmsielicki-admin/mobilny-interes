import type { Scope } from './catalog'

/**
 * Statystyki okolicy. Czyste funkcje: punkty z OpenStreetMap wchodzą, liczby wychodzą.
 * W bazie trzymamy surowe punkty, więc nowe wskaźniki można dodawać tutaj bez ponownego pobierania danych.
 */
export type LatLng = { lat: number; lng: number }
export type Poi = LatLng & { id: string; name: string; type: string; cuisines: string[] }
export type Place = LatLng & { name: string }

/** Populacja miasta decyduje o zasięgu: duże miasto 1 km, średnie 3 km, małe miejscowości 10 km. */
export function radiusFor(population: number | null, placeType: string | null): number {
  if (population != null && population > 0) return population >= 100_000 ? 1000 : population >= 20_000 ? 3000 : 10_000
  // Dzielnica (np. „Kraków, Kazimierz”) to część miasta, więc zasięg jak w mieście
  if (placeType && ['city', 'suburb', 'quarter', 'neighbourhood', 'city_district', 'borough'].includes(placeType)) return 1000
  if (placeType === 'town') return 3000
  return 10_000
}

const RAD = Math.PI / 180
const M_PER_DEG = 111_320

export function distance(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * RAD
  const dLng = (b.lng - a.lng) * RAD
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Punkt przesunięty o podaną odległość (m) w kierunku kąta (rad). */
export const shift = (p: LatLng, meters: number, angle: number): LatLng => ({
  lat: p.lat + (meters * Math.cos(angle)) / M_PER_DEG,
  lng: p.lng + (meters * Math.sin(angle)) / (M_PER_DEG * Math.cos(p.lat * RAD)),
})

export type Cell = { south: number; west: number; north: number; east: number; count: number; level: 1 | 2 | 3 | 4 }
export type Count = { id: string; count: number }
export type Stats = {
  total: number
  /** Najbliżsi rywale: ta sama kuchnia albo ten sam rodzaj działalności. null = nie znamy rodzaju. */
  direct: number | null
  directBy: 'cuisine' | 'kind' | null
  nearestDirect: number | null
  perKm2: number
  types: Count[]
  cuisines: Count[]
  /** Ile restauracji i barów szybkiej obsługi ma w OSM podaną kuchnię. */
  cuisineKnown: number
  cuisineBase: number
  districts: (Count & { direct: number })[]
  rings: { from: number; to: number; count: number }[]
  /** Zagęszczenie w wewnętrznej połowie zasięgu do zagęszczenia dalej; null, gdy za mało punktów. */
  centreRatio: number | null
  cells: Cell[]
}

const tally = (ids: string[]): Count[] => {
  const m = new Map<string, number>()
  for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1)
  return [...m].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
}

export function isDirect(p: Poi, scope: Scope): boolean {
  if (scope.cuisine) return p.cuisines.includes(scope.cuisine)
  return scope.kind !== null && p.type === scope.kind
}

export function analyse(pois: Poi[], places: Place[], centre: LatLng, radius: number, scope: Scope): Stats {
  const withDist = pois.map((p) => ({ p, d: distance(centre, p) })).filter((x) => x.d <= radius)
  const inside = withDist.map((x) => x.p)
  const directBy = scope.cuisine ? 'cuisine' : scope.kind ? 'kind' : null
  const direct = withDist.filter((x) => isDirect(x.p, scope))

  const food = inside.filter((p) => p.type === 'restaurant' || p.type === 'fast_food')

  // Część miasta = najbliższy punkt dzielnicy/osiedla w OSM (granice dzielnic nie wszędzie istnieją)
  const byPlace = new Map<string, { count: number; direct: number }>()
  if (places.length > 1) {
    for (const p of inside) {
      let best = places[0]
      let bestD = Infinity
      for (const q of places) {
        const d = distance(p, q)
        if (d < bestD) [best, bestD] = [q, d]
      }
      const row = byPlace.get(best.name) ?? { count: 0, direct: 0 }
      row.count++
      if (isDirect(p, scope)) row.direct++
      byPlace.set(best.name, row)
    }
  }

  const steps = [0, 0.25, 0.5, 0.75, 1].map((s) => s * radius)
  const rings = steps.slice(1).map((to, i) => ({
    from: steps[i],
    to,
    count: withDist.filter((x) => (i === 0 ? x.d >= 0 : x.d > steps[i]) && x.d <= to).length,
  }))
  // Wewnętrzne koło o połowie promienia ma 1/4 powierzchni, pierścień dalej 3/4
  const inner = rings[0].count + rings[1].count
  const outer = rings[2].count + rings[3].count
  const centreRatio = inside.length >= 20 && outer > 0 ? inner / (outer / 3) : null

  return {
    total: inside.length,
    direct: directBy ? direct.length : null,
    directBy,
    nearestDirect: direct.length ? Math.min(...direct.map((x) => x.d)) : null,
    perKm2: inside.length / (Math.PI * (radius / 1000) ** 2),
    types: tally(inside.map((p) => p.type)),
    cuisines: tally(food.flatMap((p) => p.cuisines)),
    cuisineKnown: food.filter((p) => p.cuisines.length).length,
    cuisineBase: food.length,
    districts: [...byPlace].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id)),
    rings,
    centreRatio,
    cells: grid(inside, centre, radius),
  }
}

/** Siatka zagęszczenia: 10 × 10 pól na cały zasięg, poziom 1–4 względem najgęstszego pola. */
function grid(pois: Poi[], c: LatLng, radius: number): Cell[] {
  const size = radius / 5
  const dLat = size / M_PER_DEG
  const dLng = size / (M_PER_DEG * Math.cos(c.lat * RAD))
  const counts = new Map<string, number>()
  for (const p of pois) {
    const key = `${Math.floor((p.lat - c.lat) / dLat)}:${Math.floor((p.lng - c.lng) / dLng)}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const max = Math.max(1, ...counts.values())
  return [...counts].map(([key, count]) => {
    const [y, x] = key.split(':').map(Number)
    return {
      south: c.lat + y * dLat, north: c.lat + (y + 1) * dLat, west: c.lng + x * dLng, east: c.lng + (x + 1) * dLng,
      count, level: Math.max(1, Math.ceil((count / max) * 4)) as Cell['level'],
    }
  })
}
