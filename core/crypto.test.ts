import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { flagFor, labSecret } from './crypto.ts';

const MASTER = 'm'.repeat(40);

describe('labSecret secretVersion (PLN-003)', () => {
  it('phiên bản 1 giữ nguyên công thức cũ, flag đã phát hành không đổi', () => {
    assert.equal(labSecret(MASTER, 'ch01-a'), labSecret(MASTER, 'ch01-a', 1));
  });

  it('tăng version thì secret và flag của lab đó đổi', () => {
    assert.notEqual(labSecret(MASTER, 'ch01-a', 2), labSecret(MASTER, 'ch01-a', 1));
    assert.notEqual(flagFor(labSecret(MASTER, 'ch01-a', 2), 'u1'), flagFor(labSecret(MASTER, 'ch01-a', 1), 'u1'));
  });

  it('xoay lab A không làm đổi secret của lab B', () => {
    assert.equal(labSecret(MASTER, 'ch01-b', 1), labSecret(MASTER, 'ch01-b'));
  });

  it('version không hợp lệ bị từ chối', () => {
    for (const v of [0, -1, 1.5, NaN]) assert.throws(() => labSecret(MASTER, 'x', v));
  });
});
