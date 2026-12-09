import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'pnpm build && pnpm preview --port 4173 --strictPort',
    env: process.env.E2E_API_URL
      ? { VITE_API_URL: process.env.E2E_API_URL }
      : {},
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI && !process.env.E2E_API_URL,
    timeout: 120_000,
  },
});
