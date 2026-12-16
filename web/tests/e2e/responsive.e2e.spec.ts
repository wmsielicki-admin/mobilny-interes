import { expect, test } from '@playwright/test'

test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: 'mi_consent', value: 'necessary', url: baseURL ?? 'http://localhost:3000' }])
})

const BASE = ['/', '/listings', '/sell', '/login', '/register', '/guides', '/contact']
const PAGES = [...BASE, ...BASE.map((p) => (p === '/' ? '/en' : `/en${p}`))]

test.describe('responsive layout', () => {
  for (const path of PAGES) {
    test(`no horizontal scroll on ${path}`, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator('h1').first()).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow).toBeLessThanOrEqual(1)
    })
  }

  // Każda pozycja list wyboru i każda podpowiedź w polu mieści się w całości (bez „Wszystkie k…”)
  for (const path of ['/', '/listings', '/calculator', '/en', '/en/listings', '/en/calculator']) {
    test(`form texts are not cut off on ${path}`, async ({ page }) => {
      await page.goto(path)
      await page.evaluate(() => document.fonts.ready)
      const cut = await page.evaluate(() => {
        const ctx = document.createElement('canvas').getContext('2d')!
        const width = (el: HTMLElement, text: string) => {
          const s = getComputedStyle(el)
          ctx.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
          return ctx.measureText(text).width
        }
        const room = (el: HTMLElement) => {
          const s = getComputedStyle(el)
          return el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)
        }
        const out: string[] = []
        for (const el of document.querySelectorAll<HTMLSelectElement>('select')) {
          if (!el.offsetParent) continue
          for (const o of el.options) if (width(el, o.text) > room(el) + 0.5) out.push(`${el.name}: ${o.text}`)
        }
        for (const el of document.querySelectorAll<HTMLInputElement>('input[placeholder]')) {
          if (el.offsetParent && width(el, el.placeholder) > room(el) + 0.5) out.push(`${el.name}: ${el.placeholder}`)
        }
        return out
      })
      expect(cut).toEqual([])
    })
  }

  test('listing detail fits the screen and shows the inquiry form', async ({ page }) => {
    await page.goto('/en/listings')
    await page.locator('.card .card-link').first().click()
    await expect(page.locator('h1')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send' })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(1)
  })

  test('navigation is reachable', async ({ page }) => {
    await page.goto('/en')
    const nav = page.getByRole('navigation', { name: 'Main' })
    const toggle = page.locator('button[aria-controls="main-nav"]')
    // Poniżej 900 px menu jest schowane pod przyciskiem (tak jak w styles.css)
    const collapsed = (page.viewportSize()?.width ?? 1280) < 900
    if (collapsed) {
      await expect(toggle).toBeVisible()
      // Przycisk działa po hydratacji Reacta; ponawiamy klik, aż menu się otworzy
      await expect(async () => {
        if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
        await expect(toggle).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 })
      }).toPass({ timeout: 15_000 })
    }
    await expect(nav.getByRole('link', { name: 'Businesses for sale' })).toBeVisible()
    await expect(nav.getByRole('link', { name: /sign in/i })).toBeVisible()
    await nav.getByRole('link', { name: 'Businesses for sale' }).click()
    await expect(page).toHaveURL(/\/listings/)
    await expect(page.getByRole('heading', { name: 'Businesses for sale' })).toBeVisible()
  })
})
