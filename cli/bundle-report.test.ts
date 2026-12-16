import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { analyzeBundleDir, formatBytes, renderReport } from './bundle-report.ts';

test('REP-047: analyzeBundleDir sắp xếp chunk nặng nhất và gom nhóm theo package', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-report-'));
  try {
    mkdirSync(join(dir, 'chunks'), { recursive: true });
    writeFileSync(join(dir, 'chunks', 'small.js'), 'console.log("hi");');
    writeFileSync(
      join(dir, 'chunks', 'vendor.js'),
      `/* firebase */ const x = "${'a'.repeat(5000)}"; console.log(x);`,
    );
    const report = analyzeBundleDir(dir);
    assert.equal(report.assets.length, 2);
    assert.equal(report.assets[0]?.file, 'chunks/vendor.js');
    assert.equal(report.heaviestPackages[0]?.name, 'firebase');
    const text = renderReport(report);
    assert.match(text, /chunks\/vendor\.js/);
    assert.match(text, /firebase/);
    assert.equal(formatBytes(512), '512 B');
    assert.equal(formatBytes(2048), '2.0 KB');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
