import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: '.',
  testMatch: 'traffic-clear-race.spec.ts',
  workers: 1,
  use: { channel: 'chrome' },
});
