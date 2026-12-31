import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: '.',
  testMatch: 'use-api-race.spec.ts',
  workers: 1,
  use: { channel: 'chrome' },
});
