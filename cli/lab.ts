import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { listLabIds, loadLab } from '../core/spec.ts';
import { runCreateCli } from './lab-create.ts';
import { assertHintsValid } from './lab-hints-lint.ts';
import { assertUniqueLabIds } from './lab-unique.ts';
import { withLab } from './harness.ts';

const [cmd, ...args] = process.argv.slice(2);
const MASTER = process.env.MASTER_SECRET ?? 'verify-only-secret-not-used-in-prod';

async function verifyOne(id: string) {
  const spec = loadLab(id);
  const t0 = Date.now();
  const steps: [string, string][] = [
    ['intended', spec.verify.intended],
    ['negative', spec.verify.negative],
  ];
  for (const [name, file] of steps) {
    try {
      const mod = await import(pathToFileURL(join(spec.dir, file)).href);
      await withLab(spec, MASTER, mod.default);
      console.log(`  ✓ ${id} ${name}`);
    } catch (e: any) {
      console.log(`  ✗ ${id} ${name}: ${e.message}`);
      return { ok: false, ms: Date.now() - t0, failed: name, error: e.message as string };
    }
  }
  return { ok: true, ms: Date.now() - t0 };
}

if (cmd === 'verify') {
  const ids =
    args.includes('--all') || !args.length ? listLabIds() : args.filter((a) => !a.startsWith('--'));
  const results: Record<string, unknown> = {};
  let bad = 0;
  for (const id of ids) {
    console.log(`verify ${id}`);
    const r = await verifyOne(id).catch((e) => ({ ok: false, error: String(e.message) }));
    results[id] = { ...r, at: new Date().toISOString() };
    if (!r.ok) bad++;
  }
  mkdirSync('data', { recursive: true });
  writeFileSync('data/health.json', JSON.stringify(results, null, 2)); // portal ẩn lab fail dựa vào file này
  console.log(bad ? `\n${bad}/${ids.length} lab fail` : `\n${ids.length}/${ids.length} lab xanh`);
  process.exit(bad ? 1 : 0);
} else if (cmd === 'lint') {
  assertUniqueLabIds();
  for (const id of listLabIds()) {
    const spec = loadLab(id);
    assertHintsValid(join(spec.dir, spec.hints), id);
    console.log(`ok ${id}`);
  }
} else if (cmd === 'create') {
  await runCreateCli(args);
} else {
  console.log('dùng: lab verify [--all|<id>...] | lab lint | lab create [<id>]');
  process.exit(2);
}
