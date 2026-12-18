import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  LAB_SPEC_VERSION,
  loadLab,
  validateAllLabs,
  validateLabDirectory,
  validateLabYaml,
} from './spec.ts';
import { buildLabScaffold, scaffoldLab } from '../cli/lab-create.ts';
import { LabTimeoutError, runCrossTenantIsolationCheck, withLab } from '../cli/harness.ts';
import { clampConcurrency, resolveVerifyConcurrency, runLabCli, verifyLab } from '../cli/lab.ts';
import {
  appendVerifierHistory,
  detectFlakiness,
  formatJUnitXml,
  formatMarkdownReport,
  toHealthJson,
  writeVerifierReport,
  type VerifierRunReport,
} from '../cli/verifier-report.ts';

const VALID_YAML = [
  'version: 1',
  'id: ch02-sqli-filter',
  'chapter: 2',
  'order: 1',
  'class: A',
  'template: shop',
  'theme: minimart',
  'mode: guided',
  'title: SQL injection in product category filter',
  'difficulty: apprentice',
  'topic: SQL Injection',
  'tags: [sqli, database]',
  'modules: [wallet]',
  'ttlMinutes: 45',
  'estimatedMinutes: 15',
  'author: Try2AT Curriculum Team',
  'seed: seed.ts',
  'flag: hmac',
  'hints: hints.md',
  'brief: brief.md',
  'verify:',
  '  intended: verify.intended.ts',
  '  negative: verify.negative.ts',
  '',
].join('\n');

test('CON-007/CON-010: strict lab.yaml validation accepts canonical chNN IDs and rejects malformed IDs', () => {
  const ok = validateLabYaml(VALID_YAML, 'ch02-sqli-filter', { strictId: true });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.data.version, LAB_SPEC_VERSION);
    assert.equal(ok.data.ttlMinutes, 45);
    assert.deepEqual(ok.data.modules, ['wallet']);
  }

  for (const badId of ['bad-id', 'ch1-short', 'Ch02_Upper', 'ch02--double', 'ch02-trailing-']) {
    const mutated = VALID_YAML.replace('id: ch02-sqli-filter', `id: ${badId}`);
    const res = validateLabYaml(mutated, badId, { strictId: true });
    assert.equal(res.ok, false, `expected invalid id ${badId} to fail`);
    if (!res.ok) {
      assert.equal(res.issues[0].field, 'id');
      assert.equal(res.issues[0].line, 2);
    }
  }
});

test('CON-011/CON-012: enforces capstone zero-tags, Class B resources, templates, and author-safe metadata', () => {
  // Capstone with non-empty tags must fail at tags line
  const badCapstone = VALID_YAML.replace('mode: guided', 'mode: capstone');
  const capRes = validateLabYaml(badCapstone, 'ch02-sqli-filter', { strictId: true });
  assert.equal(capRes.ok, false);
  if (!capRes.ok) {
    assert.ok(capRes.issues.some((i) => i.field === 'tags' && /capstone/.test(i.message)));
  }

  // Class B without resources must fail
  const classBNoRes = VALID_YAML.replace('class: A', 'class: B').replace(
    'flag: hmac',
    'flag: container-env',
  );
  const bFail = validateLabYaml(classBNoRes, 'ch02-sqli-filter', { strictId: true });
  assert.equal(bFail.ok, false);
  if (!bFail.ok) {
    assert.ok(bFail.issues.some((i) => i.field === 'resources'));
  }

  // Class B with resources and blog/hr templates must pass
  const classBOk = classBNoRes + 'resources:\n  cpu: "0.5"\n  memory: 256m\n  network: none\n';
  assert.equal(validateLabYaml(classBOk, 'ch02-sqli-filter', { strictId: true }).ok, true);

  for (const tpl of ['shop', 'blog', 'hr']) {
    const withTpl = VALID_YAML.replace('template: shop', `template: ${tpl}`);
    assert.equal(validateLabYaml(withTpl, 'ch02-sqli-filter', { strictId: true }).ok, true);
  }
  const badTpl = VALID_YAML.replace('template: shop', 'template: invalid-tpl');
  assert.equal(validateLabYaml(badTpl, 'ch02-sqli-filter', { strictId: true }).ok, false);

  // Author containing email or secret-like token must be rejected
  const unsafeAuthor = VALID_YAML.replace(
    'author: Try2AT Curriculum Team',
    'author: ops@example.com',
  );
  const authorRes = validateLabYaml(unsafeAuthor, 'ch02-sqli-filter', { strictId: true });
  assert.equal(authorRes.ok, false);
  if (!authorRes.ok) {
    assert.ok(authorRes.issues.some((i) => i.field === 'author'));
  }
});

test('CON-009/CON-016/CON-017: validateLabDirectory and validateAllLabs catch missing files, VULN markers, hardcoded flags, and duplicate chapter order', () => {
  const root = mkdtempSync(join(tmpdir(), 'try2at-con-all-'));
  try {
    // Scaffold two valid labs with conflicting chapter order
    scaffoldLab({
      id: 'ch03-first-lab',
      chapter: 3,
      labClass: 'A',
      template: 'blog',
      theme: 'pulseblog',
      mode: 'guided',
      title: 'First Blog XSS Lab',
      tags: ['xss'],
      labsDir: root,
    });
    scaffoldLab({
      id: 'ch03-second-lab',
      chapter: 3,
      labClass: 'A',
      template: 'hr',
      theme: 'corporate',
      mode: 'capstone',
      title: 'HR Capstone Assessment',
      labsDir: root,
    });

    // Both freshly scaffolded labs pass directory validation!
    const v1 = validateLabDirectory('ch03-first-lab', { labsDir: root });
    const v2 = validateLabDirectory('ch03-second-lab', { labsDir: root });
    assert.equal(v1.ok, true, v1.issues.map((i) => i.message).join('; '));
    assert.equal(v2.ok, true, v2.issues.map((i) => i.message).join('; '));

    // Inject duplicate order into both labs
    for (const id of ['ch03-first-lab', 'ch03-second-lab']) {
      const p = join(root, id, 'lab.yaml');
      writeFileSync(p, readFileSync(p, 'utf8') + 'order: 1\n', 'utf8');
    }
    const allOrder = validateAllLabs(root);
    assert.equal(allOrder.ok, false);
    assert.ok(allOrder.globalErrors.some((e) => e.includes('ch3#1')));

    // Break capstone by adding L2 hint + remove VULN marker + add hardcoded flag
    writeFileSync(join(root, 'ch03-second-lab', 'hints.md'), '## L2\nSpoiler hint\n', 'utf8');
    writeFileSync(
      join(root, 'ch03-second-lab', 'routes.ts'),
      `export default function registerRoutes() { const leak = 'FLAG{' + '0123456789abcdef}'; return { leak }; }\n`,
      'utf8',
    );
    const syntheticFlag = ['FLAG', '{', 'abcdef0123456789', '}'].join('');
    writeFileSync(
      join(root, 'ch03-second-lab', 'brief.md'),
      `# Broken\n${syntheticFlag}\n`,
      'utf8',
    );
    const broken = validateLabDirectory('ch03-second-lab', { labsDir: root });
    assert.equal(broken.ok, false);
    const codes = new Set(broken.issues.map((i) => i.code));
    assert.ok(codes.has('CAPSTONE_HINTS_FORBIDDEN'));
    assert.ok(codes.has('MISSING_VULN_MARKER'));
    assert.ok(codes.has('HARDCODED_FLAG'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('CON-017/CON-028: cli/lab.ts validate --all, list --json, and scaffold --dry-run work end-to-end', async () => {
  const logs: string[] = [];
  const origLog = console.log;
  console.log = (...args: unknown[]) => logs.push(args.map(String).join(' '));
  try {
    const valCode = await runLabCli(['validate', '--all', '--json']);
    assert.equal(valCode, 0, logs.join('\n'));
    const valParsed = JSON.parse(logs.pop()!);
    assert.equal(valParsed.ok, true);
    assert.ok(valParsed.results.length >= 5);

    const listCode = await runLabCli(['list', '--json']);
    assert.equal(listCode, 0);
    const listed = JSON.parse(logs.pop()!);
    assert.ok(
      Array.isArray(listed) && listed.some((l: { id: string }) => l.id === 'ch01-orders-idor'),
    );

    const dryCode = await runLabCli([
      'scaffold',
      'ch09-dryrun-demo',
      '--template',
      'shop',
      '--theme',
      'minimart',
      '--dry-run',
      '--json',
    ]);
    assert.equal(dryCode, 0);
    const dryOut = JSON.parse(logs.pop()!);
    assert.equal(dryOut.dryRun, true);
    assert.equal(dryOut.id, 'ch09-dryrun-demo');
    assert.deepEqual(dryOut.files.sort(), [
      'brief.md',
      'hints.md',
      'lab.yaml',
      'routes.ts',
      'seed.ts',
      'verify.intended.ts',
      'verify.negative.ts',
    ]);
    assert.match(dryOut.contents['routes.ts'], /\/\/ VULN\(ch09-dryrun-demo\)/);
    assert.equal(existsSync(dryOut.dir), false, 'dry-run must never write files to disk');

    // Unknown lab in verify returns deterministic exit code 2
    const errOrig = console.error;
    console.error = () => {};
    try {
      const unknownCode = await runLabCli(['verify', 'ch99-does-not-exist', '--no-write-health']);
      assert.equal(unknownCode, 2);
    } finally {
      console.error = errOrig;
    }
  } finally {
    console.log = origLog;
  }
});

test('VER-006/VER-041/VER-044: verifier report formats (JSON, Markdown, JUnit XML, health.json) and flakiness detection', () => {
  const sampleReport: VerifierRunReport = {
    schemaVersion: 1,
    generatedAt: '2026-12-17T03:30:00.000Z',
    totalLabs: 2,
    passed: 1,
    failed: 1,
    flakyCount: 1,
    durationMs: 2450,
    timeoutMs: 30000,
    durationBudgetMs: 60000,
    budgetExceeded: false,
    exitCode: 1,
    labs: [
      {
        id: 'ch01-orders-idor',
        ok: true,
        durationMs: 1200,
        retries: 1,
        flaky: true,
        verifiedAt: '2026-12-17T03:29:59.000Z',
        stages: [
          { stage: 'contract-lint', ok: true, durationMs: 12, attempts: 1 },
          { stage: 'initial-zero-flag', ok: true, durationMs: 300, attempts: 1 },
          { stage: 'intended', ok: true, durationMs: 450, attempts: 2 },
          { stage: 'negative-isolation', ok: true, durationMs: 438, attempts: 1 },
        ],
      },
      {
        id: 'ch01-admin-access',
        ok: false,
        durationMs: 1250,
        retries: 0,
        flaky: false,
        failedStage: 'intended',
        error: 'expected admin console to return flag',
        verifiedAt: '2026-12-17T03:30:00.000Z',
        stages: [
          { stage: 'contract-lint', ok: true, durationMs: 10, attempts: 1 },
          { stage: 'initial-zero-flag', ok: true, durationMs: 290, attempts: 1 },
          {
            stage: 'intended',
            ok: false,
            durationMs: 950,
            attempts: 1,
            error: 'expected admin console to return flag',
          },
        ],
      },
    ],
  };

  const health = toHealthJson(sampleReport);
  assert.equal(health['ch01-orders-idor'].ok, true);
  assert.equal(health['ch01-orders-idor'].flaky, true);
  assert.equal(health['ch01-orders-idor'].steps.intended, 'pass');
  assert.equal(health['ch01-admin-access'].ok, false);
  assert.equal(health['ch01-admin-access'].failedStep, 'intended');
  assert.equal(health['ch01-admin-access'].steps.negative, 'skipped');

  const xml = formatJUnitXml(sampleReport);
  assert.match(xml, /<testsuites[^>]+tests="2" failures="1"/);
  assert.match(xml, /<failure type="intended"/);

  const md = formatMarkdownReport(sampleReport);
  assert.match(md, /# Try2AT Auto Lab Verifier Report \(FAIL\)/);
  assert.match(md, /`ch01-orders-idor` \| PASS/);
  assert.match(md, /`ch01-admin-access` \| FAIL/);

  const tmp = mkdtempSync(join(tmpdir(), 'try2at-ver-rep-'));
  try {
    assert.equal(writeVerifierReport(sampleReport, join(tmp, 'rep.json')), 'json');
    assert.equal(writeVerifierReport(sampleReport, join(tmp, 'rep.xml')), 'junit');
    assert.equal(writeVerifierReport(sampleReport, join(tmp, 'rep.md')), 'markdown');
    assert.equal(JSON.parse(readFileSync(join(tmp, 'rep.json'), 'utf8')).totalLabs, 2);

    const histPath = join(tmp, 'history.json');
    appendVerifierHistory(histPath, sampleReport, 5);
    const passRun: VerifierRunReport = {
      ...sampleReport,
      passed: 2,
      failed: 0,
      exitCode: 0,
      labs: sampleReport.labs.map((l) => ({
        ...l,
        ok: true,
        flaky: false,
        retries: 0,
        failedStage: undefined,
        error: undefined,
      })),
    };
    const history = appendVerifierHistory(histPath, passRun, 5);
    const flaky = detectFlakiness(history);
    const adminFlaky = flaky.find((f) => f.labId === 'ch01-admin-access');
    assert.equal(adminFlaky?.flaky, true, 'oscillating pass/fail must be marked flaky');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('VER-008/VER-022/VER-029: harness enforces timeouts and universal cross-tenant isolation on real lab', async () => {
  const spec = loadLab('ch01-orders-idor');
  const secret = 'test-verifier-master-secret';

  // 1. Timeout enforcement (VER-008)
  await assert.rejects(
    () =>
      withLab(
        spec,
        secret,
        async (ctx) => {
          await new Promise<void>((resolve, reject) => {
            const t = setTimeout(resolve, 10_000);
            ctx.signal.addEventListener('abort', () => {
              clearTimeout(t);
              reject(ctx.signal.reason);
            });
          });
        },
        { timeoutMs: 2500 },
      ),
    (err: unknown) => err instanceof LabTimeoutError && err.labId === 'ch01-orders-idor',
  );

  // 2. Universal cross-tenant isolation & reset isolation check (VER-022..VER-029)
  await withLab(spec, secret, (ctx) => runCrossTenantIsolationCheck(ctx, spec), {
    timeoutMs: 20_000,
  });
});

test('VER-046: verifier meta-test confirms a patched/broken intended exploit fails Stage 3 with exitCode 1', async () => {
  const root = mkdtempSync(join(tmpdir(), 'try2at-ver-meta-'));
  try {
    const plan = buildLabScaffold({
      id: 'ch04-meta-patched',
      chapter: 4,
      labClass: 'A',
      template: 'shop',
      theme: 'minimart',
      mode: 'guided',
      title: 'Meta test patched vulnerability',
      tags: ['idor'],
      labsDir: root,
    });
    mkdirSync(plan.dir, { recursive: true });
    for (const [name, content] of Object.entries(plan.files)) {
      writeFileSync(join(plan.dir, name), content, 'utf8');
    }
    // Use self-contained seed/routes/intended in temp dir (no relative workspace imports from OS temp).
    writeFileSync(
      join(plan.dir, 'seed.ts'),
      `export default function seed(db: { prepare(sql: string): { run(...a: unknown[]): void } }) {\n` +
        `  db.prepare("INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)")\n` +
        `    .run('alice', 'alice123', 'customer', 'Alice', 'alice@minimart.local', 1000);\n` +
        `}\n`,
      'utf8',
    );
    writeFileSync(
      join(plan.dir, 'routes.ts'),
      `export default function registerRoutes(router: any, ctx: any) {\n` +
        `  // VULN(ch04-meta-patched): patched endpoint returns safe JSON with no flag\n` +
        `  router.get('/api/lab-health', ctx.needTenant, (_req: any, res: any) => res.json({ ok: true }));\n` +
        `}\n`,
      'utf8',
    );
    writeFileSync(
      join(plan.dir, 'verify.intended.ts'),
      `export default async function intended(ctx: any) {\n` +
        `  const c = await ctx.enter('u_student1');\n` +
        `  const res = await c.get('/api/lab-health');\n` +
        `  if (!res.text.includes(ctx.flag('u_student1'))) throw new Error('patched lab does not leak flag');\n` +
        `}\n`,
      'utf8',
    );
    const report = await verifyLab('ch04-meta-patched', {
      labsDir: root,
      timeoutMs: 20_000,
      quiet: true,
    });
    assert.equal(report.ok, false);
    assert.equal(report.failedStage, 'intended');
    assert.equal(report.stages.find((s) => s.stage === 'contract-lint')?.ok, true);
    assert.equal(report.stages.find((s) => s.stage === 'initial-zero-flag')?.ok, true);
    assert.equal(report.stages.find((s) => s.stage === 'intended')?.ok, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('VER-007: cli/lab.ts verify --concurrency=2 runs bounded worker pool and preserves deterministic spec.id ordering', async () => {
  // Unit assertions for concurrency resolution & clamping [1, 8]
  assert.equal(clampConcurrency(0), 1);
  assert.equal(clampConcurrency(12), 8);
  assert.equal(clampConcurrency(4), 4);
  assert.equal(resolveVerifyConcurrency(undefined, undefined), 4);
  assert.equal(resolveVerifyConcurrency(undefined, '6'), 6);
  assert.equal(resolveVerifyConcurrency(undefined, '99'), 8);
  assert.equal(resolveVerifyConcurrency(undefined, '0'), 1);
  assert.equal(resolveVerifyConcurrency('2', '6'), 2);
  assert.equal(resolveVerifyConcurrency('16', undefined), 8);
  assert.equal(resolveVerifyConcurrency('abc', undefined), null);
  assert.equal(resolveVerifyConcurrency('', undefined), null);

  const tmp = mkdtempSync(join(tmpdir(), 'try2at-ver-conc-'));
  const reportFile = join(tmp, 'report.json');
  const logs: string[] = [];
  const origLog = console.log;
  const origErr = console.error;
  console.log = (...args: unknown[]) => logs.push(args.map(String).join(' '));
  console.error = () => {};
  try {
    // Reject invalid --concurrency flag with exit code 2
    const badCode = await runLabCli([
      'verify',
      'ch01-orders-idor',
      '--concurrency=not-a-number',
      '--no-write-health',
    ]);
    assert.equal(badCode, 2);

    // Pass labs in reverse alphabetical order with --concurrency=2; output must stay sorted by spec.id
    const code = await runLabCli([
      'verify',
      'ch01-orders-idor',
      'ch01-admin-access',
      '--concurrency=2',
      `--report=${reportFile}`,
      '--no-write-health',
      '--json',
    ]);
    assert.equal(code, 0, logs.join('\n'));

    const parsed = JSON.parse(logs.pop()!) as VerifierRunReport;
    assert.equal(parsed.totalLabs, 2);
    assert.equal(parsed.passed, 2);
    assert.equal(parsed.failed, 0);
    assert.deepEqual(
      parsed.labs.map((l) => l.id),
      ['ch01-admin-access', 'ch01-orders-idor'],
    );

    const diskReport = JSON.parse(readFileSync(reportFile, 'utf8')) as VerifierRunReport;
    assert.deepEqual(
      diskReport.labs.map((l) => l.id),
      ['ch01-admin-access', 'ch01-orders-idor'],
    );
    assert.deepEqual(Object.keys(toHealthJson(diskReport)), [
      'ch01-admin-access',
      'ch01-orders-idor',
    ]);

    const md = formatMarkdownReport(diskReport);
    assert.ok(
      md.indexOf('`ch01-admin-access`') < md.indexOf('`ch01-orders-idor`'),
      'Markdown report rows must preserve deterministic spec.id order',
    );

    const xml = formatJUnitXml(diskReport);
    assert.ok(
      xml.indexOf('name="ch01-admin-access"') < xml.indexOf('name="ch01-orders-idor"'),
      'JUnit XML testcases must preserve deterministic spec.id order',
    );
  } finally {
    console.log = origLog;
    console.error = origErr;
    rmSync(tmp, { recursive: true, force: true });
  }
});
