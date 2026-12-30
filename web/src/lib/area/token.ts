import { createHmac, timingSafeEqual } from 'crypto'

import { distance, type LatLng } from './analysis'

/**
 * Podpisany klucz kafelków mapy. Kafelki idą przez nasz serwer (przeglądarka gościa nie łączy się
 * z OpenStreetMap, więc nie przekazujemy jego adresu IP), a podpis pilnuje, żeby nikt nie używał
 * naszej strony jako ogólnego pośrednika do map: działa tylko okolica konkretnego ogłoszenia.
 */
const sign = (body: string, secret: string) => createHmac('sha256', secret).update(`map-tiles:${body}`).digest('base64url').slice(0, 22)

export function tileToken(c: LatLng, radius: number, secret: string) {
  const body = `${c.lat.toFixed(4)}_${c.lng.toFixed(4)}_${Math.round(radius)}`
  return `${body}_${sign(body, secret)}`
}

export function readTileToken(token: string, secret: string): (LatLng & { radius: number }) | null {
  const m = /^((-?\d+\.\d{4})_(-?\d+\.\d{4})_(\d{1,6}))_([\w-]{22})$/.exec(token)
  if (!m) return null
  const expected = Buffer.from(sign(m[1], secret))
  const given = Buffer.from(m[5])
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  return { lat: Number(m[2]), lng: Number(m[3]), radius: Number(m[4]) }
}

export const MIN_ZOOM = 9
export const MAX_ZOOM = 18

const tileCorner = (z: number, x: number, y: number): LatLng => {
  const n = 2 ** z
  return { lng: (x / n) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI }
}

/** Czy kafelek leży przy ogłoszeniu (zasięg analizy z zapasem na przesuwanie mapy). */
export function tileAllowed(z: number, x: number, y: number, area: LatLng & { radius: number }): boolean {
  if (![z, x, y].every(Number.isInteger) || z < MIN_ZOOM || z > MAX_ZOOM || x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) return false
  const a = tileCorner(z, x, y)
  const b = tileCorner(z, x + 1, y + 1)
  const middle = { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 }
  // Ekran mapy przy oddaleniu obejmuje kilka kafelków wokół środka
  return distance(middle, area) <= area.radius * 3 + distance(a, b) * 4
}
