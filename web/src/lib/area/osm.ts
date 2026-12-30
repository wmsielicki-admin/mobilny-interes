import { classify, cuisinesOf, marketFilters, type Market } from './catalog'
import { distance, type LatLng, type Place, type Poi } from './analysis'

/**
 * Zasady OSM zabraniają nagłówków „no-cache”, a fetch dokłada je sam przy cache: 'no-store' i przy If-None-Match.
 * Razem z cache: 'no-cache' ten nagłówek to wyłącza: bierzemy kopię z pamięci serwera map, a Next nic nie zapisuje.
 */
export const ALLOW_CACHED = { 'Cache-Control': 'max-age=604800' }

/**
 * Pobieranie danych z OpenStreetMap: Nominatim (adres → punkt) i Overpass (obiekty w okolicy).
 * To darmowe serwery społeczności z limitami, dlatego wynik zapisujemy w bazie (service.ts),
 * a Nominatim pytamy najwyżej raz na sekundę. Adresy można zmienić zmiennymi środowiskowymi,
 * np. na własny serwer albo płatnego dostawcę, gdy ruch urośnie.
 */
const nominatimUrl = () => (process.env.OSM_NOMINATIM_URL || 'https://nominatim.openstreetmap.org').replace(/\/$/, '')
/**
 * Serwery Overpass, które dopuszczają zwykłe strony (stan 12.2026, wiki.openstreetmap.org/wiki/Overpass_API).
 * Głównego overpass-api.de nie używamy: jego zasady nie pozwalają na użycie komercyjne.
 * Serwer dresel ma tylko Europę, a poza nią oddałby pustą listę, czyli fałszywy „brak konkurencji”.
 */
const EUROPE = new Set('AD AL AT BA BE BG CH CZ DE DK EE ES FI FR GB GR HR HU IE IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM UA VA XK'.split(' '))
function overpassUrls(country: string, at: LatLng): string[] {
  const own = (process.env.OSM_OVERPASS_URL ?? '').split(',').map((u) => u.trim()).filter(Boolean)
  if (own.length) return own
  const world = 'https://overpass.private.coffee/api/interpreter'
  // Wyspy Kanaryjskie, Madera i Azory leżą poza wycinkiem Europy
  const europe = EUROPE.has(country) && at.lat > 35 && at.lng > -11
  return europe ? ['https://ovp.dresel.systems/api/interpreter', world] : [world]
}
export const tileUrl = (z: number, x: number, y: number) =>
  (process.env.OSM_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png').replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
/**
 * Przedstawiamy się nazwą i adresem strony, bez danych osób. Wymagają tego zasady
 * Nominatim i kafelków OSMF; ogólne nazwy programów są blokowane. Nagłówki widzą tylko te serwery.
 */
const SITE = 'https://mobilny-interes.com'
export const osmHeaders = (): Record<string, string> => ({
  'User-Agent': process.env.OSM_USER_AGENT || `MobilnyInteres/1.0 (+${SITE}/contact)`,
  Referer: `${SITE}/`,
})

const POI_LIMIT = 2500
const GEO_GAP_MS = 1100
/** Zasady Nominatim: nie pytaj drugi raz o to samo. Kilka ofert z jednego miasta = jedno zapytanie. */
const GEO_TTL_MS = 30 * 24 * 3600 * 1000
const geoCache = new Map<string, { rows: NominatimRow[]; until: number }>()
let geoQueue: Promise<unknown> = Promise.resolve()

type NominatimRow = { lat: string; lon: string; addresstype?: string; type?: string; extratags?: Record<string, string> | null }

function nominatim(q: string, country: string): Promise<NominatimRow[]> {
  const cacheKey = `${country}|${q.toLowerCase()}`
  const once = async () => {
    const params = new URLSearchParams({ q, countrycodes: country.toLowerCase(), format: 'jsonv2', extratags: '1', limit: '5' })
    const res = await fetch(`${nominatimUrl()}/search?${params}`, { headers: { ...osmHeaders(), ...ALLOW_CACHED, 'Accept-Language': 'pl,en' }, signal: AbortSignal.timeout(10_000), cache: 'no-cache' })
    if (!res.ok) throw new Error(`Nominatim ${res.status}`)
    const rows = (await res.json()) as NominatimRow[]
    geoCache.set(cacheKey, { rows, until: Date.now() + GEO_TTL_MS })
    if (geoCache.size > 500) geoCache.delete(geoCache.keys().next().value!)
    return rows
  }
  // Pojedynczy błąd sieci nie powinien psuć całej analizy: jedna powtórka po odstępie
  const ask = () => once().catch(async () => {
    await new Promise((r) => setTimeout(r, GEO_GAP_MS))
    return once()
  })
  // Pamięć sprawdzamy dopiero w kolejce, bo poprzednie zapytanie mogło dotyczyć tego samego miasta
  let asked = false
  const run = async () => {
    const hit = geoCache.get(cacheKey)
    if (hit && hit.until > Date.now()) return hit.rows
    asked = true
    return ask()
  }
  const p = geoQueue.then(run, run)
  // Następne zapytanie rusza dopiero po odstępie wymaganym przez Nominatim
  geoQueue = p.catch(() => undefined).then(() => (asked ? new Promise((r) => setTimeout(r, GEO_GAP_MS)) : undefined))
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

/** Zapisy adresu do sprawdzenia: bez „ul.” (Nominatim jej nie zna), a potem sama ulica bez numeru. */
export function addressForms(address?: string | null): string[] {
  const full = (address ?? '').trim().replace(/^ul(\.|ica\s)\s*/i, '').replace(/^al\.\s*/i, 'Aleja ').replace(/^pl\.\s*/i, 'Plac ')
  if (!full) return []
  const street = full.replace(/[\s,]+\d+\s*[a-z]?([/\-–]\s*\d+\s*[a-z]?)?(\s*(m|lok)\.?\s*\d+)?$/i, '').trim()
  return [...new Set([full, street])].filter((s) => s.length > 2)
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
  for (const street of addressForms(address)) {
    const found = (await nominatim(`${street}, ${city}`, country)).find((r) => !SETTLEMENTS.has(kindOf(r)) && distance(point(r), centre) < 40_000)
    if (found) return { ...point(found), precision: 'address', ...base }
  }
  return { ...centre, precision: 'city', ...base }
}

type Element = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }

/** Darmowe serwery Overpass bywają zajęte (504/429): próbujemy w kilku rundach z coraz dłuższą przerwą (10, 20, 30 s). */
const ROUNDS = 4
const pauseMs = () => Number(process.env.OSM_RETRY_PAUSE_MS ?? 10_000)
let overpassQueue: Promise<unknown> = Promise.resolve()

async function ask(url: string, query: string): Promise<Element[]> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { ...osmHeaders(), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ data: query }).toString(),
    signal: AbortSignal.timeout(35_000),
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`${res.status}`)
  const json = (await res.json()) as { elements?: Element[]; remark?: string }
  // Przy przekroczeniu czasu Overpass zwraca 200 z niepełną listą i uwagą „runtime error”
  if (!json.elements || /error/i.test(json.remark ?? '')) throw new Error(json.remark ?? 'no data')
  return json.elements
}

/** Jedno zapytanie naraz: serwery liczą równoległe zapytania z jednego adresu. */
function overpass(query: string, urls: string[]): Promise<Element[]> {
  const run = async () => {
    const errors: string[] = []
    for (let round = 0; round < ROUNDS; round++) {
      if (round) await new Promise((r) => setTimeout(r, pauseMs() * round))
      for (const url of urls) {
        try {
          return await ask(url, query)
        } catch (err) {
          errors.push(`${new URL(url).hostname}: ${err instanceof Error ? err.message : err}`)
        }
      }
    }
    throw new Error(`Overpass: ${errors.slice(-4).join('; ')}`)
  }
  const p = overpassQueue.then(run, run)
  overpassQueue = p.catch(() => undefined)
  return p
}

/** Firmy z danego rynku w zasięgu oraz nazwy dzielnic. Gdy obiektów jest za dużo, zmniejsza zasięg o połowę. */
export async function fetchArea(centre: LatLng, radius: number, market: Market, country: string): Promise<{ pois: Poi[]; places: Place[]; radius: number }> {
  const at = `${centre.lat.toFixed(5)},${centre.lng.toFixed(5)}`
  const filters = marketFilters(market).map(([k, v]) => `nwr(around:${radius},${at})["${k}"~"^(${v.join('|')})$"];`).join('')
  const query =
    `[out:json][timeout:30];(${filters});out center ${POI_LIMIT};` +
    `node(around:${Math.round(radius * 1.5)},${at})["place"~"^(borough|suburb|quarter|neighbourhood|town|village|hamlet)$"]["name"];out 300;`
  const elements = await overpass(query, overpassUrls(country, centre))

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
  if (raw >= POI_LIMIT && radius > 500) return fetchArea(centre, Math.round(radius / 2), market, country)
  return { pois: [...pois.values()], places, radius }
}
