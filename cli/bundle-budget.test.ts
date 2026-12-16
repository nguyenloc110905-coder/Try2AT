import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { evaluateBundleBudget } from './bundle-budget.ts';

test('REP-048: phát cảnh báo khi vượt ngưỡng chunk hoặc tổng kích thước', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-budget-'));
  try {
    const payload = randomBytes(2048).toString('hex');
    writeFileSync(join(dir, 'big.js'), `const s = "${payload}"; console.log(s);`);

    const over = evaluateBundleBudget(dir, { maxTotalGzipBytes: 500, maxChunkGzipBytes: 400 });
    assert.equal(over.warnings.length, 2);
    assert.match(over.warnings[0] ?? '', /big\.js/);
    assert.match(over.warnings[1] ?? '', /tổng kích thước bundle/);

    const ok = evaluateBundleBudget(dir, {
      maxTotalGzipBytes: 100 * 1024,
      maxChunkGzipBytes: 100 * 1024,
    });
    assert.equal(ok.warnings.length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
