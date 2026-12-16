import { defineConfig, devices } from '@playwright/test'
import 'dotenv/config'

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined
const launchOptions = executablePath ? { executablePath } : {}

/**
 * E2E: przepływy użytkownika + responsywność na telefonie, tablecie i komputerze.
 * Wymaga działającej aplikacji z danymi demo (pnpm seed) pod BASE_URL.
 */
export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    trace: 'off',
    launchOptions,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions } },
    { name: 'tablet', use: { ...devices['iPad (gen 7)'], browserName: 'chromium', launchOptions } },
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions } },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : { command: 'pnpm dev', reuseExistingServer: true, url: 'http://localhost:3000', timeout: 120_000 },
})
