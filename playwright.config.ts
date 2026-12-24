import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.LUNEA_E2E_PORT ?? 4173);
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  use: { baseURL: `http://localhost:${port}`, locale: 'fr-FR', timezoneId: 'Europe/Paris' },
  webServer: { command: `node scripts/serve-dist.mjs ${port}`, url: `http://localhost:${port}`, reuseExistingServer: false },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'] } },
    { name: 'iphone', use: { ...devices['iPhone 14'] } },
  ],
});
