import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LAB_SPEC_VERSION, loadLab } from './spec.ts';

test('CON-005: loadLab đọc trường version từ ch01-orders-idor', () => {
  const spec = loadLab('ch01-orders-idor');
  assert.equal(spec.version, LAB_SPEC_VERSION);
});

test('CON-005: lab cũ thiếu version vẫn nạp được với giá trị mặc định 1', async () => {
  const prev = process.env.LABS_DIR;
  const root = mkdtempSync(join(tmpdir(), 'try2at-spec-'));
  try {
    const dir = join(root, 'legacy-lab');
    mkdirSync(dir);
    for (const f of ['seed.ts', 'hints.md', 'verify.intended.ts', 'verify.negative.ts']) {
      writeFileSync(join(dir, f), '');
    }
    writeFileSync(
      join(dir, 'lab.yaml'),
      [
        'id: legacy-lab',
        'chapter: 1',
        'class: A',
        'template: shop',
        'theme: minimart',
        'mode: guided',
        'title: Legacy',
        'seed: seed.ts',
        'flag: hmac',
        'hints: hints.md',
        'verify:',
        '  intended: verify.intended.ts',
        '  negative: verify.negative.ts',
      ].join('\n'),
    );
    process.env.LABS_DIR = root;
    const { loadLab: loadIsolated } = await import(`./spec.ts?t=${Date.now()}`);
    const spec = loadIsolated('legacy-lab');
    assert.equal(spec.version, 1);

    writeFileSync(
      join(dir, 'lab.yaml'),
      'version: 0\nid: legacy-lab\nchapter: 1\nclass: A\ntemplate: shop\ntheme: minimart\nmode: guided\ntitle: Legacy\nseed: seed.ts\nflag: hmac\nhints: hints.md\nverify:\n  intended: verify.intended.ts\n  negative: verify.negative.ts\n',
    );
    assert.throws(() => loadIsolated('legacy-lab'), /version/);
  } finally {
    if (prev === undefined) delete process.env.LABS_DIR;
    else process.env.LABS_DIR = prev;
    rmSync(root, { recursive: true, force: true });
  }
});
