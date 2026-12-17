import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertUniqueLabIds } from './lab-unique.ts';

test('CON-009: assertUniqueLabIds cho qua khi các lab khác id và báo lỗi khi trùng id', () => {
  const root = mkdtempSync(join(tmpdir(), 'try2at-uniq-'));
  try {
    mkdirSync(join(root, 'lab-a'));
    writeFileSync(join(root, 'lab-a', 'lab.yaml'), 'id: lab-a\n');
    mkdirSync(join(root, 'lab-b'));
    writeFileSync(join(root, 'lab-b', 'lab.yaml'), 'id: lab-b\n');
    assert.doesNotThrow(() => assertUniqueLabIds(root));

    mkdirSync(join(root, 'lab-a-copy'));
    writeFileSync(join(root, 'lab-a-copy', 'lab.yaml'), 'id: lab-a\n');
    assert.throws(() => assertUniqueLabIds(root), /trùng id lab "lab-a"/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('CON-010: báo lỗi khi id lab sai quy ước đặt tên', () => {
  const root = mkdtempSync(join(tmpdir(), 'try2at-name-'));
  try {
    mkdirSync(join(root, 'bad-lab'));
    for (const badId of ['Ch01_IDOR', 'ch01--bad', '-leading']) {
      writeFileSync(join(root, 'bad-lab', 'lab.yaml'), `id: ${badId}\n`);
      assert.throws(() => assertUniqueLabIds(root), /sai quy ước đặt tên/);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
