import type { Payload } from 'payload'
import { getPayload } from 'payload'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { analyse, distance, radiusFor, type Poi } from '@/lib/area/analysis'
import { cuisinesOf, detectKind, resolveScope } from '@/lib/area/catalog'
import { addressForms } from '@/lib/area/osm'
import { getArea, publicPoint } from '@/lib/area/service'
import { readTileToken, tileAllowed, tileToken } from '@/lib/area/token'

const CITY = { lat: 38.71, lng: -9.14 }
const HOME = { lat: 38.7139, lng: -9.1334 }

describe('area catalog', () => {
  it('recognises the business and cuisine from the title', () => {
    expect(detectKind('Restauracja hiszpańska w centrum Krakowa')).toEqual({ kind: 'restaurant', cuisine: 'spanish' })
    expect(detectKind('Family-run café with terrace in Lisbon').kind).toBe('cafe')
    expect(detectKind('Serwis i wypożyczalnia rowerów nad Dunajem').kind).toBe('bicycle')
    expect(detectKind('Butikowy pensjonat (8 pokoi)').kind).toBe('guest_house')
    expect(detectKind('Warsztat samochodowy z dwoma stanowiskami').kind).toBe('car_repair')
    expect(detectKind('Barbershop w Gdańsku').kind).toBe('hairdresser')
  })

  it('prefers the chosen kind, falls back to the industry, and skips online businesses', () => {
    expect(resolveScope({ title: 'Kawiarnia', industry: 'hospitality', businessKind: 'bar' })).toMatchObject({ kind: 'bar', market: { id: 'gastro' } })
    expect(resolveScope({ title: 'Firma z tradycją', industry: 'retail' })).toMatchObject({ kind: null, market: { id: 'retail' } })
    expect(resolveScope({ title: 'Sklep online z kawą', industry: 'it' }).market).toBeNull()
    expect(cuisinesOf({ cuisine: 'tapas;spanish;coffee_shop;martian' })).toEqual(['spanish', 'other'])
  })
})

describe('street addresses', () => {
  it('drops prefixes and tries the street without the number', () => {
    expect(addressForms('ul. Szewska 10')).toEqual(['Szewska 10', 'Szewska'])
    expect(addressForms('Rua Augusta 24')).toEqual(['Rua Augusta 24', 'Rua Augusta'])
    expect(addressForms('al. Jana Pawła II 12/4')).toEqual(['Aleja Jana Pawła II 12/4', 'Aleja Jana Pawła II'])
    expect(addressForms('  ')).toEqual([])
  })
})

describe('area statistics', () => {
  it('uses 1 km in big cities and 10 km in small towns', () => {
    expect([radiusFor(545_000, 'city'), radiusFor(43_000, 'town'), radiusFor(4_000, 'village'), radiusFor(null, 'city'), radiusFor(null, 'hamlet')]).toEqual([1000, 3000, 10_000, 1000, 10_000])
  })

  it('counts places, rivals, districts, rings and density cells', () => {
    const at = (north: number, id: string, cuisines: string[], type = 'restaurant'): Poi => ({ id, name: id, type, cuisines, lat: CITY.lat + north / 111_320, lng: CITY.lng })
    const pois = [at(100, 'a', ['spanish']), at(-300, 'b', ['italian']), at(600, 'c', ['spanish', 'seafood']), at(900, 'd', [], 'cafe'), at(1500, 'far', ['spanish'])]
    const places = [{ name: 'Baixa', ...CITY }, { name: 'Graça', lat: CITY.lat + 900 / 111_320, lng: CITY.lng }]
    const s = analyse(pois, places, CITY, 1000, resolveScope({ title: 'Restauracja hiszpańska' }))
    expect(s).toMatchObject({ total: 4, direct: 2, directBy: 'cuisine', cuisineKnown: 3, cuisineBase: 3, centreRatio: null })
    expect(s.nearestDirect).toBeCloseTo(100, -1)
    expect(s.cuisines[0]).toEqual({ id: 'spanish', count: 2 })
    expect(s.districts).toEqual([{ id: 'Baixa', count: 2, direct: 1 }, { id: 'Graça', count: 2, direct: 1 }])
    expect(s.rings.map((r) => r.count)).toEqual([1, 1, 1, 1])
    expect(s.cells.reduce((a, c) => a + c.count, 0)).toBe(4)
  })
})

describe('map tiles', () => {
  it('serves only signed tiles near the listing', () => {
    const token = tileToken(CITY, 1000, 'secret')
    const area = readTileToken(token, 'secret')!
    expect(distance(area, CITY)).toBeLessThan(10)
    expect(readTileToken(token, 'other')).toBeNull()
    expect(readTileToken(token.replace('38.7', '48.7'), 'secret')).toBeNull()
    const tile = (z: number, p: typeof CITY) => {
      const r = (p.lat * Math.PI) / 180
      return [z, Math.floor(((p.lng + 180) / 360) * 2 ** z), Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * 2 ** z)] as const
    }
    expect(tileAllowed(...tile(15, CITY), area)).toBe(true)
    expect(tileAllowed(...tile(15, { lat: 52.23, lng: 21.01 }), area)).toBe(false)
    expect(tileAllowed(3, 3, 3, area)).toBe(false)
  })
})

describe('area of a listing', () => {
  let payload: Payload
  let listingId: number
  const calls: string[] = []

  /** Udawany OpenStreetMap: testy nie wychodzą do internetu. */
  const fakeOsm = (ok = true) =>
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      calls.push(url + String(init?.body ?? ''))
      if (!ok) return new Response('busy', { status: 429 })
      if (url.includes('/search')) {
        const q = new URL(url).searchParams.get('q')!
        return Response.json(q.startsWith('Rua') ? [{ lat: String(HOME.lat), lon: String(HOME.lng), addresstype: 'building' }] : [{ lat: String(CITY.lat), lon: String(CITY.lng), addresstype: 'city', extratags: { population: '545796' } }])
      }
      return Response.json({
        elements: [
          { type: 'node', id: 1, lat: HOME.lat, lon: HOME.lng, tags: { amenity: 'restaurant', cuisine: 'tapas', name: 'Uno' } },
          { type: 'way', id: 2, center: { lat: HOME.lat, lon: HOME.lng }, tags: { amenity: 'restaurant', cuisine: 'tapas', name: 'Uno' } },
          { type: 'node', id: 3, lat: HOME.lat + 0.001, lon: HOME.lng, tags: { amenity: 'cafe', name: '<b>Dos</b>' } },
          { type: 'node', id: 4, lat: HOME.lat, lon: HOME.lng, tags: { place: 'quarter', name: 'Alfama' } },
        ],
      })
    })

  beforeAll(async () => {
    process.env.OSM_RETRY_PAUSE_MS = '0'
    process.env.OSM_PRIVATE_GEOCODER = 'true'
    payload = await getPayload({ config })
    const l = await payload.create({
      collection: 'listings', context: { trusted: true },
      data: { title: 'Restauracja hiszpańska na sprzedaż', industry: 'hospitality', country: 'PT', city: 'Lizbona', address: 'Rua Augusta 24', status: 'published' },
    })
    listingId = l.id
  })
  afterEach(() => vi.restoreAllMocks())
  afterAll(async () => {
    delete process.env.OSM_PRIVATE_GEOCODER
    await payload.delete({ collection: 'listings', where: { id: { exists: true } }, overrideAccess: true })
  })

  it('analyses the area without revealing the address', async () => {
    fakeOsm()
    const a = await getArea(payload, listingId, 'pl')
    if (a.status !== 'ready') throw new Error(a.status)
    expect(a).toMatchObject({ precision: 'area', radius: 1000, areaSize: 'big', market: 'Gastronomia', focus: 'Hiszpańska', stats: { total: 2, direct: 1 } })
    // Środek jest przesunięty, ale firma leży w kole
    const off = distance(a.centre, HOME)
    expect(off).toBeGreaterThan(100)
    expect(off).toBeLessThan(a.blur)
    expect(JSON.stringify(a)).not.toContain('Augusta')
    // Przybliżony punkt idzie też do Overpass, a dokładny nie trafia do bazy
    expect(calls.find((c) => c.includes('interpreter'))).not.toContain(HOME.lat.toFixed(4))
    const row = (await payload.find({ collection: 'area-analyses', where: { listingId: { equals: listingId } }, overrideAccess: true })).docs[0]
    expect((row.data as { precision: string }).precision).toBe('area')
    expect(publicPoint(HOME, 1, 400, 's')).toEqual(publicPoint(HOME, 1, 400, 's'))
  })

  it('does not send a private address to public servers, and introduces itself with the site name', async () => {
    process.env.OSM_PRIVATE_GEOCODER = 'false'
    calls.length = 0
    const osm = fakeOsm()
    expect(await getArea(payload, listingId, 'pl')).toMatchObject({ status: 'ready', precision: 'city', blur: 0 })
    expect(calls.length).toBeGreaterThan(0)
    expect(decodeURIComponent(calls.join(' '))).not.toContain('Augusta')
    for (const [, init] of osm.mock.calls) {
      expect((init?.headers as Record<string, string>)['User-Agent']).toMatch(/^MobilnyInteres\/1\.0 \(\+https:\/\/mobilny-interes\.com/)
    }
  })

  it('uses the saved result, and recalculates when the location changes', async () => {
    const osm = fakeOsm()
    await getArea(payload, listingId, 'en')
    expect(osm).not.toHaveBeenCalled()
    await payload.update({ collection: 'listings', id: listingId, data: { locationVisibility: 'exact' }, context: { trusted: true } })
    const a = await getArea(payload, listingId, 'en')
    expect(osm).toHaveBeenCalled()
    expect(a).toMatchObject({ precision: 'exact', blur: 0, focus: 'Spanish' })
  })

  it('backs off when OpenStreetMap is busy', async () => {
    await payload.update({ collection: 'listings', id: listingId, data: { city: 'Porto' }, context: { trusted: true } })
    const osm = fakeOsm(false)
    expect(await getArea(payload, listingId, 'pl')).toEqual({ status: 'unavailable' })
    const n = osm.mock.calls.length
    expect(await getArea(payload, listingId, 'pl')).toEqual({ status: 'unavailable' })
    expect(osm.mock.calls.length).toBe(n)
  })

  it('keeps the address and saved analyses private', async () => {
    const res = await payload.find({ collection: 'listings', where: { id: { equals: listingId } }, overrideAccess: false })
    expect(res.docs[0].city).toBe('Porto')
    expect(res.docs[0].address).toBeUndefined()
    await expect(payload.find({ collection: 'listings', where: { address: { like: 'Rua' } }, overrideAccess: false })).rejects.toThrow()
    await expect(payload.find({ collection: 'area-analyses', overrideAccess: false })).rejects.toThrow()
  })

  it('removes the analysis with the listing', async () => {
    await payload.delete({ collection: 'listings', id: listingId, overrideAccess: true })
    expect((await payload.count({ collection: 'area-analyses', where: { listingId: { equals: listingId } }, overrideAccess: true })).totalDocs).toBe(0)
  })
})
