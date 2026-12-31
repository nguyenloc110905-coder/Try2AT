import { defineConfig } from '@playwright/test';
import path from 'node:path';

process.env.E2E_LOCAL_ADMIN_UI = '1';

export default defineConfig({
  testDir: '.',
  testMatch: 'admin-signout.spec.ts',
  workers: 1,
  use: { baseURL: 'http://localhost:3011', channel: 'chrome' },
  webServer: {
    command: 'npx next dev apps/web -p 3011',
    url: 'http://localhost:3011',
    cwd: path.resolve(import.meta.dirname, '../..'),
    reuseExistingServer: false,
    timeout: 120000,
    env: { NEXT_PUBLIC_ADMIN_SURFACE: 'local' },
  },
});
