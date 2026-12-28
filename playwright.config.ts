import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// Every run gets new data. The workers share the folder through the environment.
process.env['E2E_FOLDER'] ??= mkdtempSync(join(tmpdir(), 'weddings-e2e-'));
const folder = process.env['E2E_FOLDER'];
const standins = 'http://127.0.0.1:8131';
const site = 'http://127.0.0.1:8130';

/** Settings for the servers under test. An empty ENV_FILE keeps the real .env out of it. */
const env = {
  ENV_FILE: '',
  ENVIRONMENT: 'local',
  DATABASE_URL: process.env['TEST_DATABASE_URL'] || `sqlite:///${join(folder, 'e2e.db')}`,
  STANDINS_URL: standins,
  STANDINS_DIR: folder,
  AI_REQUESTS_PER_ACCOUNT: '',
  SUPABASE_URL: '',
  SUPABASE_PUBLISHABLE_KEY: '',
  SUPABASE_SECRET_KEY: '',
  OPENROUTER_API_KEY: '',
  SENTRY_DSN: '',
  APP_URL: site,
  SMTP_HOST: '',
  WEDDING_STARTERS: '',
  LINK_SECRET: '',
  PROXIES: '0',
};

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  reporter: process.env['CI'] ? 'github' : 'list',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  workers: process.env['CI'] ? '100%' : '60%',
  use: { baseURL: site, trace: 'retain-on-failure', actionTimeout: 10_000 },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    // Every browser on an iPhone uses Safari's engine.
    { name: 'webkit', use: devices['Desktop Safari'] },
  ],
  webServer: [
    {
      command: 'uv run -m uvicorn standins.main:app --port 8131 --log-level warning',
      url: `${standins}/outbox.json`,
      env,
    },
    {
      command: `(uv run alembic upgrade head && uv run -m uvicorn backend.main:app --port 8130 --log-level warning) 2> "${join(folder, 'backend.log')}"`,
      url: `${site}/api/v1/health`,
      env,
    },
  ],
});
