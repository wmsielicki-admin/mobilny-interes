import { expect, test } from '@playwright/test'

// Przepływy sprawdzamy w wersji angielskiej (/en); polska wersja ma osobny test poniżej.
test.describe('user flows (EN)', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Flows run once, on desktop')
  })

  test('buyer sends an inquiry from a listing', async ({ page }) => {
    await page.goto('/en/listings')
    await page.locator('.card .card-link').first().click()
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
    // Krok 1: firma. Bez wymaganych pól nie da się przejść dalej
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByText('Please fill in the fields marked with an asterisk.')).toBeVisible()
    await page.getByLabel(/^Listing title/).fill('E2E test hair salon')
    await page.getByLabel(/^Industry/).selectOption('health')
    await page.getByLabel(/^Country/).selectOption('CY')
    await page.getByLabel('Full description').fill('Busy salon in Limassol.\n\nLoyal clients, three stylists.')
    await page.getByRole('button', { name: 'Continue' }).click()
    // Krok 2: finanse (liczby wpisane z separatorami)
    await expect(page.getByRole('heading', { name: 'Numbers and terms' })).toBeFocused()
    await page.getByLabel('Asking price').fill('120 000')
    await page.getByLabel(/Annual revenue/).fill('1.200.000')
    await page.getByLabel('Employees').fill('3')
    await page.getByLabel('Monthly staff costs').fill('9 500')
    await page.getByRole('button', { name: 'Continue' }).click()
    // Krok 3: zdjęcia
    await page.locator('.photo-pick input[type=file]').setInputFiles('public/mi/businesses/oferta-kawiarnia.webp')
    await expect(page.locator('.photo-grid li')).toHaveCount(1)
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page.getByLabel('Asking price')).toHaveValue('120 000')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.locator('.photo-grid li')).toHaveCount(1)
    await page.getByRole('button', { name: 'Continue' }).click()
    // Krok 4: zgoda jest wymagana
    await page.getByRole('button', { name: 'Send for review' }).click()
    await expect(page.getByText('Please fill in the fields marked with an asterisk.')).toBeVisible()
    await page.getByLabel(/I confirm I have the right/).check()
    await page.getByRole('button', { name: 'Send for review' }).click()
    await expect(page).toHaveURL(/\/en\/account\?submitted=1/)
    await expect(page.getByText('E2E test hair salon')).toBeVisible()
    await expect(page.getByText('Waiting for review').first()).toBeVisible()
    // Nie jest publiczne przed moderacją
    await page.goto('/en/listings?q=E2E test hair salon')
    await expect(page.getByText('No businesses match')).toBeVisible()
  })

  test('buyer saves a listing and finds it in the account', async ({ page }) => {
    // Bez konta zakładka prowadzi do logowania
    await page.goto('/en/listings')
    await page.getByRole('button', { name: 'Save listing' }).first().click()
    await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Flistings/)
    await page.goto('/en/register?next=/en/listings')
    await page.getByLabel('Full name').fill('E2E Saver')
    await page.getByLabel('Email').fill(`saver-${Date.now()}@example.com`)
    await page.getByLabel(/^Password/).fill('password123')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page).toHaveURL(/\/en\/listings/)
    const first = page.locator('.card').first()
    const title = await first.locator('.card-link').innerText()
    await first.getByRole('button', { name: 'Save listing' }).click()
    await expect(first.getByRole('button', { name: 'Remove from saved' })).toHaveAttribute('aria-pressed', 'true')
    await expect(first.getByRole('button', { name: 'Remove from saved' })).toBeEnabled()
    await page.reload()
    await expect(page.locator('.card').first().getByRole('button', { name: 'Remove from saved' })).toBeVisible()
    await page.goto('/en/account')
    const saved = page.locator('#saved')
    await expect(saved.getByText(title)).toBeVisible()
    await saved.getByRole('button', { name: 'Remove from saved' }).click()
    await expect(saved.getByRole('button', { name: 'Save listing' })).toBeEnabled()
    await page.reload()
    await expect(page.locator('#saved').getByText('No saved listings yet', { exact: false })).toBeVisible()
  })

  test('listings can be sorted by price', async ({ page }) => {
    const prices = async () =>
      (await page.locator('.card .price').allInnerTexts()).map((p) => Number(p.replace(/[^0-9]/g, '')) || null).filter((n): n is number => n !== null)
    await page.goto('/en/listings')
    await page.getByLabel('Sort by').selectOption('price_desc')
    await expect(page).toHaveURL(/sort=price_desc/)
    await page.waitForLoadState('domcontentloaded')
    await expect.poll(async () => { const n = await prices(); return n.length > 1 && n.every((v, i) => i === 0 || n[i - 1] >= v) }).toBe(true)
    await page.getByLabel('Sort by').selectOption('price_asc')
    await expect(page).toHaveURL(/sort=price_asc/)
    await page.waitForLoadState('domcontentloaded')
    await expect.poll(async () => { const n = await prices(); return n.length > 1 && n.every((v, i) => i === 0 || n[i - 1] <= v) }).toBe(true)
  })

  test('listing page has tabs for overview, financials and location', async ({ page }) => {
    await page.goto('/en/listings')
    await page.locator('.card .card-link').first().click()
    const tabs = page.getByRole('tablist', { name: 'Listing details' })
    await expect(tabs.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    await tabs.getByRole('tab', { name: 'Financials' }).click()
    await expect(page.getByRole('tabpanel', { name: 'Financials' })).toBeVisible()
    await expect(page.getByRole('tabpanel', { name: 'Financials' }).getByText('Profit margin')).toBeVisible()
    await expect(page).toHaveURL(/#finanse$/)
    await page.keyboard.press('ArrowRight')
    await expect(tabs.getByRole('tab', { name: 'Location & handover' })).toBeFocused()
    await expect(page.getByRole('tabpanel', { name: 'Location & handover' })).toBeVisible()
    // Link z kotwicą otwiera od razu właściwą zakładkę
    await page.reload()
    await expect(tabs.getByRole('tab', { name: 'Location & handover' })).toHaveAttribute('aria-selected', 'true')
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
    await expect(page.getByRole('heading', { level: 1, name: /Dzień dobry|Dobry wieczór|Witaj/ })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('link', { name: /Do moderacji/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Czeka na moderację' })).toBeVisible()
    await expect(page.getByRole('img', { name: /Mobilny Interes/ }).first()).toBeVisible()
    // Lista ogłoszeń: statusy jako plakietki, kwoty sformatowane
    await page.goto('/admin/collections/listings')
    await expect(page.locator('.mi-pill').first()).toBeVisible()
    await expect(page.locator('.mi-cell-money').first()).toContainText(/\d/)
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
    await page.locator('.card .card-link').first().click()
    await expect(page).toHaveURL(/^[^?]*\/listings\/[^/]+$/)
    await page.getByLabel('Imię i nazwisko').fill('Kupujący E2E')
    await page.getByLabel('E-mail').fill(`kupujacy-${Date.now()}@example.com`)
    await page.getByLabel('Wiadomość').fill('Przeprowadzam się w przyszłym roku i chcę poznać szczegóły.')
    await page.getByRole('button', { name: 'Wyślij' }).click()
    await expect(page.getByText('Dziękujemy!')).toBeVisible()
  })

  test('Polish version shows Polish place names, prices in złoty and team size', async ({ page }) => {
    await page.goto('/listings?country=PT')
    const card = page.locator('.card').first()
    await expect(card.getByText('Lizbona, Portugalia')).toBeVisible()
    await expect(card.locator('.price')).toContainText('zł')
    await expect(card.locator('.price-orig')).toContainText('€')
    await expect(card.getByText(/Zespół: \d+ os/)).toBeVisible()
    await card.locator('.card-link').click()
    await page.getByRole('tab', { name: 'Finanse' }).click()
    const panel = page.getByRole('tabpanel', { name: 'Finanse' })
    await expect(panel.getByText('Koszty pracowników / mies.')).toBeVisible()
    await expect(panel.getByText(/kursie NBP/)).toBeVisible()
    // Budżet w złotych filtruje oferty w euro po kursie
    await page.goto('/listings?maxPrice=500000')
    await expect(page.locator('.card')).not.toHaveCount(0)
    const texts = await page.locator('.card .price-orig').allInnerTexts()
    for (const t of texts) expect(Number(t.replace(/[^0-9]/g, ''))).toBeLessThan(200000)
  })

  test('language switch keeps the current page and filters', async ({ page }) => {
    await page.goto('/listings?industry=automotive')
    await page.getByRole('link', { name: 'English' }).click()
    await expect(page).toHaveURL(/\/en\/listings\?industry=automotive$/)
    await expect(page.getByRole('heading', { name: 'Businesses for sale' })).toBeVisible()
  })
})
