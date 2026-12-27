/**
 * SEC-001..SEC-060: Automated static platform security check for Try2AT.
 *
 * Verifies:
 *  1. Zero hardcoded secrets, PEM private keys, or GCP/Firebase service-account JSONs in repo files.
 *  2. Zero `dangerouslySetInnerHTML` usages in `apps/web/` client/server UI components.
 *  3. `firestore.rules` and `storage.rules` exist and enforce deny-by-default catch-alls.
 *  4. Every Dockerfile runs as a non-root `USER`, uses pinned base image tags, and has zero `docker.sock`.
 *  5. Defense-in-depth HTTP security headers are configured in Portal, Next.js, and Firebase Hosting.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const SKIP_DIRS = new Set(['node_modules', '.git', '.next', '.next-admin', 'dist', 'data']);
const SKIP_FILES = new Set(['package-lock.json']);

function walkFiles(dir: string, predicate?: (fullPath: string, name: string) => boolean): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      out.push(...walkFiles(join(dir, entry.name), predicate));
    } else {
      if (SKIP_FILES.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (!predicate || predicate(full, entry.name)) {
        out.push(full);
      }
    }
  }
  return out;
}

const normRel = (root: string, file: string) => relative(root, file).replace(/\\/g, '/');

function stripJsComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

/** SEC-023 / SEC-053: Verify zero hardcoded secrets, PEM private keys, or service-account JSONs. */
export function checkNoHardcodedSecrets(rootDir: string): string[] {
  const issues: string[] = [];
  const secretPatterns: readonly [string, RegExp][] = [
    ['PEM private key', /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----\r?\n[A-Za-z0-9+/=]{16,}/],
    [
      'Service Account JSON key',
      /"type"\s*:\s*"service_account"[\s\S]{0,600}"private_key"\s*:\s*"-----BEGIN/,
    ],
    ['AWS Access Key ID', /\bAKIA[0-9A-Z]{16}\b/],
    ['GitHub Personal Access Token', /\bghp_[A-Za-z0-9]{36}\b/],
    ['Slack API Token', /\bxox[baprs]-[0-9A-Za-z-]{12,}\b/],
    ['Google API Key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ];

  const files = walkFiles(rootDir, (_full, name) => {
    // Skip gitignored local runtime env files and templates; scan all tracked code & configs.
    if (name === '.env' || name === '.env.example' || /^\.env(\.[^.]+)?\.local$/.test(name)) {
      return false;
    }
    return /\.(ts|tsx|js|jsx|mjs|cjs|json|yaml|yml|sh|ps1)$/.test(name) || /^\.env\./.test(name);
  });

  for (const f of files) {
    const rel = normRel(rootDir, f);
    if (rel === 'cli/security-check.ts') continue;
    const content = readFileSync(f, 'utf8');
    for (const [label, re] of secretPatterns) {
      if (re.test(content)) {
        issues.push(`[SEC-023] Potential hardcoded ${label} detected in ${rel}`);
      }
    }
  }
  return issues;
}

/** SEC-014 / SEC-017: Verify zero `dangerouslySetInnerHTML` usages in `apps/web/`. */
export function checkNoUnsafeInnerHtml(rootDir: string): string[] {
  const issues: string[] = [];
  const roots = ['apps/web/app', 'apps/web/components', 'apps/web/lib'];
  for (const sub of roots) {
    const files = walkFiles(
      join(rootDir, sub),
      (_full, name) => /\.(ts|tsx|js|jsx)$/.test(name) && !/\.test\./.test(name),
    );
    for (const f of files) {
      const codeOnly = stripJsComments(readFileSync(f, 'utf8'));
      if (/\bdangerouslySetInnerHTML\b/.test(codeOnly)) {
        issues.push(
          `[SEC-014/017] Forbidden dangerouslySetInnerHTML usage in ${normRel(rootDir, f)}`,
        );
      }
    }
  }
  return issues;
}

/** Invariant 7: Verify firestore.rules & storage.rules exist and enforce deny-by-default. */
export function checkFirebaseRulesDenyByDefault(rootDir: string): string[] {
  const issues: string[] = [];

  const firestorePath = join(rootDir, 'firestore.rules');
  if (!existsSync(firestorePath)) {
    issues.push('[SEC-RULES] Missing firestore.rules at repository root');
  } else {
    const src = readFileSync(firestorePath, 'utf8');
    if (!/rules_version\s*=\s*'2'/.test(src)) {
      issues.push("[SEC-RULES] firestore.rules must declare rules_version = '2'");
    }
    if (!/match\s+\/\{document=\*\*\}\s*\{[\s\S]*?allow\s+read,\s*write:\s*if\s+false;/.test(src)) {
      issues.push('[SEC-RULES] firestore.rules missing deny-by-default catch-all rule');
    }
  }

  const storagePath = join(rootDir, 'storage.rules');
  if (!existsSync(storagePath)) {
    issues.push('[SEC-RULES] Missing storage.rules at repository root');
  } else {
    const src = readFileSync(storagePath, 'utf8');
    if (!/rules_version\s*=\s*'2'/.test(src)) {
      issues.push("[SEC-RULES] storage.rules must declare rules_version = '2'");
    }
    if (!/match\s+\/\{allPaths=\*\*\}\s*\{[\s\S]*?allow\s+read,\s*write:\s*if\s+false;/.test(src)) {
      issues.push('[SEC-RULES] storage.rules missing deny-by-default catch-all rule');
    }
  }

  return issues;
}

/** SEC-051 / SEC-052 / ISO-001: Verify every Dockerfile runs non-root, pins base images, and has zero docker.sock. */
export function checkContainerHardening(rootDir: string): string[] {
  const issues: string[] = [];
  const dockerfiles = walkFiles(rootDir, (_full, name) => /^Dockerfile(\.|$)/.test(name));
  if (dockerfiles.length === 0) {
    issues.push('[SEC-CONTAINER] No Dockerfiles found to audit');
    return issues;
  }

  for (const df of dockerfiles) {
    const rel = normRel(rootDir, df);
    const raw = readFileSync(df, 'utf8').replace(/\r\n/g, '\n');
    const lines = raw
      .split('\n')
      .map((l) => l.replace(/#.*$/, '').trim())
      .filter(Boolean);

    const userLines = lines.filter((l) => /^USER\s+/i.test(l));
    if (userLines.length === 0) {
      issues.push(`[SEC-CONTAINER] ${rel} must declare a non-root USER directive`);
    } else {
      const lastUser = userLines[userLines.length - 1].replace(/^USER\s+/i, '').trim();
      if (/^(root|0)(:.*)?$/i.test(lastUser)) {
        issues.push(`[SEC-CONTAINER] ${rel} final USER must not be root (found "${lastUser}")`);
      }
    }

    if (/docker\.sock/i.test(raw)) {
      issues.push(`[SEC-CONTAINER] ${rel} must not reference docker.sock`);
    }

    for (const line of lines) {
      if (/^FROM\s+/i.test(line) && /:latest(\s|$)/i.test(line)) {
        issues.push(`[SEC-052] ${rel} must pin base image versions (no :latest tag): ${line}`);
      }
    }
  }

  const composeFiles = walkFiles(join(rootDir, 'deploy'), (_full, name) =>
    /^docker-compose.*\.ya?ml$/.test(name),
  );
  for (const cf of composeFiles) {
    const raw = readFileSync(cf, 'utf8')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.replace(/#.*$/, ''))
      .join('\n');
    if (/docker\.sock/i.test(raw)) {
      issues.push(`[SEC-CONTAINER] ${normRel(rootDir, cf)} must not mount docker.sock`);
    }
  }

  return issues;
}

/** SEC-001..SEC-008: Verify security headers are configured in Portal, Next.js, and Firebase Hosting. */
export function checkSecurityHeadersConfig(rootDir: string): string[] {
  const issues: string[] = [];

  const portalHeadersFile = join(rootDir, 'apps', 'portal', 'security-headers.ts');
  if (!existsSync(portalHeadersFile)) {
    issues.push('[SEC-001] Missing apps/portal/security-headers.ts');
  } else {
    const src = readFileSync(portalHeadersFile, 'utf8');
    for (const hdr of [
      'X-Content-Type-Options',
      'X-Frame-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'Strict-Transport-Security',
      'Content-Security-Policy',
      'Cross-Origin-Resource-Policy',
    ]) {
      if (!src.includes(hdr)) {
        issues.push(`[SEC-001..008] apps/portal/security-headers.ts missing header ${hdr}`);
      }
    }
  }

  const portalAppFile = join(rootDir, 'apps', 'portal', 'app.ts');
  if (existsSync(portalAppFile)) {
    const src = readFileSync(portalAppFile, 'utf8');
    if (!src.includes('createSecurityHeadersMiddleware')) {
      issues.push('[SEC-001] apps/portal/app.ts must mount createSecurityHeadersMiddleware');
    }
  }

  const nextConfigFile = join(rootDir, 'apps', 'web', 'next.config.mjs');
  if (!existsSync(nextConfigFile)) {
    issues.push('[SEC-001] Missing apps/web/next.config.mjs');
  } else {
    const src = readFileSync(nextConfigFile, 'utf8');
    for (const hdr of [
      'X-Frame-Options',
      'X-Content-Type-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'Strict-Transport-Security',
      'Content-Security-Policy',
    ]) {
      if (!src.includes(hdr)) {
        issues.push(`[SEC-001..008] apps/web/next.config.mjs missing header ${hdr}`);
      }
    }
  }

  const firebaseJsonPath = join(rootDir, 'firebase.json');
  if (existsSync(firebaseJsonPath)) {
    const fb = JSON.parse(readFileSync(firebaseJsonPath, 'utf8')) as {
      hosting?: { headers?: Array<{ headers?: Array<{ key: string }> }> };
    };
    const keys = new Set<string>();
    for (const block of fb.hosting?.headers ?? []) {
      for (const h of block.headers ?? []) keys.add(h.key);
    }
    for (const hdr of [
      'X-Content-Type-Options',
      'X-Frame-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'Strict-Transport-Security',
    ]) {
      if (!keys.has(hdr)) {
        issues.push(`[SEC-001..008] firebase.json hosting.headers missing ${hdr}`);
      }
    }
  }

  return issues;
}

/** P0-2: Verify Portal Hosting (`firebase.json`) NEVER hosts `/lab/**` on the same origin as Portal. */
export function checkSeparateLabOrigin(rootDir: string): string[] {
  const issues: string[] = [];
  const firebaseJsonPath = join(rootDir, 'firebase.json');
  if (existsSync(firebaseJsonPath)) {
    const fb = JSON.parse(readFileSync(firebaseJsonPath, 'utf8')) as {
      hosting?: {
        rewrites?: Array<{
          source?: string;
          function?: string | { functionId?: string };
        }>;
      };
    };
    for (const rw of fb.hosting?.rewrites ?? []) {
      const fnId = typeof rw.function === 'string' ? rw.function : rw.function?.functionId;
      if (
        (typeof rw.source === 'string' && /^\/lab(\/|$|\*)/.test(rw.source)) ||
        fnId === 'labHub'
      ) {
        issues.push(
          `[P0-2] firebase.json hosting.rewrites must NOT host /lab/** or labHub on the same origin as Portal (found source="${rw.source ?? ''}", function="${fnId ?? ''}")`,
        );
      }
    }
  }

  const portalCloudRunPath = join(rootDir, 'deploy', 'cloud-run', 'service-portal.yaml');
  if (existsSync(portalCloudRunPath)) {
    const src = readFileSync(portalCloudRunPath, 'utf8');
    const webOriginMatch = /name:\s*WEB_ORIGIN\s*\r?\n\s*value:\s*([^\r\n#]+)/.exec(src);
    const labUrlMatch = /name:\s*LAB_URL_TEMPLATE\s*\r?\n\s*value:\s*([^\r\n#]+)/.exec(src);
    if (webOriginMatch && labUrlMatch) {
      try {
        const webHost = new URL(webOriginMatch[1]!.trim()).hostname.toLowerCase();
        const labTemplate = labUrlMatch[1]!.trim().replace('{lab}', 'sample-lab');
        const labHost = new URL(labTemplate).hostname.toLowerCase();
        if (webHost === labHost) {
          issues.push(
            `[P0-2] deploy/cloud-run/service-portal.yaml LAB_URL_TEMPLATE host ("${labHost}") must be separate from WEB_ORIGIN host ("${webHost}")`,
          );
        }
      } catch {
        issues.push(
          '[P0-2] deploy/cloud-run/service-portal.yaml contains invalid WEB_ORIGIN or LAB_URL_TEMPLATE',
        );
      }
    }
  }
  return issues;
}

/** P0-3 / FLG-021: Verify Cloud Functions `labHub` NEVER declares or reads `MASTER_SECRET`. */
export function checkFunctionsLabHubIsolation(rootDir: string): string[] {
  const issues: string[] = [];
  const fnSrcDir = join(rootDir, 'functions', 'src');
  if (!existsSync(fnSrcDir)) return issues;
  const files = walkFiles(fnSrcDir, (_full, name) => /\.(ts|js|mjs|cjs)$/.test(name));
  for (const f of files) {
    const rel = normRel(rootDir, f);
    const code = stripJsComments(readFileSync(f, 'utf8'));
    const labHubMatch = /export\s+const\s+labHub\s*=[\s\S]*?\);/m.exec(code);
    if (labHubMatch && /\bMASTER_SECRET\b/.test(labHubMatch[0])) {
      issues.push(
        `[P0-3/FLG-021] ${rel}: labHub Cloud Function must NEVER declare or read MASTER_SECRET`,
      );
    }
  }
  return issues;
}

/** P0-1: Verify `apps/portal/routes/auth.ts` prevents unauthenticated registration into existing accounts. */
export function checkRegistrationAuthLockdown(rootDir: string): string[] {
  const issues: string[] = [];
  const authRoutesPath = join(rootDir, 'apps', 'portal', 'routes', 'auth.ts');
  if (!existsSync(authRoutesPath)) return issues;
  const code = stripJsComments(readFileSync(authRoutesPath, 'utf8'));
  const startMatch = /r\.post\(\s*['"]\/register['"]/.exec(code);
  if (!startMatch) return issues;
  const rest = code.slice(startMatch.index);
  const nextRouteOffset = rest.slice(1).search(/\n\s*r\.(get|post|put|patch|delete)\(/);
  const block = nextRouteOffset >= 0 ? rest.slice(0, nextRouteOffset + 1) : rest;
  if (!/ALLOW_DEV_QUICK_REGISTER/.test(block) || !/registration_disabled/.test(block)) {
    issues.push(
      '[P0-1] apps/portal/routes/auth.ts POST /register must be disabled by default and guarded by ALLOW_DEV_QUICK_REGISTER + NODE_ENV !== production',
    );
  }
  if (!/409/.test(block) || !/account_exists/.test(block)) {
    issues.push(
      '[P0-1] apps/portal/routes/auth.ts POST /register must reject existing accounts with 409 account_exists (never sign into existing users)',
    );
  }
  return issues;
}

export function runAllPlatformSecurityChecks(rootDir = process.cwd()): string[] {
  return [
    ...checkNoHardcodedSecrets(rootDir),
    ...checkNoUnsafeInnerHtml(rootDir),
    ...checkFirebaseRulesDenyByDefault(rootDir),
    ...checkContainerHardening(rootDir),
    ...checkSecurityHeadersConfig(rootDir),
    ...checkSeparateLabOrigin(rootDir),
    ...checkFunctionsLabHubIsolation(rootDir),
    ...checkRegistrationAuthLockdown(rootDir),
  ];
}

const isMain =
  process.argv[1] !== undefined &&
  (import.meta.url === pathToFileURL(process.argv[1]).href ||
    basename(process.argv[1]) === 'security-check.ts');

if (isMain) {
  const issues = runAllPlatformSecurityChecks(process.cwd());
  if (issues.length > 0) {
    console.error('Platform security check FAILED:');
    for (const i of issues) console.error(`  ✗ ${i}`);
    process.exit(1);
  }
  console.log(
    '✓ Platform security checks passed (secrets, XSS/innerHTML, Firebase rules, container hardening, HTTP security headers)',
  );
}
