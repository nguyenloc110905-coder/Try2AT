import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';

const tsx = join(import.meta.dirname, '..', '..', 'node_modules', '.bin', 'tsx');
const serverPath = join(import.meta.dirname, 'server.ts');

test('REP-038: thiếu MASTER_SECRET thì portal không khởi động được, thông báo nêu đúng tên biến', () => {
  const res = spawnSync(tsx, [serverPath], {
    env: { PATH: process.env.PATH ?? '' },
    encoding: 'utf8',
  });
  assert.notEqual(res.status, 0, 'portal phải thoát khác 0 khi thiếu MASTER_SECRET');
  assert.match(res.stderr, /MASTER_SECRET/);
});
