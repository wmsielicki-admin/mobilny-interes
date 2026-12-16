import { expect, test } from '@playwright/test'

// Baner cookies ma osobne testy (legal.e2e.spec.ts); tu zakładamy, że wybór już zapadł
test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: 'mi_consent', value: 'necessary', url: baseURL ?? 'http://localhost:3000' }])
})

// Przepływy sprawdzamy w wersji angielskiej (/en); polska wersja ma osobny test poniżej.
test.describe('user flows (EN)', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Flows run once, on desktop')
  })

  test('buyer sends an inquiry from a listing', async ({ page }) => {
    await page.goto('/en/listings')
    await page.locator('.card .card-link').first().click()
    await page.getByLabel('Name').fill('E2E Buyer')
    await page.getByLabel('Email', { exact: true }).fill(`buyer-${Date.now()}@example.com`)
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
    // Ochrona antyspamowa odrzuca formularze wysłane szybciej niż w 3 s od otwarcia
    await page.waitForTimeout(3100)
    await page.getByLabel(/I accept the Terms/).check()
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page).toHaveURL(/\/en\/sell/)
    // Krok 1: firma. Bez wymaganych pól nie da się przejść dalej
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByText('Please fill in the fields marked with an asterisk.')).toBeVisible()
    await page.getByLabel(/^Listing title/).fill('E2E test hair salon')
    await page.getByLabel(/^Industry/).selectOption('health')
    await page.getByLabel(/^Country/).selectOption('CY')
    await page.getByLabel(/^City/).fill('Limassol')
    await page.getByLabel('Legal form').selectOption('llc')
    await page.getByLabel(/^Year founded/).fill('2015')
    // Za krótki opis nie przechodzi dalej, licznik pokazuje minimum
    await page.getByLabel(/^Full description/).fill('Busy salon in Limassol.')
    await expect(page.getByText(/\/ 300 characters \(minimum\)/)).toBeVisible()
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByText('The description needs at least 300 characters', { exact: false })).toBeVisible()
    await page.getByLabel(/^Full description/).fill('Busy salon in Limassol with a loyal client base built over ten years.\n\n' + 'Three stylists, modern equipment, central location close to the seafront and two large office buildings. '.repeat(3))
    await expect(page.locator('.meter-head strong')).not.toHaveText('0%')
    await page.getByRole('button', { name: 'Continue' }).click()
    // Krok 2: finanse (liczby wpisane z separatorami, wyniki z 3 lat)
    const lastYear = new Date().getFullYear() - 1
    await expect(page.getByRole('heading', { name: 'Numbers and terms' })).toBeFocused()
    await page.getByLabel('Asking price').fill('120 000')
    await page.getByLabel('What are you selling').selectOption('shares')
    await page.getByLabel(`Revenue ${lastYear}`).fill('1.200.000')
    await page.getByLabel(`Profit ${lastYear}`).fill('210 000')
    await page.getByLabel(`Revenue ${lastYear - 1}`).fill('1 100 000')
    await page.getByLabel(`Profit ${lastYear - 1}`).fill('180 000')
    await page.getByLabel(/^Employees/).fill('3')
    await page.getByLabel('Monthly staff costs').fill('9 500')
    await page.getByRole('button', { name: 'Continue' }).click()
    // Krok 3: koszty i lokal; data najmu tylko dla lokalu wynajmowanego
    await expect(page.getByRole('heading', { name: 'Costs & premises' })).toBeFocused()
    await page.getByLabel('Rent per month').fill('2 400')
    await page.getByLabel(/^Utilities per month/).fill('600')
    await expect(page.getByLabel('Lease valid until')).toHaveCount(0)
    await page.locator('select[name=premisesType]').selectOption('leased')
    await page.getByLabel('Area (m²)').fill('85')
    await page.getByLabel('Lease valid until').fill(`${lastYear + 5}-06`)
    await page.getByLabel('Equipment and assets included').fill('4 styling chairs, 2 wash units.')
    await page.getByRole('button', { name: 'Continue' }).click()
    // Krok 4: przekazanie
    await page.getByLabel('Weeks of onboarding and training you offer').fill('6')
    await page.getByLabel('Financial statements').check()
    await page.getByLabel('Lease agreement').check()
    await page.getByRole('button', { name: 'Continue' }).click()
    // Krok 5: zdjęcia; wymagane minimum 4, po cofnięciu dane zostają
    await page.locator('.photo-pick input[type=file]').setInputFiles('public/mi/businesses/oferta-studio.webp')
    await expect(page.locator('.photo-grid li')).toHaveCount(1)
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByText('Add at least 4 photos')).toBeVisible()
    await page.locator('.photo-pick input[type=file]').setInputFiles(['public/mi/categories/beauty-wellness.webp', 'public/mi/categories/uslugi.webp', 'public/mi/categories/handel.webp'])
    await expect(page.locator('.photo-grid li')).toHaveCount(4)
    await expect(page.getByText('4 photos, requirement met')).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page.getByLabel('Weeks of onboarding and training you offer')).toHaveValue('6')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.locator('.photo-grid li')).toHaveCount(4)
    await page.getByRole('button', { name: 'Continue' }).click()
    // Krok 6: numer rejestrowy, telefon i zgoda są wymagane
    await page.getByRole('button', { name: 'Send for review' }).click()
    await expect(page.getByText('Please fill in the fields marked with an asterisk.')).toBeVisible()
    await page.getByLabel(/^Tax or company registration number/).fill('HE 123456')
    await page.getByLabel(/^Phone for our team/).fill('+357 99 123456')
    await page.getByLabel(/I confirm I have the right/).check()
    await page.getByRole('button', { name: 'Send for review' }).click()
    await expect(page).toHaveURL(/\/en\/account\?submitted=1/)
    await expect(page.getByText('Waiting for review').first()).toBeVisible()
    // Właściciel widzi swoje ogłoszenie ze wszystkimi szczegółami
    await page.getByRole('link', { name: 'E2E test hair salon' }).first().click()
    await page.getByRole('tab', { name: 'Financials' }).click()
    const history = page.locator('.data-table')
    await expect(history.getByRole('row', { name: new RegExp(`^${lastYear}`) })).toContainText('1,200,000')
    await expect(history.getByRole('row', { name: new RegExp(`^${lastYear - 1}`) })).toContainText('180,000')
    await expect(page.getByText('Total per month')).toBeVisible()
    await page.getByRole('tab', { name: /Operations/ }).click()
    await expect(page.getByText(/Leased premises, 85 m², lease until 06\/\d{4}/)).toBeVisible()
    await expect(page.getByText('6 weeks')).toBeVisible()
    await expect(page.getByText('Lease agreement')).toBeVisible()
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
    // Ochrona antyspamowa odrzuca formularze wysłane szybciej niż w 3 s od otwarcia
    await page.waitForTimeout(3100)
    await page.getByLabel(/I accept the Terms/).check()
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

  test('listing page has tabs for overview, financials and operations', async ({ page }) => {
    await page.goto('/en/listings')
    await page.locator('.card .card-link').first().click()
    const tabs = page.getByRole('tablist', { name: 'Listing details' })
    await expect(tabs.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    await tabs.getByRole('tab', { name: 'Financials' }).click()
    await expect(page.getByRole('tabpanel', { name: 'Financials' })).toBeVisible()
    await expect(page.getByRole('tabpanel', { name: 'Financials' }).getByText('Profit margin')).toBeVisible()
    await expect(page).toHaveURL(/#finanse$/)
    await page.keyboard.press('ArrowRight')
    await expect(tabs.getByRole('tab', { name: 'Operations & handover' })).toBeFocused()
    await expect(page.getByRole('tabpanel', { name: 'Operations & handover' })).toBeVisible()
    // Link z kotwicą otwiera od razu właściwą zakładkę
    await page.reload()
    await expect(tabs.getByRole('tab', { name: 'Operations & handover' })).toHaveAttribute('aria-selected', 'true')
  })

  test('visitor can report a listing to moderators', async ({ page }) => {
    await page.goto('/en/listings')
    await page.locator('.card .card-link').first().click()
    await page.getByText('Report this listing').click()
    await page.getByLabel('Reason').selectOption('wrong_data')
    await page.getByLabel('Details (optional)').fill('E2E: numbers do not match the photos.')
    await page.getByRole('button', { name: 'Send report' }).click()
    await expect(page.getByText('Thank you. A moderator will review the listing.')).toBeVisible()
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
    await expect(page.getByRole('heading', { level: 1, name: 'Pulpit', exact: true })).toBeVisible({ timeout: 30_000 })
    // Pulpit z planem: najpierw sprawy do zrobienia, potem liczby i sekcje z liczbą wpisów
    await expect(page.getByRole('heading', { name: 'Do zrobienia teraz' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Najważniejsze liczby' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Giełda firm' }).getByRole('link', { name: /Ogłoszenia/ })).toBeVisible()
    // Domyślne kafelki Payloada z „+” są wyłączone
    await expect(page.locator('.modular-dashboard .card')).toHaveCount(0)
    await expect(page.getByRole('img', { name: /Mobilny Interes/ }).first()).toBeVisible()
    // Lista ogłoszeń: statusy jako plakietki, kwoty sformatowane
    await page.goto('/admin/collections/listings')
    await expect(page.locator('.mi-pill').first()).toBeVisible()
    await expect(page.locator('.mi-cell-money').first()).toContainText(/\d/)
    // Z każdej podstrony panelu wraca się do pulpitu przyciskiem w górnym pasku
    await page.locator('.mi-headnav').getByRole('link', { name: 'Pulpit' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Pulpit', exact: true })).toBeVisible({ timeout: 30_000 })
    // Na stronie członek zespołu ma w menu jeden przycisk „Pulpit” zamiast „Moje konto”
    await page.goto('/')
    await expect(page.locator('#main-nav').getByRole('link', { name: 'Moje konto' })).toHaveCount(0)
    await page.locator('#main-nav').getByRole('link', { name: 'Pulpit' }).click({ force: true })
    await expect(page.getByRole('heading', { level: 1, name: 'Pulpit', exact: true })).toBeVisible({ timeout: 30_000 })
    // Logowanie na stronie prowadzi zespół od razu na pulpit
    await page.context().clearCookies({ name: 'payload-token' })
    await page.goto('/login')
    await page.locator('input[name=email]').fill(email!)
    await page.locator('input[name=password]').fill(password!)
    await page.getByRole('main').getByRole('button', { name: 'Zaloguj się' }).click()
    await expect(page).toHaveURL(/\/admin(\/)?$/, { timeout: 30_000 })
    await expect(page.getByRole('heading', { level: 1, name: 'Pulpit', exact: true })).toBeVisible({ timeout: 30_000 })
  })

  test('admin menu shows the version and leads to the Administration page', async ({ page }) => {
    const email = process.env.E2E_ADMIN_EMAIL
    const password = process.env.E2E_ADMIN_PASSWORD
    test.skip(!email || !password, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set')
    await page.goto('/admin/login')
    await page.locator('#field-email').fill(email!)
    await page.locator('#field-password').fill(password!)
    await page.locator('button[type=submit]').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Pulpit', exact: true })).toBeVisible({ timeout: 30_000 })
    // Pulpit bez spraw administracyjnych
    await expect(page.getByRole('heading', { name: 'Role i uprawnienia' })).toHaveCount(0)
    // Stopka menu: wersja, wylogowanie z napisem; logo zamiast strzałki „Zwiń”
    await expect(page.locator('.mi-navfoot')).toContainText('Wyloguj')
    await expect(page.locator('.mi-navfoot')).toContainText(/Wersja|Aktualizuj/)
    const vp = page.viewportSize()
    if (vp && vp.width > 1024) {
      await expect(page.locator('.mi-navbrand')).toBeVisible()
      await expect(page.locator('.template-default__nav-toggler')).toBeHidden()
      // Menu mieści się bez przewijania na typowym laptopie
      await page.setViewportSize({ width: 1366, height: 768 })
      await expect
        .poll(() => page.locator('.nav__scroll').evaluate((e) => e.scrollHeight - e.clientHeight))
        .toBeLessThanOrEqual(1)
    }
    // Wszystko jest na /admin: lista aktualizacji i sekcja Administracja; stary adres przekierowuje
    await expect(page.locator('#aktualizacje')).toBeVisible()
    await page.goto('/admin/administracja')
    await expect(page).toHaveURL(/\/admin\/?#setup$/)
    await expect(page.getByRole('heading', { level: 2, name: 'Setup' })).toBeVisible({ timeout: 30_000 })
    await page.getByText('Role i uprawnienia zespołu').click()
    await expect(page.getByRole('heading', { name: 'Role i uprawnienia' })).toBeVisible()
    // „Aktualizuj” w menu otwiera okno aktualizacji z każdej strony panelu
    await page.goto('/admin/collections/listings')
    const vp2 = page.viewportSize()
    if (vp2 && vp2.width > 1024) {
      await page.locator('.mi-navfoot__btn').click()
      await expect(page.locator('dialog.mi-upddialog #aktualizacje')).toBeVisible()
      await page.getByRole('button', { name: 'Zamknij' }).click()
      await expect(page.locator('dialog.mi-upddialog')).toBeHidden()
    }
  })

  test('admin can preview the site as a regular user and come back', async ({ page }) => {
    const email = process.env.E2E_ADMIN_EMAIL
    const password = process.env.E2E_ADMIN_PASSWORD
    test.skip(!email || !password, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set')
    await page.goto('/admin/login')
    await page.locator('#field-email').fill(email!)
    await page.locator('#field-password').fill(password!)
    await page.locator('button[type=submit]').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Pulpit', exact: true })).toBeVisible({ timeout: 30_000 })
    // Podgląd jest w sekcji Setup na pulpicie
    await page.getByRole('button', { name: 'Zobacz jako użytkownik' }).click({ timeout: 30_000 })
    await expect(page).toHaveURL(/\/account/)
    await expect(page.getByRole('status').filter({ hasText: 'Podgląd jako' })).toContainText('Podgląd jako')
    await expect(page.getByRole('status').filter({ hasText: 'Podgląd jako' })).toContainText('Konto demonstracyjne')
    // Zwykły użytkownik nie wejdzie do panelu
    const roles = await page.evaluate(() => fetch('/api/users/me').then((r) => r.json()).then((j) => j.user?.roles))
    expect(roles).toEqual(['buyer', 'seller'])
    await page.getByRole('button', { name: 'Wróć do panelu' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Pulpit', exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('status').filter({ hasText: 'Podgląd jako' })).toHaveCount(0)

    // Karta użytkownika: ten sam podgląd dla wybranego konta
    await page.goto('/admin/collections/users?where[email][equals]=konto-demo@mobilny-interes.com')
    await page.getByRole('link', { name: 'konto-demo@mobilny-interes.com' }).first().click()
    await page.getByRole('button', { name: 'Zobacz stronę jako ten użytkownik' }).click({ timeout: 30_000 })
    await expect(page.getByRole('status').filter({ hasText: 'Podgląd jako' })).toContainText('Podgląd jako')
    await page.getByRole('button', { name: 'Wróć do panelu' }).click()
    await expect(page).toHaveURL(/\/admin/)
  })

  test('invoice: live preview, editable footer and print view', async ({ page, request }) => {
    test.setTimeout(120_000)
    const email = process.env.E2E_ADMIN_EMAIL
    const password = process.env.E2E_ADMIN_PASSWORD
    test.skip(!email || !password, 'Needs admin credentials')
    const login = await request.post('/api/users/login', { data: { email, password } })
    const auth = { Authorization: `JWT ${(await login.json()).token}` }
    const contact = await (await request.post('/api/contacts', { headers: auth, data: { name: 'E2E Faktura Klient', type: 'company', address: 'ul. Testowa 1' } })).json()
    const invoice = await (
      await request.post('/api/invoices', {
        headers: auth,
        data: { customer: contact.doc.id, currency: 'EUR', status: 'issued', items: [{ description: 'Pozycja E2E', quantity: 2, unitPrice: 50, vatRate: 20 }] },
      })
    ).json()
    const footer = `Stopka E2E ${Date.now()}`
    const before = await (await request.get('/api/globals/company-details', { headers: auth })).json()
    try {
      expect((await request.post('/api/globals/company-details', { headers: auth, data: { invoiceFooter: footer } })).ok()).toBe(true)
      await page.goto('/admin/login')
      await page.locator('#field-email').fill(email!)
      await page.locator('#field-password').fill(password!)
      await page.locator('button[type=submit]').click()
      await expect(page).not.toHaveURL(/login/, { timeout: 30_000 })

      // Podgląd w panelu odświeża się na żywo, przed zapisem
      await page.goto(`/admin/collections/invoices/${invoice.doc.id}`)
      await page.locator('.tabs-field__tab-button', { hasText: /^(Podgląd|Preview)$/ }).click()
      const preview = page.locator('.mi-inv')
      await expect(preview).toContainText('E2E Faktura Klient', { timeout: 30_000 })
      await expect(preview).toContainText(footer)
      await expect(preview.locator('.mi-inv__grand')).toContainText('120,00')

      // Nowa, pusta faktura: podgląd działa przed dodaniem pozycji
      await page.goto('/admin/collections/invoices/create')
      await page.locator('.tabs-field__tab-button', { hasText: /^(Podgląd|Preview)$/ }).click()
      await expect(page.locator('.mi-inv__empty')).toBeVisible({ timeout: 30_000 })

      // Stopka w ustawieniach: podgląd zmienia się od razu
      await page.goto('/admin/globals/company-details')
      await page.locator('.tabs-field__tab-button', { hasText: /Logo i stopka|Logo & footer/ }).click()
      await page.locator('#field-invoiceFooter').fill('Nowa stopka na żywo')
      await expect(page.locator('.mi-inv__foot')).toContainText('Nowa stopka na żywo')

      // Wersja do druku: tylko dla zalogowanego zespołu
      await page.goto(`/print/invoice/${invoice.doc.id}`)
      await expect(page.locator('.mi-inv__number')).toHaveText(invoice.doc.number)
      await expect(page.getByRole('button', { name: 'Drukuj / zapisz PDF' })).toBeVisible()
      await page.context().clearCookies({ name: 'payload-token' })
      await page.goto(`/print/invoice/${invoice.doc.id}`)
      await expect(page).toHaveURL(/\/admin\/login/)
    } finally {
      await request.post('/api/globals/company-details', { headers: auth, data: { invoiceFooter: before.invoiceFooter ?? null } })
      await request.delete(`/api/invoices/${invoice.doc.id}`, { headers: auth })
      await request.delete(`/api/contacts/${contact.doc.id}`, { headers: auth })
    }
  })

  test('public pages are served from cache but show admin edits immediately', async ({ page, request }) => {
    const email = process.env.E2E_ADMIN_EMAIL
    const password = process.env.E2E_ADMIN_PASSWORD
    test.skip(!email || !password, 'Needs admin credentials')
    await page.goto('/en/listings')
    const link = page.locator('.card .card-link').first()
    const path = (await link.getAttribute('href'))!
    const slug = path.split('/').pop()!
    const login = await request.post('/api/users/login', { data: { email, password } })
    const { token } = await login.json()
    const auth = { Authorization: `JWT ${token}` }
    const found = await (await request.get(`/api/listings?where[slug][equals]=${slug}&depth=0&locale=en`, { headers: auth })).json()
    const { id, title } = found.docs[0]
    const edited = `${title} (cache check)`
    try {
      // Pierwsze wejście zapisuje stronę w pamięci podręcznej, potem zmieniamy tytuł w panelu
      await page.goto(path)
      await expect(page.locator('h1')).toHaveText(title)
      expect((await request.patch(`/api/listings/${id}?locale=en`, { headers: auth, data: { title: edited } })).ok()).toBe(true)
      await page.goto(path)
      await expect(page.locator('h1')).toHaveText(edited)
      await page.goto('/en/listings')
      await expect(page.getByText(edited)).toBeVisible()
    } finally {
      await request.patch(`/api/listings/${id}?locale=en`, { headers: auth, data: { title } })
    }
  })

  test('unknown filter values in the address do not break the listings page', async ({ page }) => {
    const res = await page.goto('/listings?industry=nie-ma-takiej&reason=xyz')
    expect(res?.status()).toBe(200)
    await expect(page.locator('h1')).toBeVisible()
  })

  test('admin invites a team member by email and the link sets a password', async ({ page, browser }) => {
    test.setTimeout(120_000)
    const email = process.env.E2E_ADMIN_EMAIL
    const password = process.env.E2E_ADMIN_PASSWORD
    test.skip(!email || !password, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set')
    await page.goto('/admin/login')
    await page.locator('#field-email').fill(email!)
    await page.locator('#field-password').fill(password!)
    await page.locator('button[type=submit]').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Pulpit', exact: true })).toBeVisible({ timeout: 30_000 })
    await page.goto('/admin/collections/users')
    await page.getByRole('button', { name: 'Zaproś do zespołu' }).click()
    const invited = `invite-${Date.now()}@example.com`
    await page.getByLabel('E-mail').fill(invited)
    await page.getByLabel('Rola').selectOption('moderator')
    await page.getByRole('button', { name: 'Utwórz zaproszenie' }).click()
    const link = (await page.locator('.mi-invite__link code').innerText({ timeout: 30_000 })).trim()
    expect(link).toMatch(/\/admin\/reset\/\w+/)

    const ctx = await browser.newContext()
    const guest = await ctx.newPage()
    // Formularz Payloada działa dopiero po załadowaniu skryptów strony
    await guest.goto(link, { waitUntil: 'networkidle' })
    const newPass = `Inv-${Date.now()}-pass`
    await guest.locator('#field-password').fill(newPass)
    await guest.locator('#field-confirm-password').fill(newPass)
    await guest.locator('button[type=submit]').click()
    await expect(guest).toHaveURL(/\/admin(\/)?$/, { timeout: 30_000 })
    await expect(guest.getByRole('heading', { level: 1, name: 'Pulpit', exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(guest.locator('.mi-tile__label', { hasText: 'Przychód netto' })).toHaveCount(0)
    // Link działa tylko raz
    await ctx.close()
    const ctx2 = await browser.newContext()
    const again = await ctx2.newPage()
    await again.goto(link, { waitUntil: 'networkidle' })
    await again.locator('#field-password').fill(newPass)
    await again.locator('#field-confirm-password').fill(newPass)
    await again.locator('button[type=submit]').click()
    await again.waitForTimeout(3000)
    await expect(again.getByRole('heading', { level: 1, name: 'Pulpit', exact: true })).toHaveCount(0)
    await ctx2.close()
  })

  test('preview cannot be started without admin rights or from another site', async ({ request }) => {
    const anon = await request.post('/impersonate', { form: { user: 'demo' }, headers: { origin: 'http://localhost:3000' }, maxRedirects: 0 })
    expect(anon.status()).toBe(403)
    const foreign = await request.post('/impersonate', { form: { user: 'demo' }, headers: { origin: 'https://evil.example' }, maxRedirects: 0 })
    expect(foreign.status()).toBe(403)
  })
})

test.describe('Polish (default language)', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Runs once, on desktop')
  })

  test('how-we-verify page explains checks and is linked from the footer', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('contentinfo').getByRole('link', { name: 'Jak weryfikujemy oferty' }).click()
    await expect(page).toHaveURL(/\/how-we-verify$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Jak weryfikujemy oferty' })).toBeVisible()
    await expect(page.getByText('co najmniej 4 zdjęć firmy lub lokalu')).toBeVisible()
    await page.goto('/en/how-we-verify')
    await expect(page.getByRole('heading', { level: 1, name: 'How we verify listings' })).toBeVisible()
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

  test('buyer messages the seller; contact details are held back', async ({ page }) => {
    await page.goto('/register?next=/listings')
    await page.getByLabel('Imię i nazwisko').fill('Kupujący Komunikator')
    await page.getByLabel('E-mail', { exact: true }).fill(`msg-${Date.now()}@example.com`)
    await page.getByLabel(/^Hasło/).fill('password123')
    await page.getByLabel(/Akceptuję Regulamin/).check()
    await page.waitForTimeout(3100)
    await page.getByRole('button', { name: 'Załóż konto' }).click()
    await expect(page).toHaveURL(/\/listings/)
    await page.locator('.card .card-link').first().click()
    const box = page.locator('#kontakt')
    await expect(box.getByRole('heading', { name: 'Napisz do sprzedającego' })).toBeVisible()
    // Telefon w wiadomości: nie wychodzi, tekst zostaje w polu do poprawy
    await box.getByLabel('Napisz do sprzedającego').fill('Proszę o telefon: 600 100 200')
    await box.getByRole('button', { name: 'Wyślij' }).click()
    await expect(box.getByText('Wiadomość nie została wysłana')).toBeVisible()
    await expect(box.getByText(/numer telefonu lub konta/)).toBeVisible()
    await expect(box.getByLabel('Napisz do sprzedającego')).toHaveValue('Proszę o telefon: 600 100 200')
    await box.getByLabel('Napisz do sprzedającego').fill('Dzień dobry, jaki był obrót w 2024 roku?')
    await box.getByRole('button', { name: 'Wyślij' }).click()
    await expect(page).toHaveURL(/\/messages\/\d+$/)
    await expect(page.locator('.msg.mine')).toContainText('jaki był obrót w 2024 roku')
    await expect(page.getByText('600 100 200')).toHaveCount(0)
    // Messenger: lista rozmów obok otwartej rozmowy (na komputerze)
    await expect(page.locator('.mx-list .conv-list li')).toHaveCount(1)
    await expect(page.locator('.mx-list li.active')).toHaveCount(1)
    await page.goto('/messages')
    await expect(page.locator('.conv-list li')).toHaveCount(1)
    await expect(page.getByText('Wybierz rozmowę z listy')).toBeVisible()
  })

  test('phone shows the conversation list or the open conversation, not both', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await ctx.newPage()
    await page.goto('/register?next=/listings')
    await page.getByLabel('Imię i nazwisko').fill('Kupujący Telefon')
    await page.getByLabel('E-mail', { exact: true }).fill(`msg-phone-${Date.now()}@example.com`)
    await page.getByLabel(/^Hasło/).fill('password123')
    await page.getByLabel(/Akceptuję Regulamin/).check()
    await page.waitForTimeout(3100)
    await page.getByRole('button', { name: 'Załóż konto' }).click()
    await expect(page).toHaveURL(/\/listings/)
    await page.locator('.card .card-link').first().click()
    const box = page.locator('#kontakt')
    await box.getByLabel('Napisz do sprzedającego').fill('Dzień dobry, ile osób pracuje w firmie?')
    await box.getByRole('button', { name: 'Wyślij' }).click()
    await expect(page).toHaveURL(/\/messages\/\d+$/)
    await expect(page.locator('.mx-list')).toBeHidden()
    await expect(page.locator('.msg.mine')).toBeVisible()
    await page.getByRole('link', { name: 'Wszystkie rozmowy' }).click()
    await expect(page).toHaveURL(/\/messages$/)
    await expect(page.locator('.conv-list li')).toHaveCount(1)
    await expect(page.locator('.msg-list')).toHaveCount(0)
    await ctx.close()
  })

  test('panel messenger: conversation list, chat and a team reply', async ({ page }) => {
    const email = process.env.E2E_ADMIN_EMAIL
    const password = process.env.E2E_ADMIN_PASSWORD
    test.skip(!email || !password, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set')
    await page.goto('/admin/login')
    await page.locator('#field-email').fill(email!)
    await page.locator('#field-password').fill(password!)
    await page.locator('button[type=submit]').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Pulpit', exact: true })).toBeVisible({ timeout: 30_000 })
    await page.goto('/admin/collections/conversations?f=all')
    await expect(page.getByRole('heading', { level: 1, name: 'Komunikator' })).toBeVisible({ timeout: 30_000 })
    // Rozmów nie zakłada się ręcznie, a wiadomości nie mają osobnej pozycji w menu
    await expect(page.getByRole('link', { name: /Utwórz nowy|Create new/ })).toHaveCount(0)
    await expect(page.locator('nav a[href="/admin/collections/messages"]')).toHaveCount(0)
    const items = page.locator('.mi-mx__item')
    test.skip((await items.count()) === 0, 'no conversations yet')
    await items.first().click()
    await expect(page.locator('.mi-mx__msgs')).toBeVisible()
    const text = `Wiadomość zespołu ${Date.now()}`
    await page.getByLabel('Napisz jako zespół portalu (widzą obie strony)').fill(text)
    await page.getByRole('button', { name: 'Wyślij' }).click()
    await expect(page.locator('.mi-mx__msg--team').filter({ hasText: text })).toBeVisible({ timeout: 30_000 })
  })

  test('buyer sends an inquiry in Polish', async ({ page }) => {
    await page.goto('/listings')
    await expect(page.getByRole('heading', { name: 'Oferty biznesów' })).toBeVisible()
    await page.locator('.card .card-link').first().click()
    await expect(page).toHaveURL(/^[^?]*\/listings\/[^/]+$/)
    await page.getByLabel('Imię i nazwisko').fill('Kupujący E2E')
    await page.getByLabel('E-mail', { exact: true }).fill(`kupujacy-${Date.now()}@example.com`)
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
    await expect(panel.getByText('Koszty stałe miesięcznie')).toBeVisible()
    await expect(panel.getByText('Razem miesięcznie')).toBeVisible()
    await expect(panel.getByRole('table')).toContainText('zł')
    await expect(panel.getByText(/kursie NBP/)).toBeVisible()
    // Budżet w złotych filtruje oferty w euro po kursie
    await page.goto('/listings?maxPrice=500000')
    await expect(page.locator('.card')).not.toHaveCount(0)
    const texts = await page.locator('.card .price-orig').allInnerTexts()
    for (const t of texts) expect(Number(t.replace(/[^0-9]/g, ''))).toBeLessThan(200000)
  })

  test('buyer calculator shows the budget, matching listings and saves a lead', async ({ page }) => {
    await page.goto('/calculator')
    await page.getByRole('button', { name: '2 000 000 zł' }).click()
    await page.getByText('Bez finansowania').click()
    // Budżet liczy się na żywo: 85% środków / 1,05
    await expect(page.locator('.live-plan')).toContainText('1 619 000 zł')
    await page.getByRole('button', { name: 'Dalej' }).click()
    await page.getByRole('button', { name: 'Motoryzacja' }).click()
    await page.getByRole('button', { name: 'Dalej' }).click()
    await page.getByText('Bez doświadczenia w branży').click()
    await page.getByRole('button', { name: 'Pokaż wynik' }).click()
    await expect(page.getByRole('heading', { name: 'Twój wynik' })).toBeVisible()
    await expect(page.locator('.result-hero')).toContainText('1 619 000 zł')
    const match = page.locator('.match').first()
    await expect(match).toContainText('Warsztat samochodowy')
    await expect(match).toContainText('Twoja branża')
    await page.getByLabel(/^Imię i nazwisko/).fill('Kupujący E2E')
    await page.getByLabel(/^E-mail/).fill(`kalk-${Date.now()}@example.com`)
    // Zgoda na oferty e-mailem jest osobna i nieobowiązkowa; kontakt w sprawie wyniku jej nie wymaga
    await expect(page.getByLabel(/Chcę dostawać e-mailem nowe oferty/)).not.toBeChecked()
    await page.getByLabel(/Chcę dostawać e-mailem nowe oferty/).check()
    await page.getByRole('button', { name: 'Wyślij do doradcy' }).click()
    await expect(page.getByText('Dziękujemy! Doradca odezwie się wkrótce.')).toBeVisible()
  })

  test('language switch keeps the current page and filters', async ({ page }) => {
    await page.goto('/listings?industry=automotive')
    await page.getByRole('link', { name: 'English' }).click()
    await expect(page).toHaveURL(/\/en\/listings\?industry=automotive$/)
    await expect(page.getByRole('heading', { name: 'Businesses for sale' })).toBeVisible()
  })
})
