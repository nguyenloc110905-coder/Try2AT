import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { scaffoldTheme } from '../../../cli/theme.ts';
import {
  FALLBACK_PRODUCT_IMAGE,
  contrastRatio,
  hasVietnameseSafeFont,
  resolveThemeCss,
  type ThemeTokens,
} from './tokens.ts';

describe('THM-002/003/004/006/028/030/031/032: token theme, tương phản & tiếng Việt', () => {
  it('mọi theme hiện có đạt tương phản >= 4.5 và dùng font an toàn tiếng Việt', () => {
    const dir = import.meta.dirname;
    const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
    assert.ok(files.length >= 1);
    for (const f of files) {
      const t = JSON.parse(readFileSync(join(dir, f), 'utf8')) as ThemeTokens;
      assert.ok(contrastRatio(t.fg, t.bg) >= 4.5, `${f} tương phản thấp`);
      assert.ok(hasVietnameseSafeFont(t.font), `${f} font không hỗ trợ tiếng Việt`);
      const css = resolveThemeCss(t);
      assert.ok(
        css.includes('--bg:') &&
          css.includes('--fs-base:') &&
          css.includes('--sp-md:') &&
          css.includes('--rd-md:'),
      );
    }
    assert.ok(FALLBACK_PRODUCT_IMAGE.startsWith('data:image/svg+xml'));
  });

  it('scaffoldTheme tạo theme hợp lệ và chặn màu thiếu tương phản', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'thm-'));
    try {
      const out = scaffoldTheme('techshop', { brand: 'TechShop' }, tmp);
      const parsed = JSON.parse(readFileSync(out, 'utf8')) as ThemeTokens;
      assert.equal(parsed.brand, 'TechShop');
      assert.throws(() => scaffoldTheme('bad', { bg: '#ffffff', fg: '#eeeeee' }, tmp), /WCAG AA/);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
