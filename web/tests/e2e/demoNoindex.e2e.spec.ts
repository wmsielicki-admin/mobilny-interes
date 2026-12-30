import { expect, test } from '@playwright/test'

test('example listings are hidden from search engines on the public domain, other pages are not', async ({ request, page }) => {
  await page.goto('/listings')
  const href = await page.locator('.card .card-link[href*="warsztat-samochodowy-z-dwoma-stanowiskami"]').first().getAttribute('href')
  const headers = { 'x-forwarded-host': 'mobilny-interes.com' }
  const noindex = /<meta name="robots" content="noindex/
  for (const path of [href!, `/en${href}`]) expect(await (await request.get(path, { headers })).text()).toMatch(noindex)
  const list = await (await request.get('/listings', { headers })).text()
  expect(list).not.toMatch(noindex)
  expect(list).toContain('data-nosnippet')
  expect(await (await request.get('/', { headers })).text()).not.toMatch(noindex)
})
