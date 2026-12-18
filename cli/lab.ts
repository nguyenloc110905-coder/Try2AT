import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FLAG_ANY_PATTERN, flagFor } from '../core/crypto.ts';
import {
  listLabIds,
  loadLab,
  validateAllLabs,
  validateLabDirectory,
  type LabSpec,
  type VerifierLabReport,
  type VerifierRunReport,
  type VerifierStageName,
  type VerifierStageResult,
} from '../core/spec.ts';
import { runCreateCli } from './lab-create.ts';
import { assert, runCrossTenantIsolationCheck, withLab, type Ctx } from './harness.ts';
import { appendVerifierHistory, toHealthJson, writeVerifierReport } from './verifier-report.ts';

const DEFAULT_MASTER = process.env.MASTER_SECRET ?? 'verify-only-secret-not-used-in-prod';
const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_BUDGET_MS = 120_000;
const DEFAULT_CONCURRENCY = 4;
const MIN_CONCURRENCY = 1;
const MAX_CONCURRENCY = 8;

let importSeq = 0;

/** Clamp verifier worker pool concurrency to the safe `[1, 8]` range. */
export function clampConcurrency(value: number): number {
  return Math.min(MAX_CONCURRENCY, Math.max(MIN_CONCURRENCY, Math.trunc(value)));
}

/**
 * Resolve verifier concurrency from CLI `--concurrency` flag, `VERIFY_CONCURRENCY` env var,
 * or default `4`, clamped to `[1, 8]`. Returns `null` when an explicit CLI flag is non-numeric.
 */
export function resolveVerifyConcurrency(
  cliRaw?: string,
  envRaw: string | undefined = process.env.VERIFY_CONCURRENCY,
): number | null {
  if (cliRaw !== undefined) {
    const trimmed = cliRaw.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return null;
    return clampConcurrency(parsed);
  }
  if (envRaw !== undefined && envRaw.trim() !== '') {
    const parsed = Number(envRaw.trim());
    if (Number.isFinite(parsed)) return clampConcurrency(parsed);
  }
  return DEFAULT_CONCURRENCY;
}

export interface VerifyOptions {
  master?: string;
  labsDir?: string;
  timeoutMs?: number;
  retries?: number;
  concurrency?: number;
  budgetMs?: number;
  quiet?: boolean;
}

function getOption(args: string[], flag: string): string | undefined {
  const prefix = `${flag}=`;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith(prefix)) {
      return a.slice(prefix.length);
    }
    if (a === flag) {
      if (i + 1 >= args.length) return undefined;
      const next = args[i + 1];
      return next.startsWith('--') ? undefined : next;
    }
  }
  return undefined;
}

function getPositionalArgs(args: string[], valueFlags: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (valueFlags.includes(a)) {
      i++;
      continue;
    }
    if (!a.startsWith('--')) out.push(a);
  }
  return out;
}

/**
 * Stage 2 (`initial-zero-flag`, FLG-037/038/039, VER-020):
 * Proves that seed data, unauthenticated entry pages, and initial authenticated HTML
 * never leak the tenant's flag or any `FLAG{...}` literal.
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

async function runStageWithRetries(
  stage: VerifierStageName,
  retries: number,
  fn: () => Promise<void>,
): Promise<VerifierStageResult> {
  const t0 = Date.now();
  const maxAttempts = Math.max(1, 1 + retries);
  let lastErr: string | undefined;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await fn();
      return {
        stage,
        ok: true,
        durationMs: Date.now() - t0,
        attempts: attempt,
      };
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
    }
  }
  return {
    stage,
    ok: false,
    durationMs: Date.now() - t0,
    attempts: maxAttempts,
    error: lastErr ?? 'unknown verification error',
  };
}

/**
 * 4-stage Auto Lab Verifier pipeline for a single lab (`VER-002`..`VER-031`):
 *   1. `contract-lint`: schema, 7 required files, hints L0-L4 anti-spoiler, no hardcoded flags, `// VULN(...)` marker
 *   2. `initial-zero-flag`: seed & initial HTML/unauthenticated zero-flag check
 *   3. `intended`: positive exploit verification + deterministic per-tenant flag derivation check
 *   4. `negative-isolation`: lab `verify.negative.ts` + universal cross-tenant isolation & reset check
 */
export async function verifyLab(id: string, opts: VerifyOptions = {}): Promise<VerifierLabReport> {
  const t0 = Date.now();
  const master = opts.master ?? DEFAULT_MASTER;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const retries = Math.max(0, opts.retries ?? 0);
  const stages: VerifierStageResult[] = [];
  const log = (msg: string) => {
    if (!opts.quiet) console.log(msg);
  };

  let spec: LabSpec | undefined;

  // Stage 1: Contract & Lint check
  const stage1 = await runStageWithRetries('contract-lint', 0, async () => {
    const check = validateLabDirectory(id, { labsDir: opts.labsDir, strictId: true });
    if (!check.ok || !check.spec) {
      const msg = check.issues
        .filter((i) => i.severity === 'error')
        .map((i) => i.message)
        .join('; ');
      throw new Error(msg || `contract validation failed for ${id}`);
    }
    spec = check.spec;
  });
  stages.push(stage1);
  if (!stage1.ok || !spec) {
    log(`  ✗ ${id} contract-lint: ${stage1.error}`);
    return {
      id,
      ok: false,
      durationMs: Date.now() - t0,
      retries: 0,
      flaky: false,
      failedStage: 'contract-lint',
      error: stage1.error,
      stages,
      verifiedAt: new Date().toISOString(),
    };
  }
  log(`  ✓ ${id} contract-lint`);

  const activeSpec = spec;

  // Stage 2: Initial-state zero-flag check
  const stage2 = await runStageWithRetries('initial-zero-flag', retries, async () => {
    await withLab(
      activeSpec,
      master,
      (ctx) => verifyNoInitialFlagLeak(join(activeSpec.dir, activeSpec.seed), ctx),
      { timeoutMs },
    );
  });
  stages.push(stage2);
  if (!stage2.ok) {
    log(`  ✗ ${id} initial-zero-flag: ${stage2.error}`);
    return {
      id,
      ok: false,
      durationMs: Date.now() - t0,
      retries: stages.reduce((sum, s) => sum + Math.max(0, s.attempts - 1), 0),
      flaky: false,
      failedStage: 'initial-zero-flag',
      error: stage2.error,
      stages,
      verifiedAt: new Date().toISOString(),
    };
  }
  log(`  ✓ ${id} initial-zero-flag`);

  // Stage 3: verify.intended + deterministic tenant flag derivation check
  const stage3 = await runStageWithRetries('intended', retries, async () => {
    const mod = await import(
      `${pathToFileURL(join(activeSpec.dir, activeSpec.verify.intended)).href}?t=${Date.now()}-${++importSeq}`
    );
    assert(
      typeof mod.default === 'function',
      `${activeSpec.verify.intended} must export default function`,
    );
    await withLab(
      activeSpec,
      master,
      async (ctx) => {
        // VER-005 / VER-015: verify deterministic tenant flag derivation via core/crypto.
        const expected = flagFor(ctx.secret, 'u_student1');
        assert(ctx.flag('u_student1') === expected, 'ctx.flag must match flagFor(secret, uid)');
        assert(
          ctx.flag('u_student1') !== ctx.flag('u_student2'),
          'distinct userIds must derive distinct flags',
        );
        await mod.default(ctx);
      },
      { timeoutMs },
    );
  });
  stages.push(stage3);
  if (!stage3.ok) {
    log(`  ✗ ${id} intended: ${stage3.error}`);
    return {
      id,
      ok: false,
      durationMs: Date.now() - t0,
      retries: stages.reduce((sum, s) => sum + Math.max(0, s.attempts - 1), 0),
      flaky: false,
      failedStage: 'intended',
      error: stage3.error,
      stages,
      verifiedAt: new Date().toISOString(),
    };
  }
  log(`  ✓ ${id} intended`);

  // Stage 4: verify.negative + universal cross-tenant isolation check
  const stage4 = await runStageWithRetries('negative-isolation', retries, async () => {
    const mod = await import(
      `${pathToFileURL(join(activeSpec.dir, activeSpec.verify.negative)).href}?t=${Date.now()}-${++importSeq}`
    );
    assert(
      typeof mod.default === 'function',
      `${activeSpec.verify.negative} must export default function`,
    );
    await withLab(
      activeSpec,
      master,
      async (ctx) => {
        await mod.default(ctx);
        if (activeSpec.class === 'A') {
          await runCrossTenantIsolationCheck(ctx, activeSpec);
        }
      },
      { timeoutMs },
    );
  });
  stages.push(stage4);
  const totalRetries = stages.reduce((sum, s) => sum + Math.max(0, s.attempts - 1), 0);
  if (!stage4.ok) {
    log(`  ✗ ${id} negative-isolation: ${stage4.error}`);
    return {
      id,
      ok: false,
      durationMs: Date.now() - t0,
      retries: totalRetries,
      flaky: false,
      failedStage: 'negative-isolation',
      error: stage4.error,
      stages,
      verifiedAt: new Date().toISOString(),
    };
  }
  log(`  ✓ ${id} negative-isolation`);

  const durationMs = Date.now() - t0;
  return {
    id,
    ok: true,
    durationMs,
    retries: totalRetries,
    flaky: totalRetries > 0,
    stages,
    verifiedAt: new Date().toISOString(),
  };
}

/**
 * Run the 4-stage verifier across a list of labs with a bounded async worker pool (`VER-007`),
 * preserving deterministic `spec.id` ordering in both console output and structured reports.
 */
export async function verifyLabs(
  ids: readonly string[],
  opts: VerifyOptions = {},
): Promise<VerifierRunReport> {
  const t0 = Date.now();
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const durationBudgetMs = opts.budgetMs ?? DEFAULT_BUDGET_MS;
  const concurrency = clampConcurrency(opts.concurrency ?? DEFAULT_CONCURRENCY);
  const orderedIds = [...ids].sort((a, b) => a.localeCompare(b));
  const reports: VerifierLabReport[] = new Array(orderedIds.length);
  const workerOpts: VerifyOptions = { ...opts, quiet: true };

  let nextIdx = 0;
  const worker = async () => {
    while (true) {
      const idx = nextIdx++;
      if (idx >= orderedIds.length) return;
      const id = orderedIds[idx];
      reports[idx] = await verifyLab(id, workerOpts);
    }
  };

  if (orderedIds.length > 0) {
    const poolSize = Math.min(concurrency, orderedIds.length);
    await Promise.all(Array.from({ length: poolSize }, () => worker()));
  }

  if (!opts.quiet) {
    for (const lab of reports) {
      console.log(`verify ${lab.id} (${lab.durationMs}ms)`);
      for (const stage of lab.stages) {
        if (stage.ok) {
          console.log(`  ✓ ${lab.id} ${stage.stage}`);
        } else {
          console.log(`  ✗ ${lab.id} ${stage.stage}: ${stage.error}`);
        }
      }
    }
  }

  const durationMs = Date.now() - t0;
  const passed = reports.filter((r) => r.ok).length;
  const failed = reports.length - passed;
  const flakyCount = reports.filter((r) => r.flaky).length;
  const budgetExceeded = durationMs > durationBudgetMs;

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    totalLabs: reports.length,
    passed,
    failed,
    flakyCount,
    durationMs,
    timeoutMs,
    durationBudgetMs,
    budgetExceeded,
    exitCode: failed > 0 ? 1 : 0,
    labs: reports,
  };
}

function formatTable(rows: string[][]): string {
  const widths = rows[0].map((_, col) => Math.max(...rows.map((r) => (r[col] ?? '').length)));
  return rows
    .map((r, idx) => {
      const line = r.map((cell, col) => cell.padEnd(widths[col])).join('  ');
      if (idx === 0) {
        return `${line}\n${widths.map((w) => '-'.repeat(w)).join('  ')}`;
      }
      return line;
    })
    .join('\n');
}

function printUsage(): void {
  console.log(
    [
      'Try2AT Lab Authoring & Verification CLI',
      '',
      'Usage:',
      '  lab list [--json]',
      '  lab validate [id|--all] [--json]',
      '  lab scaffold <id> --template <shop|blog|hr> --theme <theme> [--chapter N] [--class A|B|C|D] [--mode guided|capstone] [--dry-run] [--json]',
      '  lab create [<id>] [--yes]',
      '  lab verify [id|--all] [--json] [--report <path>] [--timeout-ms <ms>] [--retries <n>] [--concurrency=<n>] [--budget-ms <ms>] [--no-write-health]',
      '  lab lint',
    ].join('\n'),
  );
}

/** Execute the CLI programmatically and return deterministic exit code (`0`, `1`, or `2`). */
export async function runLabCli(argv: string[]): Promise<0 | 1 | 2> {
  const [cmd, ...args] = argv;

  if (cmd === 'list') {
    const asJson = args.includes('--json');
    const ids = listLabIds();
    const specs = ids.map((id) => loadLab(id));
    if (asJson) {
      console.log(
        JSON.stringify(
          specs.map((s) => ({
            id: s.id,
            chapter: s.chapter,
            order: s.order ?? null,
            class: s.class,
            template: s.template,
            theme: s.theme,
            mode: s.mode,
            difficulty: s.difficulty ?? 'practitioner',
            tags: s.tags,
            modules: s.modules,
            title: s.title,
          })),
          null,
          2,
        ),
      );
      return 0;
    }
    const table = formatTable([
      ['ID', 'CH', 'CLASS', 'TEMPLATE', 'THEME', 'MODE', 'TAGS'],
      ...specs.map((s) => [
        s.id,
        String(s.chapter),
        s.class,
        s.template,
        s.theme,
        s.mode,
        s.tags.join(',') || '-',
      ]),
    ]);
    console.log(table);
    return 0;
  }

  if (cmd === 'validate' || cmd === 'lint') {
    const asJson = args.includes('--json');
    const targetIds = args.includes('--all') ? [] : getPositionalArgs(args, []);

    if (targetIds.length === 0) {
      const summary = validateAllLabs();
      if (asJson) {
        console.log(JSON.stringify(summary, null, 2));
      } else {
        for (const r of summary.results) {
          if (r.ok) {
            console.log(`ok ${r.id}`);
          } else {
            console.error(`FAIL ${r.id}`);
            for (const issue of r.issues) {
              const loc = issue.file ? `${issue.file}${issue.line ? `:${issue.line}` : ''}` : '';
              console.error(
                `  [${issue.severity.toUpperCase()}] ${loc ? `${loc} ` : ''}${issue.message}`,
              );
            }
          }
        }
        for (const g of summary.globalErrors) {
          console.error(`[GLOBAL ERROR] ${g}`);
        }
      }
      return summary.ok ? 0 : 1;
    }

    const results = targetIds.map((id) => validateLabDirectory(id));
    const ok = results.every((r) => r.ok);
    if (asJson) {
      console.log(JSON.stringify({ ok, results, globalErrors: [] }, null, 2));
    } else {
      for (const r of results) {
        if (r.ok) {
          console.log(`ok ${r.id}`);
        } else {
          console.error(`FAIL ${r.id}`);
          for (const issue of r.issues) {
            const loc = issue.file ? `${issue.file}${issue.line ? `:${issue.line}` : ''}` : '';
            console.error(
              `  [${issue.severity.toUpperCase()}] ${loc ? `${loc} ` : ''}${issue.message}`,
            );
          }
        }
      }
    }
    return ok ? 0 : 1;
  }

  if (cmd === 'scaffold') {
    try {
      await runCreateCli(args, { dryRunAllowed: true });
      return 0;
    } catch (err) {
      console.error(err instanceof Error ? err.message : String(err));
      return 2;
    }
  }

  if (cmd === 'create') {
    try {
      await runCreateCli(args, { dryRunAllowed: true });
      return 0;
    } catch (err) {
      console.error(err instanceof Error ? err.message : String(err));
      return 2;
    }
  }

  if (cmd === 'verify') {
    const asJson = args.includes('--json');
    const noWriteHealth = args.includes('--no-write-health');
    const reportPath = getOption(args, '--report');
    const historyPath = getOption(args, '--history');
    const timeoutRaw = getOption(args, '--timeout-ms');
    const retriesRaw = getOption(args, '--retries');
    const concurrencyRaw = getOption(args, '--concurrency');
    const budgetRaw = getOption(args, '--budget-ms');

    const timeoutMs = timeoutRaw !== undefined ? Number(timeoutRaw) : DEFAULT_TIMEOUT_MS;
    const retries = retriesRaw !== undefined ? Number(retriesRaw) : 0;
    const concurrency = resolveVerifyConcurrency(concurrencyRaw, process.env.VERIFY_CONCURRENCY);
    const budgetMs = budgetRaw !== undefined ? Number(budgetRaw) : DEFAULT_BUDGET_MS;

    if (
      !Number.isFinite(timeoutMs) ||
      timeoutMs < 250 ||
      !Number.isFinite(retries) ||
      retries < 0 ||
      concurrency === null ||
      !Number.isFinite(budgetMs) ||
      budgetMs < 1000
    ) {
      console.error(
        'Invalid numeric flag for --timeout-ms / --retries / --concurrency / --budget-ms',
      );
      return 2;
    }

    const pos = getPositionalArgs(args, [
      '--report',
      '--history',
      '--timeout-ms',
      '--retries',
      '--concurrency',
      '--budget-ms',
    ]);
    const allIds = listLabIds();
    const ids = args.includes('--all') || pos.length === 0 ? allIds : pos;

    // Unknown lab id returns exit code 2 (config/contract error).
    const unknown = ids.filter((id) => !allIds.includes(id));
    if (unknown.length > 0) {
      console.error(`Unknown lab id(s): ${unknown.join(', ')}`);
      return 2;
    }

    const report = await verifyLabs(ids, {
      timeoutMs,
      retries,
      concurrency,
      budgetMs,
      quiet: asJson,
    });

    if (!noWriteHealth) {
      mkdirSync('data', { recursive: true });
      writeFileSync('data/health.json', JSON.stringify(toHealthJson(report), null, 2));
    }
    if (reportPath) {
      writeVerifierReport(report, reportPath);
    }
    if (historyPath) {
      appendVerifierHistory(historyPath, report);
    }

    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      const budgetNote = report.budgetExceeded
        ? ` [WARNING: exceeded budget ${report.durationBudgetMs}ms]`
        : '';
      console.log(
        report.failed
          ? `\n${report.failed}/${report.totalLabs} labs failed (${report.durationMs}ms, concurrency=${concurrency})${budgetNote}`
          : `\n${report.passed}/${report.totalLabs} labs passed (${report.durationMs}ms, concurrency=${concurrency})${budgetNote}`,
      );
    }
    return report.exitCode;
  }

  printUsage();
  return 2;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename);
if (isMain) {
  const code = await runLabCli(process.argv.slice(2));
  process.exit(code);
}
