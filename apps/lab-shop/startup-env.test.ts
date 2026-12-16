import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';

const tsx = join(import.meta.dirname, '..', '..', 'node_modules', '.bin', 'tsx');
const serverPath = join(import.meta.dirname, 'server.ts');

test('REP-038: thiếu LAB_SECRET thì app lab không khởi động được, thông báo nêu đúng tên biến', () => {
  const res = spawnSync(tsx, [serverPath], {
    env: { PATH: process.env.PATH ?? '', LAB_ID: 'ch01-orders-idor' },
    encoding: 'utf8',
  });
  assert.notEqual(res.status, 0, 'app lab phải thoát khác 0 khi thiếu LAB_SECRET');
  assert.match(res.stderr, /LAB_SECRET/);
});

test('REP-038: thiếu LAB_ID thì app lab không khởi động được, thông báo nêu đúng tên biến', () => {
  const res = spawnSync(tsx, [serverPath], {
    env: { PATH: process.env.PATH ?? '', LAB_SECRET: 'x'.repeat(32) },
    encoding: 'utf8',
  });
  assert.notEqual(res.status, 0, 'app lab phải thoát khác 0 khi thiếu LAB_ID');
  assert.match(res.stderr, /LAB_ID/);
});
