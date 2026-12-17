import { expect, test } from '@playwright/test'

// Puls Firmy (/puls): osobny pulpit rentowności. Pełny przepływ raz, na komputerze.
test.describe('Puls Firmy', () => {
  test('bez logowania przekierowuje do logowania Pulsu', async ({ page }) => {
    await page.goto('/puls')
    await expect(page).toHaveURL(/\/puls\/logowanie/)
    await expect(page.getByRole('heading', { name: 'Zaloguj się' })).toBeVisible()
  })

  test('administrator zakłada firmę, wczytuje raport faktur i widzi wynik na pulpicie', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Przepływ raz, na komputerze')
    const email = process.env.E2E_ADMIN_EMAIL
    const password = process.env.E2E_ADMIN_PASSWORD
    test.skip(!email || !password, 'Brak danych administratora E2E')

    await page.goto('/puls/logowanie')
    await page.getByLabel('E-mail').fill(email!)
    await page.getByLabel('Hasło').fill(password!)
    await page.getByRole('button', { name: 'Zaloguj się' }).click()
    await expect(page.getByRole('heading', { name: 'Firmy' })).toBeVisible()

    await page.getByLabel('Nazwa firmy').fill(`E2E Firma ${Date.now()}`)
    await page.getByRole('button', { name: 'Dodaj firmę' }).click()
    await expect(page.getByRole('heading', { name: 'Ustawienia' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /Połączenie z Saldeo Smart/ })).toBeVisible()

    await page.getByRole('link', { name: 'Wczytaj raport' }).first().click()
    await page.locator('input[type=file]').setInputFiles({
      name: 'faktury.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Kontrahent;Opis;Netto\nWynajem Hal;Czynsz hala;1 000,00\nBiuro Plus;Papier;234,50\nRazem;;1234,50\n'),
    })
    await expect(page.getByText('2 wierszy z kwotą')).toBeVisible()
    await page.getByLabel('Składnik dla wszystkich nieprzypisanych').selectOption({ label: 'Czynsze (koszt)' })
    await page.getByRole('button', { name: 'Przypisz nieprzypisane' }).click()
    await page.getByRole('button', { name: /^Zapisz 2 wierszy/ }).click()

    await expect(page.getByRole('heading', { name: 'Pulpit' })).toBeVisible()
    await expect(page.getByLabel('Wynik firmy', { exact: true })).toContainText('1235')
    await expect(page.getByText('faktury.csv · 2 wierszy')).toBeVisible()
  })
})
