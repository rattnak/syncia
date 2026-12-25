import { defineConfig, devices } from '@playwright/test'

const PORT = 3458

// Walks through the app in demo mode, so it needs a build but no accounts or keys.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 20_000,
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}`, channel: 'chrome', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    env: { DEMO_MODE: 'true', ANTHROPIC_API_KEY: 'not-used', NEXTAUTH_URL: `http://localhost:${PORT}` },
  },
})
