import { expect, test } from '@playwright/test'

import { analyse, shift, type Poi } from '../../src/lib/area/analysis'
import { MARKETS, resolveScope } from '../../src/lib/area/catalog'

/** Dane okolicy podstawiamy w przeglądarce, żeby testy nie zależały od serwerów OpenStreetMap. */
const centre = { lat: 38.7129, lng: -9.1351 }
const types = ['restaurant', 'cafe', 'fast_food', 'bar', 'bakery']
const cuisines = ['portuguese', 'italian', 'spanish', 'asian', 'indian']
const pois: Poi[] = Array.from({ length: 60 }, (_, i) => {
  const type = types[(i * 7) % 5]
  return { id: `node/${i}`, name: i === 0 ? '<img src=x onerror="window.__xss=1">' : `Lokal ${i}`, type, cuisines: type === 'restaurant' ? [cuisines[i % 5]] : [], ...shift(centre, 60 + ((i * 137) % 900), i * 2.4) }
})
const places = [{ name: 'Baixa', ...centre }, { name: 'Alfama', ...shift(centre, 600, 1.5) }, { name: 'Bairro Alto', ...shift(centre, 600, 4.6) }]
const scope = resolveScope({ title: 'Kawiarnia', industry: 'hospitality' })
const label = Object.fromEntries([...types, ...cuisines].map((x) => [x, x]))
const AREA = {
  status: 'ready', centre, precision: 'area', blur: 400, radius: 1000, areaSize: 'big', population: 545796,
  market: MARKETS[0].label.pl, focus: 'Kawiarnie i lodziarnie', stats: analyse(pois, places, centre, 1000, scope),
  pois: pois.map((p) => ({ ...p, direct: p.type === 'cafe' })), labels: { ...label, other: 'Inna' }, tiles: '/map-tiles/test/{z}/{x}/{y}.png', updatedAt: '2026-12-30T12:00:00.000Z',
}
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: 'mi_consent', value: 'necessary', url: baseURL ?? 'http://localhost:3000' }])
})

test('map is hidden on the public domain until launch', async ({ request, page }) => {
  await page.goto('/listings')
  const href = await page.locator('.card .card-link').first().getAttribute('href')
  const headers = { 'x-forwarded-host': 'mobilny-interes.com' }
  const beta = await request.get(href!, { headers: { 'x-forwarded-host': 'beta.mobilny-interes.com' } })
  expect(await beta.text()).toContain('Mapa i konkurencja')
  const main = await request.get(href!, { headers })
  expect(main.status()).toBe(200)
  expect(await main.text()).not.toContain('Mapa i konkurencja')
  expect((await request.get(`${href}/area`, { headers })).status()).toBe(404)
})

test('map and competitor analysis open in their own tab', async ({ page }) => {
  let calls = 0
  await page.route('**/listings/*/area', (r) => {
    calls++
    // Pierwsza odpowiedź: dane jeszcze się pobierają
    return calls === 1 ? r.fulfill({ status: 202, json: { status: 'pending' } }) : r.fulfill({ json: AREA })
  })
  await page.route('**/map-tiles/**', (r) => r.fulfill({ contentType: 'image/png', body: PIXEL }))
  await page.goto('/listings')
  await page.locator('.card .card-link').first().click()
  await expect(page.locator('.listing h1')).toBeVisible()
  expect(calls).toBe(0)
  await page.getByRole('tab', { name: 'Mapa i konkurencja' }).click()
  await expect(page.getByRole('heading', { name: /Gastronomia w promieniu 1 km/ })).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.area-map path.leaflet-interactive')).toHaveCount(60)
  await expect(page.getByText('Firma na sprzedaż jest w tym kole')).toBeVisible()
  // Podpis OpenStreetMap z linkiem do licencji zawsze widoczny; localhost to też wersja testowa
  await expect(page.locator('.leaflet-control-attribution').getByRole('link', { name: 'OpenStreetMap' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Prawa autorskie i licencja' })).toBeVisible()
  await expect(page.getByText('Wersja testowa. Mapa i liczby są orientacyjne')).toBeVisible()

  await page.getByLabel('Pokaż').selectOption('cafe')
  await expect(page.locator('.area-map path.leaflet-interactive')).toHaveCount(12)
  await page.getByRole('button', { name: 'Zagęszczenie' }).click()
  await expect(page.locator('.area-map path.leaflet-interactive')).toHaveCount(AREA.stats.cells.length)

  await page.getByText(/Lista najbliższych miejsc/).click()
  // Nazwa z OpenStreetMap jest zwykłym tekstem, nie kodem
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(1)
})

test('a failed download can be retried', async ({ page }) => {
  let ok = false
  await page.route('**/listings/*/area', (r) => r.fulfill({ json: ok ? { ...AREA, stats: null, market: null, pois: [] } : { status: 'unavailable' } }))
  await page.route('**/map-tiles/**', (r) => r.fulfill({ contentType: 'image/png', body: PIXEL }))
  await page.goto('/listings')
  await page.locator('.card .card-link').first().click()
  await page.getByRole('tab', { name: 'Mapa i konkurencja' }).click()
  await expect(page.getByText('Nie udało się teraz pobrać danych')).toBeVisible()
  ok = true
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(page.locator('.area-map')).toBeVisible()
  await expect(page.getByText('Dla tej branży nie liczymy konkurencji')).toBeVisible()
})
