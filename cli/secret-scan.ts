// REP-035 · Quét secret trong các dòng staged. Chạy từ .githooks/pre-commit, trước khi commit.
// Mục đích: chặn lỗi hay gặp (khoá riêng, khoá cloud, gán secret thật), không thay gitleaks trong CI.
import { execFileSync } from 'node:child_process';

export interface Finding {
  file: string;
  line: number;
  rule: string;
}

// Mẫu được ghép lúc chạy để chính file này không khớp khi bị quét.
const BEGIN = '-----' + 'BEGIN';
const RULES: Array<{ name: string; re: RegExp }> = [
  { name: 'khoá riêng (private key)', re: new RegExp(`${BEGIN} (?:[A-Z ]+ )?PRIVATE KEY-----`) },
  { name: 'khoá truy cập AWS', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'khoá API Google/Firebase', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'token GitHub', re: /\b(?:ghp|gho|ghs|ghu|github_pat)_[0-9A-Za-z_]{20,}\b/ },
  { name: 'service account JSON', re: /"private_key"\s*:\s*"-----/ },
  // Gán secret thật: tên nhạy cảm = giá trị dài, không phải ví dụ rõ ràng.
  {
    name: 'gán secret',
    re: /\b(?:MASTER_SECRET|LAB_SECRET|LAB_API_KEY|FIREBASE_SERVICE_ACCOUNT|PRIVATE_KEY)\s*[=:]\s*["']?([A-Za-z0-9+/_=-]{24,})/,
  },
];

const PLACEHOLDER =
  /(?:change[-_ ]?me|example|placeholder|your[-_ ]|xxxx|<[^>]+>|\$\{|process\.env)/i;

export function scanText(file: string, text: string): Finding[] {
  const out: Finding[] = [];
  text.split('\n').forEach((raw, i) => {
    if (PLACEHOLDER.test(raw)) return;
    for (const r of RULES) if (r.re.test(raw)) out.push({ file, line: i + 1, rule: r.name });
  });
  return out;
}

function stagedFiles(): string[] {
  return execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACM'], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean);
}

function main() {
  const findings: Finding[] = [];
  for (const f of stagedFiles()) {
    // Đọc nội dung staged, không phải file trong working tree.
    const text = execFileSync('git', ['show', `:${f}`], {
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024,
    });
    findings.push(...scanText(f, text));
  }
  if (!findings.length) return;
  console.error('pre-commit: nghi có secret trong file staged, commit bị chặn:');
  for (const x of findings) console.error(`  ${x.file}:${x.line}  ${x.rule}`);
  console.error(
    'Gỡ secret khỏi file. Nếu đã từng dán ở đâu đó, xoay secret trước (docs/runbooks/SECRET-LEAK.md).',
  );
  process.exit(1);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) main();
