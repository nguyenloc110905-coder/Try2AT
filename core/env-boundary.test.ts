import assert from 'node:assert/strict';
import test from 'node:test';
import { Linter } from 'eslint';
// @ts-expect-error eslint.config.js là file cấu hình JS thuần (không build), không có .d.ts riêng.
import config from '../eslint.config.js';

const linter = new Linter();

function lint(code: string, filename: string) {
  return linter.verify(code, config, filename);
}

test('REP-039: đọc biến bí mật (không có tiền tố NEXT_PUBLIC_) trong mã client apps/web bị lint chặn', () => {
  for (const filename of [
    'apps/web/app/page.tsx',
    'apps/web/components/LoginPanel.tsx',
    'apps/web/lib/api.ts',
    'apps/web/lib.ts',
    'apps/web/middleware.ts',
  ]) {
    const messages = lint('export const x = process.env.MASTER_SECRET;', filename);
    assert.ok(
      messages.some((m) => m.ruleId === 'no-restricted-syntax'),
      `không bị chặn trong ${filename}`,
    );
  }
});

test('REP-039: biến công khai NEXT_PUBLIC_* và NODE_ENV vẫn đọc được bình thường trong mã client', () => {
  const okPublic = lint(
    'export const x = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;',
    'apps/web/lib/api.ts',
  );
  assert.ok(!okPublic.some((m) => m.ruleId === 'no-restricted-syntax'));

  const okNodeEnv = lint('export const x = process.env.NODE_ENV;', 'apps/web/lib/api.ts');
  assert.ok(!okNodeEnv.some((m) => m.ruleId === 'no-restricted-syntax'));
});

test('REP-039: luật chỉ áp cho mã client, không áp cho next.config.mjs (cấu hình chạy ở Node lúc build)', () => {
  const messages = lint('const x = process.env.PORTAL_URL;', 'apps/web/next.config.mjs');
  assert.ok(!messages.some((m) => m.ruleId === 'no-restricted-syntax'));
});

test('REP-039: biến bí mật chỉ đọc được ở các module server (portal/core), không bị luật này chạm tới', () => {
  const messages = lint('export const x = process.env.MASTER_SECRET;', 'apps/portal/config.ts');
  assert.ok(!messages.some((m) => m.ruleId === 'no-restricted-syntax'));
});
