import { classify, cuisinesOf, marketFilters, type Market } from './catalog'
import { distance, type LatLng, type Place, type Poi } from './analysis'

/**
 * Pobieranie danych z OpenStreetMap: Nominatim (adres → punkt) i Overpass (obiekty w okolicy).
 * To darmowe serwery społeczności z limitami, dlatego wynik zapisujemy w bazie (service.ts),
 * a Nominatim pytamy najwyżej raz na sekundę. Adresy można zmienić zmiennymi środowiskowymi,
 * np. na własny serwer albo płatnego dostawcę, gdy ruch urośnie.
 */
const nominatimUrl = () => (process.env.OSM_NOMINATIM_URL || 'https://nominatim.openstreetmap.org').replace(/\/$/, '')
const overpassUrls = () =>
  (process.env.OSM_OVERPASS_URL || 'https://overpass-api.de/api/interpreter,https://overpass.kumi.systems/api/interpreter').split(',').map((u) => u.trim()).filter(Boolean)
export const tileUrl = (z: number, x: number, y: number) =>
  (process.env.OSM_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png').replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
export const osmUserAgent = () => process.env.OSM_USER_AGENT || 'business-listings-map/1.0'

const POI_LIMIT = 2500
const GEO_GAP_MS = 1100
let geoQueue: Promise<unknown> = Promise.resolve()

type NominatimRow = { lat: string; lon: string; addresstype?: string; type?: string; extratags?: Record<string, string> | null }

function nominatim(q: string, country: string): Promise<NominatimRow[]> {
  const run = async () => {
    const params = new URLSearchParams({ q, countrycodes: country.toLowerCase(), format: 'jsonv2', extratags: '1', limit: '5' })
    const res = await fetch(`${nominatimUrl()}/search?${params}`, { headers: { 'User-Agent': osmUserAgent(), 'Accept-Language': 'pl,en' }, signal: AbortSignal.timeout(10_000), cache: 'no-store' })
    if (!res.ok) throw new Error(`Nominatim ${res.status}`)
    return (await res.json()) as NominatimRow[]
  }
  const p = geoQueue.then(run, run)
  // Następne zapytanie rusza dopiero po odstępie wymaganym przez Nominatim
  geoQueue = p.catch(() => undefined).then(() => new Promise((r) => setTimeout(r, GEO_GAP_MS)))
  return p
}

const SETTLEMENTS = new Set(['city', 'town', 'village', 'hamlet', 'municipality', 'suburb', 'quarter', 'neighbourhood', 'city_district', 'borough', 'district', 'locality', 'isolated_dwelling'])
const kindOf = (r: NominatimRow) => r.addresstype || r.type || ''
const point = (r: NominatimRow): LatLng => ({ lat: Number(r.lat), lng: Number(r.lon) })

export type GeoResult = LatLng & {
  precision: 'address' | 'city' | 'region'
  placeType: string | null
  population: number | null
}

/** Miasto (z liczbą ludności) i, jeśli jest adres, dokładniejszy punkt w tym mieście. null = nie znaleziono. */
export async function geocode(city: string, country: string, address?: string | null): Promise<GeoResult | null> {
  const rows = await nominatim(city, country)
  const place = rows.find((r) => SETTLEMENTS.has(kindOf(r)))
  if (!place) return rows[0] ? { ...point(rows[0]), precision: 'region', placeType: null, population: null } : null
  // Ta sama miejscowość bywa w wynikach dwa razy (granica i punkt); ludność ma tylko jeden wpis
  const centre = point(place)
  const people = rows.filter((r) => SETTLEMENTS.has(kindOf(r)) && distance(point(r), centre) < 20_000).map((r) => Number((r.extratags?.population ?? '').replace(/\D/g, ''))).find((n) => n > 0)
  const base = { placeType: kindOf(place), population: people ?? null }
  if (address?.trim()) {
    const found = (await nominatim(`${address.trim()}, ${city}`, country)).find((r) => !SETTLEMENTS.has(kindOf(r)) && distance(point(r), centre) < 40_000)
    if (found) return { ...point(found), precision: 'address', ...base }
  }
  return { ...centre, precision: 'city', ...base }
}

type Element = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }

async function overpass(query: string): Promise<Element[]> {
  let last: unknown
  for (const url of overpassUrls()) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': osmUserAgent(), 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(35_000),
        cache: 'no-store',
      })
      if (!res.ok) throw new Error(`Overpass ${res.status}`)
      const json = (await res.json()) as { elements?: Element[]; remark?: string }
      // Przy przekroczeniu czasu Overpass zwraca 200 z niepełną listą i uwagą „runtime error”
      if (!json.elements || /error/i.test(json.remark ?? '')) throw new Error(`Overpass: ${json.remark ?? 'no data'}`)
      return json.elements
    } catch (err) {
      last = err
    }
  }
  throw last
}

/** Firmy z danego rynku w zasięgu oraz nazwy dzielnic. Gdy obiektów jest za dużo, zmniejsza zasięg o połowę. */
export async function fetchArea(centre: LatLng, radius: number, market: Market): Promise<{ pois: Poi[]; places: Place[]; radius: number }> {
  const at = `${centre.lat.toFixed(5)},${centre.lng.toFixed(5)}`
  const filters = marketFilters(market).map(([k, v]) => `nwr(around:${radius},${at})["${k}"~"^(${v.join('|')})$"];`).join('')
  const query =
    `[out:json][timeout:30];(${filters});out center ${POI_LIMIT};` +
    `node(around:${Math.round(radius * 1.5)},${at})["place"~"^(borough|suburb|quarter|neighbourhood|town|village|hamlet)$"]["name"];out 300;`
  const elements = await overpass(query)

  const pois = new Map<string, Poi>()
  const places: Place[] = []
  let raw = 0
  for (const e of elements) {
    const lat = e.lat ?? e.center?.lat
    const lng = e.lon ?? e.center?.lon
    if (lat === undefined || lng === undefined || !e.tags) continue
    const type = classify(e.tags, market)
    if (type) {
      raw++
      const name = (e.tags.name ?? e.tags.brand ?? '').slice(0, 120)
      // Ten sam lokal bywa w OSM i jako punkt, i jako budynek
      const dup = name && [...pois.values()].some((p) => p.name === name && p.type === type && distance(p, { lat, lng }) < 40)
      if (!dup) pois.set(`${e.type}/${e.id}`, { id: `${e.type}/${e.id}`, name, type, cuisines: market.cuisines ? cuisinesOf(e.tags) : [], lat, lng })
    } else if (e.tags.place && e.tags.name) places.push({ name: e.tags.name.slice(0, 80), lat, lng })
  }
  if (raw >= POI_LIMIT && radius > 500) return fetchArea(centre, Math.round(radius / 2), market)
  return { pois: [...pois.values()], places, radius }
}
