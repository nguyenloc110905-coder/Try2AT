import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COLOR_TOKENS,
  RADIUS_TOKENS,
  SHADOW_TOKENS,
  SPACE_TOKENS,
  TEXT_TOKENS,
  THEME_COLOR_DARK,
  THEME_COLOR_LIGHT,
} from './lib/tokens.ts';

test('DSN-010: mọi nhóm token đều ánh xạ sang biến CSS chuẩn', () => {
  const groups = [COLOR_TOKENS, SPACE_TOKENS, RADIUS_TOKENS, SHADOW_TOKENS, TEXT_TOKENS];
  for (const group of groups) {
    for (const value of Object.values(group)) {
      assert.match(value, /^var\(--[a-z0-9-]+\)$/);
    }
  }
  assert.match(THEME_COLOR_DARK, /^#[0-9a-f]{6}$/i);
  assert.match(THEME_COLOR_LIGHT, /^#[0-9a-f]{6}$/i);
});
