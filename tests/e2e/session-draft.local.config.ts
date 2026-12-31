import { defineConfig } from '@playwright/test';
if (!process.env.E2E_STORE_FILE)
  throw new Error('E2E_STORE_FILE must point to a disposable local test store');
export default defineConfig({
  testDir: '.',
  testMatch: 'account-session-draft.spec.ts',
  workers: 1,
  use: { baseURL: 'http://localhost:3001', channel: 'chrome' },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3001',
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      INVITES: 'audit-a:u_audit_a:Alice,audit-b:u_audit_b:Bob',
      STORE: 'memory',
      STORE_FILE: process.env.E2E_STORE_FILE,
    },
  },
});
