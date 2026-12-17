import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const FORBIDDEN: readonly [string, RegExp][] = [
  ['firebase-admin', /firebase-admin/],
  ['better-sqlite3', /better-sqlite3/],
  ['express', /['"]express['"]/],
  ['node:crypto', /node:crypto/],
  ['node:fs', /node:fs/],
  ['node:child_process', /node:child_process/],
  ['/core/', /\/core\//],
  ['core/crypto', /core\/crypto/],
  ['MASTER_SECRET', /\bMASTER_SECRET\b/],
  ['LAB_SECRET', /\bLAB_SECRET\b/],
  ['LAB_SECRETS_JSON', /\bLAB_SECRETS_JSON\b/],
  ['labSecret', /\blabSecret\b/],
  ['flagFor', /\bflagFor\b/],
  ['verifyFlag', /\bverifyFlag\b/],
  ['apps/portal', /apps\/portal/],
  ['apps/lab-shop', /apps\/lab-shop/],
  ['apps/orchestrator', /apps\/orchestrator/],
];

function collectTsFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsFiles(full));
    else if (
      /\.(ts|tsx|js|jsx|mjs)$/.test(entry.name) &&
      !/\.test\.(ts|tsx|js|mjs)$/.test(entry.name)
    ) {
      out.push(full);
    }
  }
  return out;
}

test('API-003 / FLG-007 / FLG-034 / FLG-035: client apps/web không import module chỉ-server hay hàm flag/MASTER_SECRET', () => {
  const roots = ['apps/web/app', 'apps/web/components', 'apps/web/lib'];
  const files = roots.flatMap((r) => collectTsFiles(join(process.cwd(), r)));
  assert.ok(files.length > 0, 'phải tìm thấy ít nhất một file client');

  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const [label, re] of FORBIDDEN) {
      assert.equal(re.test(src), false, `Phát hiện "${label}" trong client file ${f}`);
    }
  }

  // Also inspect built Next.js client chunks if present on disk.
  const builtChunks = collectTsFiles(join(process.cwd(), 'apps/web/.next/static'));
  const bundleForbidden: readonly [string, RegExp][] = [
    ['MASTER_SECRET', /\bMASTER_SECRET\b/],
    ['LAB_SECRETS_JSON', /\bLAB_SECRETS_JSON\b/],
    ['flagFor', /\bflagFor\b/],
    ['labSecret', /\blabSecret\b/],
  ];
  for (const f of builtChunks) {
    const src = readFileSync(f, 'utf8');
    for (const [label, re] of bundleForbidden) {
      assert.equal(re.test(src), false, `Phát hiện "${label}" trong client bundle ${f}`);
    }
  }
});
