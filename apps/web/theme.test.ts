import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveEffectiveTheme } from './lib/theme.ts';

test('DSN-053: chưa chọn gì thì theo hệ điều hành, đã chọn thì ưu tiên lựa chọn người dùng', () => {
  assert.equal(resolveEffectiveTheme(null, true), 'light');
  assert.equal(resolveEffectiveTheme(null, false), 'dark');
  assert.equal(resolveEffectiveTheme('system', true), 'light');
  assert.equal(resolveEffectiveTheme('dark', true), 'dark');
  assert.equal(resolveEffectiveTheme('light', false), 'light');
});
