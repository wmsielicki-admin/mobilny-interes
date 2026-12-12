import { expect, test } from '@playwright/test'

test.describe('user flows', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Flows run once, on desktop')
  })

  test('buyer sends an inquiry from a listing', async ({ page }) => {
    await page.goto('/listings')
    await page.locator('a.card').first().click()
    await page.getByLabel('Name').fill('E2E Buyer')
    await page.getByLabel('Email').fill(`buyer-${Date.now()}@example.com`)
    await page.getByLabel('Message').fill('I am relocating next year and would like to know more.')
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByText(/thank you/i)).toBeVisible()
  })

  test('seller registers and submits a business for review', async ({ page }) => {
    await page.goto('/sell')
    await page.getByRole('link', { name: 'Create seller account' }).click()
    await page.getByLabel('Full name').fill('E2E Seller')
    await page.getByLabel('Email').fill(`seller-${Date.now()}@example.com`)
    await page.getByLabel(/^Password/).fill('password123')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page).toHaveURL(/\/sell/)
    await page.getByLabel('Listing title').fill('E2E test hair salon')
    await page.getByLabel('Industry').selectOption('health')
    await page.getByLabel('Country', { exact: true }).fill('Cyprus')
    await page.getByLabel('Asking price').fill('120000')
    await page.getByRole('button', { name: 'Submit for review' }).click()
    await expect(page).toHaveURL(/\/account\?submitted=1/)
    await expect(page.getByText('E2E test hair salon')).toBeVisible()
    await expect(page.getByText('Waiting for review').first()).toBeVisible()
    // Nie jest publiczne przed moderacją
    await page.goto('/listings?q=E2E test hair salon')
    await expect(page.getByText('No businesses match')).toBeVisible()
  })

  test('wrong password shows an error', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Email').fill('nobody@example.com')
    await page.getByLabel('Password').fill('wrongpass1')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByText('Wrong email or password.')).toBeVisible()
  })

  test('admin panel requires login and works in Polish', async ({ page }) => {
    const email = process.env.E2E_ADMIN_EMAIL
    const password = process.env.E2E_ADMIN_PASSWORD
    test.skip(!email || !password, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set')
    await page.goto('/admin')
    await expect(page).toHaveURL(/\/admin\/login/)
    await page.locator('#field-email').fill(email!)
    await page.locator('#field-password').fill(password!)
    await page.locator('button[type=submit]').click()
    await expect(page.getByRole('heading', { name: 'Pulpit' })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText('Ogłoszenia do moderacji')).toBeVisible()
  })
})
