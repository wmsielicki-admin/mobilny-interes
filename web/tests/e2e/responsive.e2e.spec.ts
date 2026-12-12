import { expect, test } from '@playwright/test'

const PAGES = ['/', '/listings', '/sell', '/login', '/register', '/guides', '/contact']

test.describe('responsive layout', () => {
  for (const path of PAGES) {
    test(`no horizontal scroll on ${path}`, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator('h1').first()).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow).toBeLessThanOrEqual(1)
    })
  }

  test('listing detail fits the screen and shows the inquiry form', async ({ page }) => {
    await page.goto('/listings')
    await page.locator('a.card').first().click()
    await expect(page.locator('h1')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send' })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(1)
  })

  test('navigation is reachable', async ({ page }) => {
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Main' })
    const toggle = page.getByRole('button', { name: /menu/i })
    if (await toggle.isVisible()) await toggle.click()
    await expect(nav.getByRole('link', { name: 'Businesses for sale' })).toBeVisible()
    await expect(nav.getByRole('link', { name: /sign in/i })).toBeVisible()
    await nav.getByRole('link', { name: 'Businesses for sale' }).click()
    await expect(page).toHaveURL(/\/listings/)
    await expect(page.getByRole('heading', { name: 'Businesses for sale' })).toBeVisible()
  })
})
