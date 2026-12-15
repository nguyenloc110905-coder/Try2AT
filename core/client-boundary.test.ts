import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const FORBIDDEN = [
  'firebase-admin',
  'better-sqlite3',
  'express',
  'node:crypto',
  'node:fs',
  'node:child_process',
  '/core/',
  'apps/portal',
  'apps/lab-shop',
  'apps/orchestrator',
];

function collectTsFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsFiles(full));
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test('API-003: client apps/web không import firebase-admin hay module chỉ-server', () => {
  const roots = ['apps/web/app', 'apps/web/components', 'apps/web/lib'];
  const files = roots.flatMap((r) => collectTsFiles(join(process.cwd(), r)));
  assert.ok(files.length > 0, 'phải tìm thấy ít nhất một file client');

  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const bad of FORBIDDEN) {
      assert.equal(src.includes(bad), false, `Phát hiện "${bad}" trong client file ${f}`);
    }
  }
});
