import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import test from 'node:test';
import { assertNoCircularImports, buildImportGraph, findCycles } from './check-circular.ts';

test('REP-015: báo lỗi khi cố tình tạo một vòng import', () => {
  const dir = mkdtempSync(join(tmpdir(), 'try2at-circular-'));
  try {
    writeFileSync(join(dir, 'a.ts'), "import { b } from './b.ts';\nexport const a = b;\n");
    writeFileSync(join(dir, 'b.ts'), "import { a } from './a.ts';\nexport const b = 1;\n");

    const cycles = findCycles(buildImportGraph([dir]));
    assert.equal(cycles.length, 1);
    assert.deepEqual(cycles[0]!.map((f) => basename(f)).sort(), ['a.ts', 'b.ts']);
    assert.throws(() => assertNoCircularImports([dir]), /import vòng/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('REP-015: không báo lỗi khi import không tạo vòng', () => {
  const dir = mkdtempSync(join(tmpdir(), 'try2at-acyclic-'));
  try {
    writeFileSync(join(dir, 'a.ts'), "import { c } from './c.ts';\nexport const a = c;\n");
    writeFileSync(join(dir, 'c.ts'), 'export const c = 1;\n');

    assert.deepEqual(findCycles(buildImportGraph([dir])), []);
    assert.doesNotThrow(() => assertNoCircularImports([dir]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('REP-015: vòng ba file vẫn bị phát hiện', () => {
  const dir = mkdtempSync(join(tmpdir(), 'try2at-circular3-'));
  try {
    writeFileSync(join(dir, 'a.ts'), "import { c } from './c.ts';\nexport const a = c;\n");
    writeFileSync(join(dir, 'b.ts'), "import { a } from './a.ts';\nexport const b = a;\n");
    writeFileSync(join(dir, 'c.ts'), "import { b } from './b.ts';\nexport const c = b;\n");

    assert.throws(() => assertNoCircularImports([dir]), /import vòng/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
