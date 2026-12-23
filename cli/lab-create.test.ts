import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scaffoldLab } from './lab-create.ts';

test('CON-028: scaffoldLab sinh đủ file và qua kiểm tra định dạng loadLab', async () => {
  const prev = process.env.LABS_DIR;
  const root = mkdtempSync(join(tmpdir(), 'try2at-create-'));
  try {
    process.env.LABS_DIR = root;
    const dir = scaffoldLab({
      id: 'ch02-xss-reflected',
      chapter: 2,
      labClass: 'A',
      template: 'shop',
      theme: 'minimart',
      mode: 'guided',
      title: 'Phản xạ XSS trong tìm kiếm',
      tags: ['xss'],
      labsDir: root,
    });
    for (const f of [
      'lab.yaml',
      'seed.ts',
      'brief.md',
      'hints.md',
      'verify.intended.ts',
      'verify.negative.ts',
    ]) {
      assert.equal(existsSync(join(dir, f)), true, `thiếu file ${f}`);
    }
    const { loadLab } = await import(`../core/spec.ts?t=${Date.now()}`);
    const spec = loadLab('ch02-xss-reflected');
    assert.equal(spec.id, 'ch02-xss-reflected');
    assert.equal(spec.chapter, 2);
    assert.deepEqual(spec.tags, ['xss']);
  } finally {
    if (prev === undefined) delete process.env.LABS_DIR;
    else process.env.LABS_DIR = prev;
    rmSync(root, { recursive: true, force: true });
  }
});
