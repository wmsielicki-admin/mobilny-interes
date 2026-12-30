import { createHash, createHmac } from 'crypto'
import type { Payload } from 'payload'

import { analyse, radiusFor, shift, type LatLng, type Place, type Poi, type Stats } from './analysis'
import { cuisineLabel, marketById, resolveScope, typeLabel, type Scope } from './catalog'
import { fetchArea, geocode, type GeoResult } from './osm'
import { tileToken } from './token'

/** Zmień, gdy zmienia się sposób pobierania lub słownik: stare wpisy policzą się od nowa. */
const VERSION = 1
const TTL_MS = 30 * 24 * 3600 * 1000
/** Po nieudanym pobraniu nie męczymy serwerów OpenStreetMap przez 2 minuty. */
const RETRY_MS = 2 * 60 * 1000

/** Dane zapisywane w bazie. */
type Snapshot = {
  /** Punkt pokazywany publicznie: przybliżony, chyba że sprzedający zgodził się na dokładny. */
  centre: LatLng
  /** area = okolica firmy, exact = dokładny adres, city = środek miasta (brak adresu), region = sam region */
  precision: 'area' | 'exact' | 'city' | 'region'
  /** Promień koła, w którym leży firma (m); tylko dla 'area'. */
  blur: number
  radius: number
  population: number | null
  pois: Poi[]
  places: Place[]
}

type Source = {
  id: number
  title?: string | null
  city?: string | null
  country: string
  industry?: string | null
  address?: string | null
  locationVisibility?: string | null
  businessKind?: string | null
  cuisine?: string | null
}

export type AreaResult = {
  status: 'ready'
  centre: LatLng
  precision: Snapshot['precision']
  blur: number
  radius: number
  /** Podstawa doboru zasięgu */
  areaSize: 'big' | 'medium' | 'small'
  population: number | null
  market: string | null
  focus: string | null
  stats: Stats | null
  pois: { lat: number; lng: number; name: string; type: string; cuisines: string[]; direct: boolean }[]
  labels: Record<string, string>
  tiles: string
  updatedAt: string
}
export type AreaResponse = AreaResult | { status: 'pending' } | { status: 'unavailable' }

/**
 * Przesunięcie dla prywatności: firma jest gdzieś w kole, ale nie w jego środku. Kierunek i odległość
 * wynikają z numeru ogłoszenia i tajnego klucza, więc są stałe (nie da się ich uśrednić) i nie do odgadnięcia.
 */
export function publicPoint(exact: LatLng, listingId: number, blur: number, secret: string): LatLng {
  const h = createHmac('sha256', secret).update(`area-blur:${listingId}`).digest()
  const angle = (h.readUInt32BE(0) / 2 ** 32) * 2 * Math.PI
  const share = 0.4 + (h.readUInt32BE(4) / 2 ** 32) * 0.5
  return shift(exact, blur * share, angle)
}

const inputKey = (l: Source, scope: Scope) =>
  createHash('sha256').update(JSON.stringify([VERSION, l.city, l.country, addressToSend(l) ?? '', l.locationVisibility ?? '', scope.market?.id ?? ''])).digest('hex').slice(0, 32)

const wantsExact = (l: Source) => l.locationVisibility === 'exact'
/**
 * Publiczne serwery OpenStreetMap zabraniają wysyłania danych osobowych i poufnych, więc adres wysyłamy
 * tylko wtedy, gdy sprzedający zgodził się go pokazać. Bez zgody liczymy od środka miejscowości lub dzielnicy.
 * OSM_PRIVATE_GEOCODER=true: tylko dla własnego serwera lub dostawcy z umową powierzenia; wtedy poufny adres
 * daje przybliżone koło na mapie.
 */
const addressToSend = (l: Source) => (wantsExact(l) || process.env.OSM_PRIVATE_GEOCODER === 'true' ? l.address : null)

async function build(l: Source, scope: Scope, secret: string): Promise<Snapshot> {
  const geo: GeoResult | null = l.city ? await geocode(l.city, l.country, addressToSend(l)) : null
  if (!geo) throw new Error(`Location not found: listing ${l.id}`)
  const wanted = radiusFor(geo.population, geo.placeType)
  const blur = geo.precision === 'address' && !wantsExact(l) ? (wanted > 3000 ? 1000 : 400) : 0
  // Wszystko poniżej liczymy od punktu publicznego. Odległości od prawdziwego adresu zdradziłyby go.
  const centre = blur ? publicPoint(geo, l.id, blur, secret) : { lat: geo.lat, lng: geo.lng }
  const precision = geo.precision === 'address' ? (blur ? 'area' : 'exact') : geo.precision
  const base = { centre, precision, blur, population: geo.population } as const
  if (!scope.market || precision === 'region') return { ...base, radius: wanted, pois: [], places: [] }
  return { ...base, ...(await fetchArea(centre, wanted, scope.market, l.country)) }
}

const running = new Map<number, Promise<void>>()
const failedAt = new Map<string, number>()

const readRow = async (payload: Payload, id: number) =>
  (await payload.find({ collection: 'area-analyses', where: { listingId: { equals: id } }, limit: 1, depth: 0, pagination: false, overrideAccess: true })).docs[0]

function refresh(payload: Payload, l: Source, scope: Scope, key: string): Promise<void> {
  const active = running.get(l.id)
  if (active) return active
  const p = (async () => {
    try {
      const data = await build(l, scope, payload.secret)
      const row = { listingId: l.id, inputKey: key, data: data as never, fetchedAt: new Date().toISOString() }
      const existing = await readRow(payload, l.id)
      if (existing) await payload.update({ collection: 'area-analyses', id: existing.id, data: row, overrideAccess: true })
      else await payload.create({ collection: 'area-analyses', data: row, overrideAccess: true })
      failedAt.delete(key)
    } catch (err) {
      failedAt.set(key, Date.now())
      if (failedAt.size > 1000) failedAt.delete(failedAt.keys().next().value!)
      payload.logger.warn({ err: err instanceof Error ? err.message : String(err), listing: l.id }, 'Area analysis failed')
    } finally {
      running.delete(l.id)
    }
  })()
  running.set(l.id, p)
  return p
}

/**
 * Analiza okolicy ogłoszenia. Wywołujący musi wcześniej sprawdzić, że gość może to ogłoszenie zobaczyć.
 * Brak danych: pobiera i czeka najwyżej `waitMs`, potem oddaje 'pending' (przeglądarka zapyta ponownie).
 * Dane starsze niż 30 dni oddaje od razu i odświeża w tle.
 */
export async function getArea(payload: Payload, listingId: number, locale: 'pl' | 'en', waitMs = 8000): Promise<AreaResponse> {
  const doc = (await payload.findByID({
    collection: 'listings', id: listingId, locale: 'pl', depth: 0, overrideAccess: true,
    select: { title: true, city: true, country: true, industry: true, address: true, locationVisibility: true, businessKind: true, cuisine: true },
  })) as Source
  const l = { ...doc, id: listingId }
  const scope = resolveScope(l)
  const key = inputKey(l, scope)
  const fresh = async () => {
    const row = await readRow(payload, listingId)
    return row?.inputKey === key ? row : undefined
  }

  let row = await fresh()
  const mayFetch = Date.now() - (failedAt.get(key) ?? 0) > RETRY_MS
  if (!row) {
    if (!mayFetch && !running.has(listingId)) return { status: 'unavailable' }
    let timer: ReturnType<typeof setTimeout> | undefined
    const done = await Promise.race([
      refresh(payload, l, scope, key).then(() => true),
      new Promise<false>((r) => { timer = setTimeout(() => r(false), waitMs) }),
    ])
    clearTimeout(timer)
    if (!done) return { status: 'pending' }
    row = await fresh()
    // Brak wpisu bez błędu: trwało pobieranie dla poprzedniej wersji ogłoszenia, zapytaj ponownie
    if (!row) return { status: failedAt.has(key) ? 'unavailable' : 'pending' }
  } else if (mayFetch && Date.now() - new Date(row.fetchedAt).getTime() > TTL_MS) void refresh(payload, l, scope, key)

  return present(row.data as unknown as Snapshot, scope, locale, row.fetchedAt, payload.secret)
}

export function present(s: Snapshot, scope: Scope, locale: 'pl' | 'en', fetchedAt: string, secret: string): AreaResult {
  const market = marketById(scope.market?.id)
  const stats = market && s.precision !== 'region' ? analyse(s.pois, s.places, s.centre, s.radius, scope) : null
  const labels: Record<string, string> = { other: locale === 'pl' ? 'Inna' : 'Other' }
  for (const p of s.pois) {
    labels[p.type] = typeLabel(p.type, locale)
    for (const c of p.cuisines) if (c !== 'other') labels[c] = cuisineLabel(c, locale)
  }
  const wanted = radiusFor(s.population, null)
  return {
    status: 'ready',
    centre: s.centre,
    precision: s.precision,
    blur: s.blur,
    radius: s.radius,
    areaSize: s.population == null ? (s.radius <= 1000 ? 'big' : s.radius <= 3000 ? 'medium' : 'small') : wanted === 1000 ? 'big' : wanted === 3000 ? 'medium' : 'small',
    population: s.population,
    market: market?.label[locale] ?? null,
    focus: scope.cuisine ? cuisineLabel(scope.cuisine, locale) : scope.kind ? typeLabel(scope.kind, locale) : null,
    stats,
    pois: s.pois.map((p) => ({ lat: p.lat, lng: p.lng, name: p.name, type: p.type, cuisines: p.cuisines, direct: scope.cuisine ? p.cuisines.includes(scope.cuisine) : p.type === scope.kind })),
    labels,
    tiles: `/map-tiles/${tileToken(s.centre, s.radius, secret)}/{z}/{x}/{y}.png`,
    updatedAt: fetchedAt,
  }
}
