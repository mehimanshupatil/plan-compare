import { defineConfig, devices } from '@playwright/test'

// Smoke tests against the built site, as GitHub Pages serves it. Run `pnpm build` first.
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:4329/plan-compare/' },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } },
    },
  ],
  webServer: {
    command: 'pnpm preview --port 4329 --ignore-lock',
    url: 'http://localhost:4329/plan-compare/',
    reuseExistingServer: !process.env.CI,
  },
})
