import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { assertHintsValid } from './lab-hints-lint.ts';

test('HNT-003: hints.md của ch01-orders-idor hợp lệ, thiếu mức L3 bị báo lỗi', () => {
  assert.doesNotThrow(() =>
    assertHintsValid(join(process.cwd(), 'labs/ch01-orders-idor/hints.md'), 'ch01-orders-idor'),
  );

  const dir = mkdtempSync(join(tmpdir(), 'try2at-hints-'));
  try {
    const bad = join(dir, 'hints.md');
    writeFileSync(bad, '## L0\na\n## L1\nb\n## L2\nc\n## L4\ne\n');
    assert.throws(() => assertHintsValid(bad, 'bad-lab'), /L3/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
