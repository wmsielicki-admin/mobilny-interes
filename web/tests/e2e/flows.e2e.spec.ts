import { expect, test } from '@playwright/test'

// Przepływy sprawdzamy w wersji angielskiej (/en); polska wersja ma osobny test poniżej.
test.describe('user flows (EN)', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Flows run once, on desktop')
  })

  test('buyer sends an inquiry from a listing', async ({ page }) => {
    await page.goto('/en/listings')
    await page.locator('a.card').first().click()
    await page.getByLabel('Name').fill('E2E Buyer')
    await page.getByLabel('Email').fill(`buyer-${Date.now()}@example.com`)
    await page.getByLabel('Message').fill('I am relocating next year and would like to know more.')
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByText(/thank you/i)).toBeVisible()
  })

  test('seller registers and submits a business for review', async ({ page }) => {
    await page.goto('/en/sell')
    await page.getByRole('link', { name: 'Create seller account' }).click()
    await page.getByLabel('Full name').fill('E2E Seller')
    await page.getByLabel('Email').fill(`seller-${Date.now()}@example.com`)
    await page.getByLabel(/^Password/).fill('password123')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page).toHaveURL(/\/en\/sell/)
    await page.getByLabel('Listing title').fill('E2E test hair salon')
    await page.getByLabel('Industry').selectOption('health')
    await page.getByLabel('Country', { exact: true }).fill('Cyprus')
    await page.getByLabel('Asking price').fill('120000')
    await page.getByRole('button', { name: 'Submit for review' }).click()
    await expect(page).toHaveURL(/\/en\/account\?submitted=1/)
    await expect(page.getByText('E2E test hair salon')).toBeVisible()
    await expect(page.getByText('Waiting for review').first()).toBeVisible()
    // Nie jest publiczne przed moderacją
    await page.goto('/en/listings?q=E2E test hair salon')
    await expect(page.getByText('No businesses match')).toBeVisible()
  })

  test('wrong password shows an error', async ({ page }) => {
    await page.goto('/en/login')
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

test.describe('Polish (default language)', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Runs once, on desktop')
  })

  test('home page is Polish and switches to English', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'pl')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Zmień kraj.')
    await page.getByRole('link', { name: 'English' }).click()
    await expect(page).toHaveURL(/\/en$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Change country.')
  })

  test('buyer sends an inquiry in Polish', async ({ page }) => {
    await page.goto('/listings')
    await expect(page.getByRole('heading', { name: 'Oferty biznesów' })).toBeVisible()
    await page.locator('a.card').first().click()
    await expect(page).toHaveURL(/^[^?]*\/listings\/[^/]+$/)
    await page.getByLabel('Imię i nazwisko').fill('Kupujący E2E')
    await page.getByLabel('E-mail').fill(`kupujacy-${Date.now()}@example.com`)
    await page.getByLabel('Wiadomość').fill('Przeprowadzam się w przyszłym roku i chcę poznać szczegóły.')
    await page.getByRole('button', { name: 'Wyślij' }).click()
    await expect(page.getByText('Dziękujemy!')).toBeVisible()
  })

  test('language switch keeps the current page and filters', async ({ page }) => {
    await page.goto('/listings?industry=automotive')
    await page.getByRole('link', { name: 'English' }).click()
    await expect(page).toHaveURL(/\/en\/listings\?industry=automotive$/)
    await expect(page.getByRole('heading', { name: 'Businesses for sale' })).toBeVisible()
  })
})
