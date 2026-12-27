/**
 * FLG-034 / FLG-035 / FLG-036 / FLG-039 / FLG-040:
 * Automated CI security scanner for the Try2AT flag system.
 *
 * Checks:
 *  1. Client source & built bundles (`apps/web`) contain NO `MASTER_SECRET`, `LAB_SECRET`,
 *     `labSecret`, `flagFor`, `verifyFlag`, or `core/crypto` references (FLG-034, FLG-035).
 *  2. Container build definitions (`deploy/Dockerfile`, `.dockerignore`, `deploy/docker-compose.yml`)
 *     do NOT bake `LAB_SECRET` or `MASTER_SECRET` into images (FLG-036).
 *  3. Lab seed files (`labs/<id>/seed.ts`) do NOT call `flagFor` or contain `FLAG{...}` (FLG-039).
 *  4. Repository-wide scan finds ZERO hardcoded flags matching `FLAG{<hex>}` outside the explicit
 *     synthetic unit-test vector files (`core/crypto.test.ts`, `core/flag-system.test.ts`) (FLG-040).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const SKIP_DIRS = new Set(['node_modules', '.git', '.next', '.next-admin', 'dist', 'data']);
const FLAG_LITERAL_RE = /FLAG\{[0-9a-fA-F]{8,64}\}/;

/** Explicit allowlist of unit-test files containing synthetic fixed-vector fixtures (`master-alpha`). */
const SYNTHETIC_TEST_VECTOR_ALLOWLIST = new Set([
  'core/crypto.test.ts',
  'core/flag-system.test.ts',
]);

const CLIENT_FORBIDDEN_PATTERNS: readonly [string, RegExp][] = [
  ['MASTER_SECRET', /\bMASTER_SECRET\b/],
  ['LAB_SECRET', /\bLAB_SECRET\b/],
  ['LAB_SECRETS_JSON', /\bLAB_SECRETS_JSON\b/],
  ['labSecret', /\blabSecret\b/],
  ['flagFor', /\bflagFor\b/],
  ['verifyFlag', /\bverifyFlag\b/],
  ['core/crypto', /core\/crypto/],
  ['firebase-admin', /firebase-admin/],
];

function walkFiles(dir: string, filterExt?: RegExp, skipDirs = SKIP_DIRS): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name)) continue;
      out.push(...walkFiles(join(dir, entry.name), filterExt, skipDirs));
    } else if (!filterExt || filterExt.test(entry.name)) {
      out.push(join(dir, entry.name));
    }
  }
  return out;
}

const normRel = (root: string, file: string) => relative(root, file).replace(/\\/g, '/');

/** FLG-034 / FLG-035: Verify client source and built static bundles exclude server secrets & flag functions. */
export function checkClientBundleSecurity(rootDir: string): string[] {
  const issues: string[] = [];
  const sourceRoots = ['apps/web/app', 'apps/web/components', 'apps/web/lib'];
  const srcFiles = sourceRoots
    .flatMap((r) => walkFiles(join(rootDir, r), /\.(ts|tsx|js|jsx|mjs|cjs)$/))
    .filter((f) => !/\.test\.(ts|tsx|js|mjs)$/.test(f));
  for (const f of srcFiles) {
    const content = readFileSync(f, 'utf8');
    for (const [label, re] of CLIENT_FORBIDDEN_PATTERNS) {
      if (re.test(content)) {
        issues.push(
          `[FLG-034/035] Forbidden token "${label}" in client source ${normRel(rootDir, f)}`,
        );
      }
    }
  }

  // Also scan built client chunks if `.next/static` exists (CI post-build check).
  const builtStatic = join(rootDir, 'apps', 'web', '.next', 'static');
  if (existsSync(builtStatic)) {
    const bundleFiles = walkFiles(builtStatic, /\.(js|mjs)$/, new Set(['node_modules']));
    const bundleForbidden: readonly [string, RegExp][] = [
      ['MASTER_SECRET', /\bMASTER_SECRET\b/],
      ['LAB_SECRETS_JSON', /\bLAB_SECRETS_JSON\b/],
      ['flagFor', /\bflagFor\b/],
      ['labSecret', /\blabSecret\b/],
    ];
    for (const f of bundleFiles) {
      const content = readFileSync(f, 'utf8');
      for (const [label, re] of bundleForbidden) {
        if (re.test(content)) {
          issues.push(
            `[FLG-034/035] Forbidden token "${label}" in built client bundle ${normRel(rootDir, f)}`,
          );
        }
      }
    }
  }
  return issues;
}

/** FLG-036: Verify Dockerfiles and container configs never bake LAB_SECRET or MASTER_SECRET into images. */
export function checkContainerSecretHygiene(rootDir: string): string[] {
  const issues: string[] = [];
  const dockerfile = join(rootDir, 'deploy', 'Dockerfile');
  if (existsSync(dockerfile)) {
    const src = readFileSync(dockerfile, 'utf8');
    if (/(^|\n)\s*(ENV|ARG)\s+[^\n]*(MASTER_SECRET|LAB_SECRET)/i.test(src)) {
      issues.push(
        '[FLG-036] deploy/Dockerfile must not declare ENV/ARG MASTER_SECRET or LAB_SECRET',
      );
    }
  }

  const dockerignore = join(rootDir, '.dockerignore');
  if (!existsSync(dockerignore)) {
    issues.push(
      '[FLG-036] Missing root .dockerignore to prevent .env baking into container images',
    );
  } else {
    const di = readFileSync(dockerignore, 'utf8');
    if (!/(^|\n)\.env(\s|$)/m.test(di)) {
      issues.push('[FLG-036] .dockerignore must exclude .env');
    }
  }

  const compose = join(rootDir, 'deploy', 'docker-compose.yml');
  if (existsSync(compose)) {
    // Strip YAML comments before checking service env blocks (normalize CRLF for Windows).
    const yml = readFileSync(compose, 'utf8')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => line.replace(/#.*$/, ''))
      .join('\n');
    // Ensure lab services do not reference MASTER_SECRET
    const labSection = yml.split(/\n {2}lab-[^:]+:/).slice(1);
    for (const sec of labSection) {
      const block = sec.split(/\n {2}[a-z0-9_-]+:/)[0] ?? '';
      if (/\bMASTER_SECRET\b/.test(block)) {
        issues.push(
          '[FLG-036] Lab service in deploy/docker-compose.yml must not receive MASTER_SECRET',
        );
      }
      if (/LAB_SECRET:\s*['"]?[0-9a-f]{32,}/i.test(block)) {
        issues.push('[FLG-036] Hardcoded LAB_SECRET detected in deploy/docker-compose.yml');
      }
    }
  }
  return issues;
}

/** FLG-039: Verify no lab seed file references `flagFor` or contains hardcoded flags. */
export function checkSeedFilesNoFlags(rootDir: string): string[] {
  const issues: string[] = [];
  const labsDir = join(rootDir, 'labs');
  if (!existsSync(labsDir)) return issues;
  for (const entry of readdirSync(labsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const seedPath = join(labsDir, entry.name, 'seed.ts');
    if (!existsSync(seedPath)) continue;
    const src = readFileSync(seedPath, 'utf8');
    if (src.includes('flagFor')) {
      issues.push(`[FLG-039] seed.ts must not call flagFor: ${normRel(rootDir, seedPath)}`);
    }
    if (FLAG_LITERAL_RE.test(src)) {
      issues.push(`[FLG-039] Hardcoded flag literal in seed.ts: ${normRel(rootDir, seedPath)}`);
    }
  }
  return issues;
}

/** FLG-040: Repo-wide scan verifying no hardcoded flags exist outside synthetic unit-test vectors. */
export function checkRepoNoHardcodedFlags(rootDir: string): string[] {
  const issues: string[] = [];
  const files = walkFiles(rootDir, /\.(ts|tsx|js|jsx|mjs|cjs|json|yaml|yml|md|html|css|sh|ps1)$/);
  for (const f of files) {
    const rel = normRel(rootDir, f);
    if (SYNTHETIC_TEST_VECTOR_ALLOWLIST.has(rel)) continue;
    const src = readFileSync(f, 'utf8');
    if (FLAG_LITERAL_RE.test(src)) {
      issues.push(`[FLG-040] Hardcoded flag pattern found in ${rel}`);
    }
  }
  return issues;
}

/** FLG-021 (Invariant #2): Verify Cloud Functions `labHub` NEVER declares or reads `MASTER_SECRET`. */
export function checkFunctionsLabHubNoMasterSecret(rootDir: string): string[] {
  const issues: string[] = [];
  const fnSrcDir = join(rootDir, 'functions', 'src');
  if (!existsSync(fnSrcDir)) return issues;

  const files = walkFiles(fnSrcDir, /\.(ts|js|mjs|cjs)$/);
  for (const f of files) {
    const rel = normRel(rootDir, f);
    const src = readFileSync(f, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:\\])\/\/.*$/gm, '$1');

    // Inspect any `export const labHub = onRequest(...)` block in functions/src/**
    const labHubMatch = /export\s+const\s+labHub\s*=[\s\S]*?\);/m.exec(src);
    if (labHubMatch) {
      if (/\bMASTER_SECRET\b/.test(labHubMatch[0])) {
        issues.push(
          `[FLG-021] Cloud Function labHub in ${rel} must NEVER declare or read MASTER_SECRET (use LAB_SECRETS_JSON only)`,
        );
      }
    }

    // Inspect any `createLabHubHandler` function body in functions/src/**
    const handlerMatch = /export\s+function\s+createLabHubHandler[\s\S]*?\n\}/m.exec(src);
    if (handlerMatch && /\bMASTER_SECRET\b/.test(handlerMatch[0])) {
      issues.push(`[FLG-021] createLabHubHandler in ${rel} must NEVER reference MASTER_SECRET`);
    }
  }
  return issues;
}

export function runAllFlagSecurityChecks(rootDir = process.cwd()): string[] {
  return [
    ...checkClientBundleSecurity(rootDir),
    ...checkContainerSecretHygiene(rootDir),
    ...checkFunctionsLabHubNoMasterSecret(rootDir),
    ...checkSeedFilesNoFlags(rootDir),
    ...checkRepoNoHardcodedFlags(rootDir),
  ];
}

const isMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const issues = runAllFlagSecurityChecks(process.cwd());
  if (issues.length > 0) {
    console.error('Flag security check FAILED:');
    for (const i of issues) console.error(`  ✗ ${i}`);
    process.exit(1);
  }
  console.log('✓ Flag security checks passed (FLG-034, FLG-035, FLG-036, FLG-039, FLG-040)');
}
