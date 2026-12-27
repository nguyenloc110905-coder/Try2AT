import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Server } from 'node:http';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '../apps/portal/app.ts';
import { loadConfig } from '../apps/portal/config.ts';
import { Client } from '../cli/harness.ts';
import { MemoryStore } from './store.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function walkFiles(dir: string, predicate: (filePath: string) => boolean): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.next') || entry.name === '.git')
      continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, predicate));
    } else if (predicate(full)) {
      results.push(full);
    }
  }
  return results;
}

function extractRelativeMarkdownLinks(markdown: string): string[] {
  // Strip fenced code blocks before scanning markdown links.
  const withoutCode = markdown.replace(/```[\s\S]*?```/g, '');
  const links: string[] = [];
  const regex = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(withoutCode)) !== null) {
    const raw = match[1].trim();
    if (
      !raw ||
      raw.startsWith('http://') ||
      raw.startsWith('https://') ||
      raw.startsWith('mailto:') ||
      raw.startsWith('#') ||
      raw.startsWith('/')
    ) {
      continue;
    }
    const cleanTarget = raw.split('#')[0].split('?')[0];
    if (cleanTarget.endsWith('.md')) {
      links.push(cleanTarget);
    }
  }
  return links;
}

describe('DOC / LEG / TEA — Documentation, Legal & Seed Hygiene Integrity', () => {
  const docsDir = path.join(ROOT, 'docs');
  const docFiles = walkFiles(docsDir, (p) => p.endsWith('.md'));

  it('DOC-040 / DOC-043: all indexed docs in docs/README.md exist and all relative .md links resolve', () => {
    const hubPath = path.join(docsDir, 'README.md');
    const hubText = fs.readFileSync(hubPath, 'utf8');
    const hubLinks = extractRelativeMarkdownLinks(hubText);
    assert.ok(
      hubLinks.length >= 25,
      `Expected comprehensive docs hub index, found ${hubLinks.length}`,
    );

    const requiredDocs = [
      'ARCHITECTURE.md',
      'CHANGELOG.md',
      'guides/LEARNER-GUIDE.md',
      'guides/INSTRUCTOR-GUIDE.md',
      'guides/LAB-AUTHORING-GUIDE.md',
      'legal/PRIVACY-POLICY.md',
      'legal/TERMS-AND-RULES.md',
      'legal/DATA-RETENTION-AND-GDPR.md',
      'legal/LICENSES-AND-ATTRIBUTION.md',
      'governance/ENGINEERING-WORKFLOW.md',
      'governance/CONTENT-GOVERNANCE.md',
    ];
    for (const rel of requiredDocs) {
      assert.ok(hubLinks.includes(rel), `docs/README.md must index ${rel}`);
      assert.ok(
        fs.existsSync(path.join(docsDir, rel)),
        `Indexed doc does not exist on disk: docs/${rel}`,
      );
    }

    const mdRoots = [
      ...docFiles,
      path.join(ROOT, 'README.md'),
      path.join(ROOT, 'CONTRIBUTING.md'),
      path.join(ROOT, 'CONVENTIONS.md'),
    ].filter((p) => fs.existsSync(p));

    const broken: string[] = [];
    for (const file of mdRoots) {
      const content = fs.readFileSync(file, 'utf8');
      for (const relLink of extractRelativeMarkdownLinks(content)) {
        const resolved = path.resolve(path.dirname(file), relLink);
        if (!fs.existsSync(resolved)) {
          broken.push(`${path.relative(ROOT, file)} -> ${relLink}`);
        }
      }
    }
    assert.deepEqual(broken, [], `Broken relative markdown links detected:\n${broken.join('\n')}`);
  });

  it('DOC / TEA: zero signer/reviewer lines and zero hardcoded flags/secrets in docs/', () => {
    const forbiddenLinePatterns = [
      /\bSigned-off-by:/i,
      /\bReviewed-by:/i,
      /\bApproved-by:/i,
      /^\s*[-*]?\s*\**(?:Reviewer|Signer)\**:/im,
      /reviewer đề xuất/i,
      /Người ký\s*:/i,
      /Người duyệt\s*:/i,
    ];
    const secretPatterns = [
      /FLAG\{[0-9a-f]{20}\}/,
      /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
      /\bAIza[0-9A-Za-z_-]{35}\b/,
      /\bghp_[0-9A-Za-z]{36}\b/,
    ];

    const violations: string[] = [];
    for (const file of docFiles) {
      const rel = path.relative(ROOT, file);
      const text = fs.readFileSync(file, 'utf8');
      for (const re of forbiddenLinePatterns) {
        if (re.test(text))
          violations.push(`${rel}: matched forbidden reviewer/signer pattern ${re}`);
      }
      for (const re of secretPatterns) {
        if (re.test(text)) violations.push(`${rel}: matched hardcoded flag/secret pattern ${re}`);
      }
    }
    assert.deepEqual(violations, [], `Doc hygiene violations:\n${violations.join('\n')}`);
  });

  it('LEG-027 / LEG-028 / LEG-029: seed data across labs/, apps/lab-shop/, and apps/hr-portal/ contains zero real PII', () => {
    const seedFiles = [
      ...walkFiles(path.join(ROOT, 'labs'), (p) => path.basename(p) === 'seed.ts'),
      ...walkFiles(
        path.join(ROOT, 'apps', 'lab-shop'),
        (p) => p.endsWith('.ts') && !p.endsWith('.test.ts'),
      ),
      path.join(ROOT, 'apps', 'hr-portal', 'seed.ts'),
    ].filter((p) => fs.existsSync(p));

    assert.ok(seedFiles.length >= 5, 'Expected lab/app seed files to scan');

    const piiPatterns = [
      /@(?:gmail|yahoo|hotmail|outlook|icloud|protonmail)\.com\b/i,
      /\b\d{3}-\d{2}-\d{4}\b/, // US SSN format
    ];

    const hits: string[] = [];
    for (const file of seedFiles) {
      const text = fs.readFileSync(file, 'utf8');
      for (const re of piiPatterns) {
        if (re.test(text)) {
          hits.push(`${path.relative(ROOT, file)}: matched ${re}`);
        }
      }
    }
    assert.deepEqual(hits, [], `Potential real PII found in seed data:\n${hits.join('\n')}`);
  });

  it('LEG-010 / LEG-011 / LEG-020: public legal routes (/privacy, /rules, /terms) exist, disclose required policies, and stay unblocked in middleware', () => {
    const privacyPath = path.join(ROOT, 'apps', 'web', 'app', 'privacy', 'page.tsx');
    const rulesPath = path.join(ROOT, 'apps', 'web', 'app', 'rules', 'page.tsx');
    const termsPath = path.join(ROOT, 'apps', 'web', 'app', 'terms', 'page.tsx');
    const middlewarePath = path.join(ROOT, 'apps', 'web', 'middleware.ts');

    for (const routeFile of [privacyPath, rulesPath, termsPath, middlewarePath]) {
      assert.ok(fs.existsSync(routeFile), `Missing required legal/middleware file: ${routeFile}`);
    }

    const privacy = fs.readFileSync(privacyPath, 'utf8');
    assert.match(privacy, /psess/, 'Privacy page must disclose essential psess cookie');
    assert.match(privacy, /HttpOnly/, 'Privacy page must disclose HttpOnly cookie property');
    assert.match(
      privacy,
      /zero advertising cookies/i,
      'Privacy page must disclose zero ad-tracking cookies',
    );
    assert.match(
      privacy,
      /Instructors/i,
      'Privacy page must disclose instructor visibility (LEG-010)',
    );
    assert.match(privacy, /\/api\/me\/export/, 'Privacy page must document GDPR export endpoint');
    assert.match(privacy, /DELETE \/api\/me/, 'Privacy page must document account self-deletion');

    // Văn bản nội quy nằm trong component dùng chung với hộp xác nhận tại chỗ.
    const rules =
      fs.readFileSync(rulesPath, 'utf8') +
      fs.readFileSync(path.join(ROOT, 'apps', 'web', 'components', 'RulesList.tsx'), 'utf8');
    assert.match(
      rules,
      /Authorized targets only/i,
      'Rules page must specify authorized targets only',
    );
    assert.match(rules, /out of scope/i, 'Rules page must declare Academy Portal out of scope');
    assert.match(rules, /acceptRules/, 'Rules page must record acceptance via Portal API');

    const terms = fs.readFileSync(termsPath, 'utf8');
    assert.match(terms, /MIT License/, 'Terms page must include MIT open-source license notice');
    assert.match(terms, /\/rules/, 'Terms page must link to Rules of Engagement');
    assert.match(terms, /\/privacy/, 'Terms page must link to Privacy Policy');

    const middleware = fs.readFileSync(middlewarePath, 'utf8');
    const matcherBlock = middleware.slice(middleware.indexOf('matcher:'));
    assert.doesNotMatch(matcherBlock, /['"]\/privacy/, '/privacy must remain publicly accessible');
    assert.doesNotMatch(matcherBlock, /['"]\/rules/, '/rules must remain publicly accessible');
    assert.doesNotMatch(matcherBlock, /['"]\/terms/, '/terms must remain publicly accessible');
  });

  it('LEG-017 / LEG-018: REQUIRE_RULES_ACCEPTANCE=1 gates lab launch until learner accepts rules', async () => {
    const store = new MemoryStore();
    const cfg = loadConfig({
      MASTER_SECRET: 'test-master-secret-test-master-secret-99',
      ALLOW_UNVERIFIED: '1',
      REQUIRE_RULES_ACCEPTANCE: '1',
      HEALTH_FILE: '/nonexistent',
      LAB_URL_TEMPLATE: 'http://lab.test',
      INVITES: 'stu1:u_stu1:Learner One',
      FIREBASE_PROJECT_ID: 'test',
    } as NodeJS.ProcessEnv);

    const srv: Server = createApp(cfg, store).listen(0);
    try {
      const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
      const client = new Client(base);

      const login = await client.post('/api/login', { code: 'stu1' });
      assert.equal(login.status, 200);

      // Before accepting rules, launching any lab must be blocked with 403 rules_not_accepted.
      const blocked = await client.post('/api/labs/ch01-orders-idor/launch', {});
      assert.equal(blocked.status, 403);
      assert.equal(blocked.json().code, 'rules_not_accepted');

      // Accept rules and verify timestamp is persisted.
      const accepted = await client.post('/api/me/accept-rules', { version: '2026.1' });
      assert.equal(accepted.status, 200);
      assert.ok(typeof accepted.json().rulesAcceptedAt === 'number');

      // After acceptance, launching succeeds.
      const allowed = await client.post('/api/labs/ch01-orders-idor/launch', {});
      assert.equal(allowed.status, 200);
      assert.ok(typeof allowed.json().url === 'string');
    } finally {
      srv.close();
    }
  });
});
