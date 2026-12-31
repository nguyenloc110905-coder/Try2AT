import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: '.',
  testMatch: 'scratchpad-conflict.spec.ts',
  workers: 1,
  use: { channel: 'chrome' },
});
