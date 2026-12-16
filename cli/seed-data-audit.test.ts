import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

const ALLOWED_EMAIL_TLDS = ['.example', '.local', '.test'] as const;

const STATIC_FLAG_RE = /FLAG\{/i;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@([a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+)/g;
const CREDIT_CARD_16_RE = /(?<!\d)(?:\d{16}|\d{4}(?:[-\s]\d{4}){3})(?!\d)/;
const CCCD_12_RE = /(?<!\d)\d{12}(?!\d)/;
const SECRET_KEY_RE = /(?:AKIA|ghp_|AIza)/;

export interface AuditFinding {
  rule: string;
  match: string;
}

export function auditSampleContent(content: string): AuditFinding[] {
  const findings: AuditFinding[] = [];

  const flagMatch = STATIC_FLAG_RE.exec(content);
  if (flagMatch) {
    findings.push({ rule: 'static-flag', match: flagMatch[0] });
  }

  for (const m of content.matchAll(EMAIL_RE)) {
    const email = m[0];
    const domain = m[1].toLowerCase();
    const isReserved = ALLOWED_EMAIL_TLDS.some((tld) => domain.endsWith(tld));
    if (!isReserved) {
      findings.push({ rule: 'real-domain-email', match: email });
    }
  }

  const cardMatch = CREDIT_CARD_16_RE.exec(content);
  if (cardMatch) {
    findings.push({ rule: 'credit-card-16', match: cardMatch[0] });
  }

  const cccdMatch = CCCD_12_RE.exec(content);
  if (cccdMatch) {
    findings.push({ rule: 'cccd-12', match: cccdMatch[0] });
  }

  const secretMatch = SECRET_KEY_RE.exec(content);
  if (secretMatch) {
    findings.push({ rule: 'secret-key', match: secretMatch[0] });
  }

  return findings;
}

function collectSeedAndThemeFiles(rootDir: string): {
  seedFiles: string[];
  themeFiles: string[];
} {
  const labsDir = join(rootDir, 'labs');
  const seedFiles: string[] = [];
  if (existsSync(labsDir)) {
    for (const entry of readdirSync(labsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const seedPath = join(labsDir, entry.name, 'seed.ts');
      if (existsSync(seedPath)) {
        seedFiles.push(seedPath);
      }
    }
  }

  const themesDir = join(rootDir, 'apps', 'lab-shop', 'themes');
  const themeFiles: string[] = [];
  if (existsSync(themesDir)) {
    for (const entry of readdirSync(themesDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.json')) {
        themeFiles.push(join(themesDir, entry.name));
      }
    }
  }

  return { seedFiles, themeFiles };
}

describe('LEG-030: rà soát dữ liệu mẫu không chứa nội dung nhạy cảm', () => {
  it('mọi labs/*/seed.ts và apps/lab-shop/themes/*.json đều sạch theo bộ quy tắc kiểm tra', () => {
    const rootDir = join(import.meta.dirname, '..');
    const { seedFiles, themeFiles } = collectSeedAndThemeFiles(rootDir);

    assert.ok(seedFiles.length >= 1, 'Phải tìm thấy ít nhất 1 tệp labs/*/seed.ts');
    assert.ok(themeFiles.length >= 1, 'Phải tìm thấy ít nhất 1 tệp apps/lab-shop/themes/*.json');

    const targets = [...seedFiles, ...themeFiles];
    const violations: string[] = [];

    for (const filePath of targets) {
      const content = readFileSync(filePath, 'utf8');
      const findings = auditSampleContent(content);
      for (const f of findings) {
        violations.push(`${relative(rootDir, filePath)}: [${f.rule}] "${f.match}"`);
      }
    }

    assert.deepEqual(
      violations,
      [],
      `Phát hiện dữ liệu nhạy cảm/cấm trong dữ liệu mẫu:\n${violations.join('\n')}`,
    );
  });

  it('bộ quy tắc bắt đúng flag tĩnh, email tên miền thật, thẻ 16 số, CCCD 12 số và khoá bí mật', () => {
    assert.deepEqual(
      auditSampleContent(
        'alice@minimart.example bob@shop.local carol@corp.test FLAG_PLACEHOLDER order_id=1005',
      ),
      [],
    );

    const staticFlag = auditSampleContent('note: "' + 'FLAG' + '{static_demo}"');
    assert.ok(staticFlag.some((f) => f.rule === 'static-flag'));

    const realEmail = auditSampleContent('contact: user@gmail.com');
    assert.ok(realEmail.some((f) => f.rule === 'real-domain-email'));

    const cardCompact = auditSampleContent('card: 4111111111111111');
    assert.ok(cardCompact.some((f) => f.rule === 'credit-card-16'));

    const cardGrouped = auditSampleContent('card: 4111-2222-3333-4444');
    assert.ok(cardGrouped.some((f) => f.rule === 'credit-card-16'));

    const cccd = auditSampleContent('cccd: 079200012345');
    assert.ok(cccd.some((f) => f.rule === 'cccd-12'));

    const awsKey = auditSampleContent('key = "' + 'AKIA' + 'IOSFODNN7DUMMY00"');
    assert.ok(awsKey.some((f) => f.rule === 'secret-key'));

    const ghToken = auditSampleContent('token = "' + 'ghp_' + 'dummyTokenValue12345"');
    assert.ok(ghToken.some((f) => f.rule === 'secret-key'));

    const googleKey = auditSampleContent('apiKey = "' + 'AIza' + 'SyDummyKeyForAuditTest"');
    assert.ok(googleKey.some((f) => f.rule === 'secret-key'));
  });
});
