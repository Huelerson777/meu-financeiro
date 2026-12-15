import { defineConfig, devices } from '@playwright/test';

/**
 * Testes de ponta a ponta (e2e/). Sobem backend (3001) e frontend (3000);
 * em dev reaproveitam servidores já abertos. No CI o build já vem pronto
 * e roda em modo produção (mais rápido e igual ao que vai pro ar).
 */
const CI = !!process.env.CI;
const AUTH_FILE = 'e2e/.auth/user.json';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false, // um usuário só, com dados compartilhados
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  use: {
    baseURL: 'http://localhost:3000',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, storageState: AUTH_FILE },
      dependencies: ['setup'],
      testIgnore: /mobile\.spec\.ts/,
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'], storageState: AUTH_FILE },
      dependencies: ['setup'],
      testMatch: /mobile\.spec\.ts/,
    },
  ],
  webServer: [
    {
      command: CI ? 'npm --prefix ../backend run start:prod' : 'npm --prefix ../backend run start',
      url: 'http://localhost:3001/api/health',
      reuseExistingServer: !CI,
      timeout: 180_000,
      stdout: 'ignore',
    },
    {
      command: CI ? 'npm run start -- -p 3000' : 'npm run dev',
      url: 'http://localhost:3000/login',
      reuseExistingServer: !CI,
      timeout: 180_000,
    },
  ],
});
