import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FLAG_ANY_PATTERN } from '../core/crypto.ts';
import { listLabIds, loadLab } from '../core/spec.ts';
import { runCreateCli } from './lab-create.ts';
import { assertHintsValid } from './lab-hints-lint.ts';
import { assertUniqueLabIds } from './lab-unique.ts';
import { assert, withLab, type Ctx } from './harness.ts';

const [cmd, ...args] = process.argv.slice(2);
const MASTER = process.env.MASTER_SECRET ?? 'verify-only-secret-not-used-in-prod';

/**
 * FLG-037 / FLG-038 / FLG-039: Universal initial-state flag-leakage check executed for every lab.
 * Proves that neither seed data, unauthenticated entry pages, nor initial authenticated HTML source
 * ever leaks the tenant's flag or any `FLAG{...}` literal.
 */
async function verifyNoInitialFlagLeak(seedFile: string, ctx: Ctx) {
  const seedSrc = readFileSync(seedFile, 'utf8');
  assert(!seedSrc.includes('flagFor'), 'FLG-039: seed.ts must not call flagFor');
  assert(
    !new RegExp(FLAG_ANY_PATTERN.source).test(seedSrc),
    'FLG-039: seed.ts must not contain a flag',
  );

  const anonRes = await ctx.anon().get('/');
  assert(
    !new RegExp(FLAG_ANY_PATTERN.source).test(anonRes.text),
    'FLG-037/038: unauthenticated / response must not contain any flag',
  );

  const user = await ctx.enter('u_initial_check');
  const expectedFlag = ctx.flag('u_initial_check');
  for (const path of ['/', '/account']) {
    const res = await user.get(path);
    assert(
      !res.text.includes(expectedFlag) && !new RegExp(FLAG_ANY_PATTERN.source).test(res.text),
      `FLG-037/038: initial ${path} HTML source must not leak the tenant flag`,
    );
  }
}

async function verifyOne(id: string) {
  const spec = loadLab(id);
  const t0 = Date.now();
  try {
    await withLab(spec, MASTER, (ctx) => verifyNoInitialFlagLeak(join(spec.dir, spec.seed), ctx));
    console.log(`  ✓ ${id} initial-flag-check`);
  } catch (e: any) {
    console.log(`  ✗ ${id} initial-flag-check: ${e.message}`);
    return {
      ok: false,
      ms: Date.now() - t0,
      failed: 'initial-flag-check',
      error: e.message as string,
    };
  }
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
