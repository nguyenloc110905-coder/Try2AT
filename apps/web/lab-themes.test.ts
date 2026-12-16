import assert from 'node:assert/strict';
import test from 'node:test';
import { LAB_THEMES, contrastRatio } from './lib/lab-themes';

test('THM-029: có đủ 4 theme khác biệt rõ rệt và đạt tương phản WCAG AA (>= 4.5)', () => {
  assert.equal(LAB_THEMES.length, 4);
  const accents = new Set(LAB_THEMES.map((t) => t.accent));
  const bgs = new Set(LAB_THEMES.map((t) => t.bg));
  assert.equal(accents.size, 4, 'Mỗi theme phải có màu nhấn khác nhau');
  assert.equal(bgs.size, 4, 'Mỗi theme phải có màu nền khác nhau');

  for (const t of LAB_THEMES) {
    assert.ok(contrastRatio(t.fg, t.bg) >= 4.5, `${t.id}: fg/bg contrast < 4.5`);
    assert.ok(contrastRatio(t.accentInk, t.accent) >= 4.5, `${t.id}: accent button contrast < 4.5`);
    assert.ok(t.sampleItems.length >= 2, `${t.id}: cần ít nhất 2 sản phẩm mẫu`);
  }
});
