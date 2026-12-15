import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyProgress, touch, unlockedLevel } from './hints.ts';

test('HNT-010: touch đo activeMinutes và chặn khoảng idle vượt quá 5 phút', () => {
  const t0 = 1_700_000_000_000;
  let p = touch(emptyProgress(), t0);
  assert.equal(p.activeMinutes, 0);

  // Hoạt động thực cách nhau 4 phút -> cộng đủ 4 phút
  p = touch(p, t0 + 4 * 60_000);
  assert.equal(p.activeMinutes, 4);

  // Treo tab bỏ đó 60 phút -> chỉ cộng tối đa 5 phút
  p = touch(p, t0 + 64 * 60_000);
  assert.equal(p.activeMinutes, 9);
  assert.equal(unlockedLevel(p, 0, t0 + 64 * 60_000), 1);
});

test('HNT-010: đủ 30 phút hoạt động thực mới mở khóa L2', () => {
  let t = 1_700_000_000_000;
  let p = touch(emptyProgress(), t);
  for (let i = 0; i < 6; i++) {
    t += 5 * 60_000;
    p = touch(p, t);
  }
  assert.equal(p.activeMinutes, 30);
  assert.equal(unlockedLevel(p, 0, t), 2);
});
