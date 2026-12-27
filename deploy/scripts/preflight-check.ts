/**
 * Try2AT Infrastructure & Production Readiness Preflight Check
 * Covers INF-006, INF-007, INF-010, INF-030, INF-041..INF-046, INF-054, INF-070.
 *
 * Usage:
 *   npm run preflight
 *   tsx deploy/scripts/preflight-check.ts --strict-env
 *   tsx deploy/scripts/preflight-check.ts --json
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { assertSafeEnvironment } from '../../apps/portal/config.ts';
import { runAllFlagSecurityChecks } from '../../cli/check-flag-security.ts';

export interface PreflightCheckResult {
  id: string;
  ok: boolean;
  message: string;
}

export interface PreflightReport {
  ok: boolean;
  checkedAt: string;
  strictEnv: boolean;
  checks: PreflightCheckResult[];
}

export interface PreflightOptions {
  rootDir?: string;
  env?: NodeJS.ProcessEnv;
  strictEnv?: boolean;
}

const FORBIDDEN_DOCKER_SOCK_RE =
  /(\/var\/run\/docker\.sock|docker\.sock|\/\/\.\/pipe\/docker_engine|tcp:\/\/[^'"\s]+:237[56])/i;
const FORBIDDEN_KEY_PATTERN_RE =
  /(-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|AIza[0-9A-Za-z_-]{35}|ghp_[0-9A-Za-z]{36}|AKIA[0-9A-Z]{16})/;
const PLACEHOLDER_SECRET_RE = /(change-me|example|placeholder|0000000000000000|dev-only)/i;

function walkFiles(
  dir: string,
  skipDirs = new Set(['node_modules', '.git', '.next', '.next-admin', 'dist', 'data']),
): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name)) continue;
      out.push(...walkFiles(full, skipDirs));
    } else {
      out.push(full);
    }
  }
  return out;
}

const rel = (root: string, file: string) => relative(root, file).replace(/\\/g, '/');

function checkFirebaseConfig(rootDir: string): PreflightCheckResult[] {
  const results: PreflightCheckResult[] = [];
  const requiredFiles = [
    'firebase.json',
    '.firebaserc',
    'apphosting.yaml',
    'firestore.rules',
    'firestore.indexes.json',
    'storage.rules',
  ];

  const missing = requiredFiles.filter((f) => !existsSync(join(rootDir, f)));
  results.push({
    id: 'firebase.files',
    ok: missing.length === 0,
    message:
      missing.length === 0
        ? 'All Firebase config & rules files present'
        : `Missing Firebase files: ${missing.join(', ')}`,
  });

  if (existsSync(join(rootDir, '.firebaserc'))) {
    try {
      const rc = JSON.parse(readFileSync(join(rootDir, '.firebaserc'), 'utf8')) as {
        projects?: Record<string, string>;
      };
      const projects = rc.projects ?? {};
      const hasAliases =
        Boolean(projects.default) && Boolean(projects.staging) && Boolean(projects.prod);
      const distinctEnv = projects.staging !== projects.prod && projects.default !== projects.prod;
      results.push({
        id: 'firebase.aliases',
        ok: hasAliases && distinctEnv,
        message:
          hasAliases && distinctEnv
            ? `.firebaserc defines distinct default (${projects.default}), staging (${projects.staging}), and prod (${projects.prod}) aliases`
            : '.firebaserc must define distinct default, staging, and prod project aliases',
      });
    } catch (err) {
      results.push({
        id: 'firebase.aliases',
        ok: false,
        message: `Invalid .firebaserc JSON: ${String(err)}`,
      });
    }
  }

  if (existsSync(join(rootDir, 'firebase.json'))) {
    try {
      const cfg = JSON.parse(readFileSync(join(rootDir, 'firebase.json'), 'utf8')) as {
        firestore?: { rules?: string; indexes?: string };
        storage?: { rules?: string };
        hosting?: { rewrites?: Array<{ source?: string }> };
      };
      const valid =
        cfg.firestore?.rules === 'firestore.rules' &&
        cfg.firestore?.indexes === 'firestore.indexes.json' &&
        cfg.storage?.rules === 'storage.rules' &&
        Array.isArray(cfg.hosting?.rewrites) &&
        cfg.hosting.rewrites.some((r) => r.source === '/api/**');
      results.push({
        id: 'firebase.json',
        ok: valid,
        message: valid
          ? 'firebase.json wires firestore rules/indexes, storage rules, and hosting rewrites'
          : 'firebase.json is missing required rules, indexes, or hosting rewrites',
      });
    } catch (err) {
      results.push({
        id: 'firebase.json',
        ok: false,
        message: `Invalid firebase.json: ${String(err)}`,
      });
    }
  }

  return results;
}

function checkDockerfilesNonRoot(rootDir: string): PreflightCheckResult {
  const candidates = [
    join(rootDir, 'deploy', 'Dockerfile'),
    join(rootDir, 'apps', 'lab-shop', 'Dockerfile'),
    join(rootDir, 'deploy', 'isolation', 'Dockerfile.probe'),
  ].filter((p) => existsSync(p));

  const violations: string[] = [];
  for (const df of candidates) {
    const src = readFileSync(df, 'utf8');
    const userMatches = [...src.matchAll(/^\s*USER\s+([^\s#]+)/gim)];
    if (userMatches.length === 0) {
      violations.push(`${rel(rootDir, df)} missing non-root USER directive`);
      continue;
    }
    const lastUser = userMatches[userMatches.length - 1][1].toLowerCase();
    if (lastUser === 'root' || lastUser === '0' || lastUser === '0:0') {
      violations.push(`${rel(rootDir, df)} ends with root USER (${lastUser})`);
    }
  }

  return {
    id: 'containers.non-root',
    ok: candidates.length > 0 && violations.length === 0,
    message:
      violations.length === 0
        ? `All ${candidates.length} Dockerfiles drop privileges to a non-root USER`
        : violations.join('; '),
  };
}

function checkNoDockerSockAndNoHardcodedKeys(rootDir: string): PreflightCheckResult[] {
  const infraFiles = [
    ...walkFiles(join(rootDir, 'deploy')),
    ...walkFiles(join(rootDir, '.github', 'workflows')),
  ];
  const sockHits: string[] = [];
  const keyHits: string[] = [];

  for (const f of infraFiles) {
    // Skip this preflight script itself (which contains detection regex patterns)
    if (rel(rootDir, f) === 'deploy/scripts/preflight-check.ts') continue;
    const raw = readFileSync(f, 'utf8');
    // Strip comment lines before checking docker.sock mentions in explanatory comments
    const codeOnly = raw
      .replace(/\r\n/g, '\n')
      .split('\n')
      .filter((line) => !line.trimStart().startsWith('#'))
      .join('\n');
    if (FORBIDDEN_DOCKER_SOCK_RE.test(codeOnly)) {
      sockHits.push(rel(rootDir, f));
    }
    if (FORBIDDEN_KEY_PATTERN_RE.test(raw)) {
      keyHits.push(rel(rootDir, f));
    }
  }

  const flagIssues = runAllFlagSecurityChecks(rootDir);

  return [
    {
      id: 'infra.no-docker-sock',
      ok: sockHits.length === 0,
      message:
        sockHits.length === 0
          ? 'Zero docker.sock / Docker daemon socket references in deploy/ and .github/workflows/'
          : `Forbidden docker.sock reference found in: ${sockHits.join(', ')}`,
    },
    {
      id: 'infra.no-embedded-keys',
      ok: keyHits.length === 0,
      message:
        keyHits.length === 0
          ? 'Zero private keys or cloud API tokens embedded in deploy/ and .github/workflows/'
          : `Potential embedded credential found in: ${keyHits.join(', ')}`,
    },
    {
      id: 'security.flag-hygiene',
      ok: flagIssues.length === 0,
      message:
        flagIssues.length === 0
          ? 'Flag & container secret hygiene checks passed'
          : flagIssues.join('; '),
    },
  ];
}

function checkProdIacManifests(rootDir: string): PreflightCheckResult[] {
  const results: PreflightCheckResult[] = [];
  const requiredIac = [
    'deploy/Caddyfile.production',
    'deploy/docker-compose.prod.yml',
    'deploy/systemd/try2at-orchestrator.service',
    'deploy/cloud-run/service-portal.yaml',
    'deploy/cloud-run/service-lab-hub.yaml',
  ];
  const missing = requiredIac.filter((p) => !existsSync(join(rootDir, p)));
  results.push({
    id: 'iac.files',
    ok: missing.length === 0,
    message:
      missing.length === 0
        ? 'All production IaC manifests present (Caddyfile, Compose, systemd, Cloud Run)'
        : `Missing IaC files: ${missing.join(', ')}`,
  });

  const composePath = join(rootDir, 'deploy', 'docker-compose.prod.yml');
  if (existsSync(composePath)) {
    try {
      const doc = parseYaml(readFileSync(composePath, 'utf8')) as {
        services?: Record<
          string,
          {
            restart?: string;
            healthcheck?: unknown;
            logging?: unknown;
            networks?: string[];
            environment?: Record<string, string>;
          }
        >;
        networks?: Record<string, { internal?: boolean; driver_opts?: Record<string, string> }>;
      };
      const services = doc.services ?? {};
      const names = Object.keys(services);
      const issues: string[] = [];
      for (const name of names) {
        const svc = services[name];
        if (!svc.restart) issues.push(`${name}: missing restart policy`);
        if (!svc.healthcheck) issues.push(`${name}: missing healthcheck`);
        if (!svc.logging) issues.push(`${name}: missing log rotation`);
      }
      if (doc.networks?.['lab-isolated']?.internal !== true) {
        issues.push('lab-isolated network must set internal: true');
      }
      if (
        doc.networks?.['lab-isolated']?.driver_opts?.['com.docker.network.bridge.enable_icc'] !==
        'false'
      ) {
        issues.push('lab-isolated network must disable ICC');
      }
      const labEnv = services['lab-hub']?.environment ?? {};
      if ('MASTER_SECRET' in labEnv || 'INTERNAL_API_KEY' in labEnv) {
        issues.push('lab-hub must never receive MASTER_SECRET or INTERNAL_API_KEY');
      }
      results.push({
        id: 'iac.compose-prod',
        ok: names.length >= 4 && issues.length === 0,
        message:
          issues.length === 0
            ? `deploy/docker-compose.prod.yml validated (${names.length} services hardened)`
            : issues.join('; '),
      });
    } catch (err) {
      results.push({
        id: 'iac.compose-prod',
        ok: false,
        message: `Failed to parse deploy/docker-compose.prod.yml: ${String(err)}`,
      });
    }
  }

  return results;
}

function checkRuntimeEnv(env: NodeJS.ProcessEnv, strictEnv: boolean): PreflightCheckResult[] {
  const results: PreflightCheckResult[] = [];

  // INF-010: Always enforce dev-to-prod protection
  try {
    assertSafeEnvironment(env);
    results.push({
      id: 'env.dev-prod-guard',
      ok: true,
      message: 'Environment-to-Firebase-project safety guard passed (INF-010)',
    });
  } catch (err) {
    results.push({
      id: 'env.dev-prod-guard',
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    });
  }

  if (!strictEnv) return results;

  const envIssues: string[] = [];
  const master = env.MASTER_SECRET ?? '';
  if (master.length < 32) {
    envIssues.push('MASTER_SECRET must be >= 32 characters');
  } else if (PLACEHOLDER_SECRET_RE.test(master)) {
    envIssues.push('MASTER_SECRET appears to be a placeholder value');
  }
  if (!env.FIREBASE_PROJECT_ID) {
    envIssues.push('FIREBASE_PROJECT_ID must be set in production');
  }
  const webOrigin = env.WEB_ORIGIN ?? '';
  if (!webOrigin.startsWith('https://')) {
    envIssues.push('WEB_ORIGIN must use https:// in production');
  }
  if (env.TRUST_PROXY !== '1') {
    envIssues.push('TRUST_PROXY must be set to 1 behind reverse proxy');
  }
  if (env.CODE_LOGIN !== '0') {
    envIssues.push('CODE_LOGIN should be 0 in production (use Firebase Auth)');
  }

  results.push({
    id: 'env.production-required',
    ok: envIssues.length === 0,
    message:
      envIssues.length === 0
        ? 'Production environment variables satisfy all security requirements'
        : envIssues.join('; '),
  });

  return results;
}

export function runPreflightChecks(opts: PreflightOptions = {}): PreflightReport {
  const rootDir = resolve(opts.rootDir ?? process.cwd());
  const env = opts.env ?? process.env;
  const strictEnv = opts.strictEnv ?? env.NODE_ENV === 'production';

  const checks: PreflightCheckResult[] = [
    ...checkFirebaseConfig(rootDir),
    checkDockerfilesNonRoot(rootDir),
    ...checkNoDockerSockAndNoHardcodedKeys(rootDir),
    ...checkProdIacManifests(rootDir),
    ...checkRuntimeEnv(env, strictEnv),
  ];

  return {
    ok: checks.every((c) => c.ok),
    checkedAt: new Date().toISOString(),
    strictEnv,
    checks,
  };
}

const isMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const args = new Set(process.argv.slice(2));
  const report = runPreflightChecks({
    rootDir: process.cwd(),
    strictEnv: args.has('--strict-env') || process.env.NODE_ENV === 'production',
  });

  if (args.has('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    for (const c of report.checks) {
      console.log(`${c.ok ? '✓' : '✗'} [${c.id}] ${c.message}`);
    }
  }
  process.exit(report.ok ? 0 : 1);
}
