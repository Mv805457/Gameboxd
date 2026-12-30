import { defineConfig } from '@playwright/test';

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  'postgresql://gamelog:gamelog@localhost:55432/gamelog_test?schema=public';
const parsed = new URL(databaseUrl);
if (!['localhost', '127.0.0.1'].includes(parsed.hostname) || !parsed.pathname.endsWith('_test'))
  throw new Error('E2E tests require a local database whose name ends in _test.');

export default defineConfig({
  testDir: './apps/api/e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 90_000,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5174',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
  },
  webServer: [
    {
      command: 'pnpm --filter @gamelog/api dev',
      url: 'http://127.0.0.1:3101/api/v1/ready',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: 'test',
        TEST_CATALOG: 'true',
        PORT: '3101',
        HOST: '127.0.0.1',
        WEB_ORIGIN: 'http://127.0.0.1:5174',
        DATABASE_URL: databaseUrl,
        DIRECT_URL: databaseUrl,
        ACCESS_TOKEN_SECRET: 'test-only-secret-with-more-than-thirty-two-characters',
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: '1025',
      },
    },
    {
      command: 'pnpm --filter @gamelog/web exec vite --host 127.0.0.1 --port 5174 --strictPort',
      url: 'http://127.0.0.1:5174',
      reuseExistingServer: false,
      timeout: 60_000,
      env: { VITE_API_TARGET: 'http://127.0.0.1:3101' },
    },
  ],
});
