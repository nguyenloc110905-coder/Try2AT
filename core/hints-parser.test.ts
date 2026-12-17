import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { conditions, emptyProgress, noteIsValid, parseHints, unlockedLevel } from './hints.ts';

test('QAT-014: parseHints tách đúng 5 mức L0..L4 từ hints.md', () => {
  const dir = mkdtempSync(join(tmpdir(), 'try2at-hparse-'));
  try {
    const f = join(dir, 'hints.md');
    writeFileSync(f, '## L0\nMức 0\n## L1\nMức 1\n## L2\nMức 2\n## L3\nMức 3\n## L4\nMức 4\n');
    assert.deepEqual(parseHints(f), ['Mức 0', 'Mức 1', 'Mức 2', 'Mức 3', 'Mức 4']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('QAT-012: unlockedLevel và noteIsValid đúng cho mọi ngưỡng L1..L4', () => {
  const t0 = 1_700_000_000_000;
  assert.equal(unlockedLevel(emptyProgress(), 0, t0), 1);

  // Mở L2 bằng wrongSubmits >= 5
  const byWrongs = { ...emptyProgress(), firstOpenAt: t0, wrongSubmits: 5 };
  assert.equal(unlockedLevel(byWrongs, 0, t0), 2);

  // Mở L3 khi đã mở L2 và có ghi chú >= 3 dòng hợp lệ
  assert.equal(noteIsValid('a\nb\nc'), false); // mỗi dòng >3 ký tự
  assert.equal(noteIsValid('dòng một\ndòng hai\ndòng ba'), true);
  assert.equal(unlockedLevel(byWrongs, 1, t0), 3);

  // Mở L4 sau 7 ngày hoặc khi solvedAt
  assert.equal(unlockedLevel(byWrongs, 0, t0 + 7 * 86400_000), 4);
  assert.equal(unlockedLevel({ ...emptyProgress(), solvedAt: t0 }, 0, t0), 4);

  const cond = conditions(byWrongs, 1);
  assert.match(cond.L2.have, /5 wrong submits/);
  assert.match(cond.L3.have, /1 valid note/);
});
