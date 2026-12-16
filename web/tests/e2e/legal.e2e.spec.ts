import { expect, test } from '@playwright/test'

/** Zgodność prawna: baner cookies, dokumenty, akceptacja regulaminu, eksport i usunięcie konta. */
test.describe('legal and privacy', () => {
  test('cookie banner: campaign cookies only after consent, both choices equally easy', async ({ page, context }) => {
    await page.goto('/?utm_source=fb&utm_campaign=wiosna')
    const banner = page.getByRole('region', { name: 'Zgoda na cookies' })
    await expect(banner).toBeVisible()
    await expect(banner.getByRole('button', { name: 'Tylko niezbędne' })).toBeVisible()
    let names = (await context.cookies()).map((c) => c.name)
    expect(names).not.toContain('mi_utm_source')

    await banner.getByRole('button', { name: 'Akceptuję wszystkie' }).click()
    await expect(banner).toBeHidden()
    names = (await context.cookies()).map((c) => c.name)
    expect(names).toContain('mi_utm_source')
    expect(names).toContain('mi_consent')

    // Zmiana zdania w stopce usuwa cookies kampanii
    await page.getByRole('button', { name: 'Ustawienia cookies' }).click()
    await page.getByRole('region', { name: 'Zgoda na cookies' }).getByRole('button', { name: 'Tylko niezbędne' }).click()
    await expect(page.getByRole('region', { name: 'Zgoda na cookies' })).toBeHidden()
    names = (await context.cookies()).map((c) => c.name)
    expect(names).not.toContain('mi_utm_source')
    await page.reload()
    await expect(page.getByRole('region', { name: 'Zgoda na cookies' })).toBeHidden()
  })

  test('legal pages are linked from the footer in both languages', async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'mi_consent', value: 'necessary', url: baseURL ?? 'http://localhost:3000' }])
    await page.goto('/')
    await page.getByRole('contentinfo').getByRole('link', { name: 'Regulamin' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Regulamin' })).toBeVisible()
    await expect(page.getByText(/art\. 17 DSA/)).toBeVisible()
    await page.goto('/en/legal/privacy')
    await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible()
    await page.goto('/legal/cookies')
    await expect(page.getByRole('cell', { name: 'mi_utm_source, mi_utm_medium, mi_utm_campaign, mi_landing' })).toBeVisible()
    const res = await page.goto('/legal/nope')
    expect(res?.status()).toBe(404)
  })

  test('registration needs the terms, then the user can export data and delete the account', async ({ page, context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Flow runs once, on desktop')
    await context.addCookies([{ name: 'mi_consent', value: 'necessary', url: baseURL ?? 'http://localhost:3000' }])
    const email = `rodo-${Date.now()}@example.com`
    await page.goto('/register')
    await page.getByLabel('Imię i nazwisko').fill('Test RODO')
    await page.getByLabel('E-mail', { exact: true }).fill(email)
    await page.getByLabel(/^Hasło/).fill('password123')
    const terms = page.getByLabel(/Akceptuję Regulamin/)
    await expect(terms).toHaveAttribute('required', '')
    await terms.check()
    await expect(page.getByLabel(/Chcę otrzymywać e-mailem/)).not.toBeChecked()
    // Ochrona antyspamowa odrzuca formularze wysłane szybciej niż w 3 s od otwarcia
    await page.waitForTimeout(3100)
    await page.getByRole('button', { name: 'Załóż konto' }).click()
    await expect(page).toHaveURL(/\/account/)

    await expect(page.getByRole('heading', { name: 'Prywatność i dane' })).toBeVisible()
    await page.getByRole('button', { name: 'Włącz e-maile z ofertami' }).click()
    await expect(page.getByRole('heading', { name: 'Otrzymujesz e-mailem oferty i porady.' })).toBeVisible()

    const download = page.waitForEvent('download')
    await page.getByRole('link', { name: 'Pobierz moje dane' }).click()
    const file = await (await download).path()
    const data = JSON.parse(await (await import('node:fs/promises')).readFile(file, 'utf8'))
    expect(data.profile.email).toBe(email)
    expect(data.profile.consents.marketing).toBe(true)
    expect(JSON.stringify(data)).not.toContain('"hash"')

    await page.getByLabel('Hasło (potwierdzenie)').fill('wrong-password')
    await page.getByLabel(/Rozumiem, że konto/).check()
    await page.getByRole('button', { name: 'Usuń konto na zawsze' }).click()
    await expect(page.getByText('Nieprawidłowe hasło.')).toBeVisible()
    await page.getByLabel('Hasło (potwierdzenie)').fill('password123')
    await page.getByLabel(/Rozumiem, że konto/).check()
    await page.getByRole('button', { name: 'Usuń konto na zawsze' }).click()
    await expect(page.getByText('Konto zostało usunięte razem z Twoimi danymi.')).toBeVisible()
    await page.goto('/login')
    await page.getByLabel('E-mail').fill(email)
    await page.getByLabel('Hasło').fill('password123')
    await page.getByRole('button', { name: 'Zaloguj się' }).click()
    await expect(page.getByText('Nieprawidłowy e-mail lub hasło.')).toBeVisible()
  })
})
