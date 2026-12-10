import { defineConfig, devices } from '@playwright/test';

const E2E_PORT = 4317;
const BASE_URL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  workers: process.env['CI'] ? 2 : 3,
  reporter: [['list']],
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'node dist/wejdan-gallery/server/server.mjs',
    port: E2E_PORT,
    reuseExistingServer: !process.env['CI'],
    timeout: 30_000,
    env: {
      ...process.env,
      PORT: String(E2E_PORT),
      GALLERY_API_ORIGIN: 'http://127.0.0.1:59999',
      GALLERY_API_TIMEOUT_MS: '250',
      NO_PROXY: 'localhost,127.0.0.1',
    },
  },
});
