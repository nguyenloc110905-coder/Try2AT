import assert from 'node:assert/strict';
import { access, readFile } from 'fs/promises';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

interface JudgmentalRule {
  readonly label: string;
  readonly pattern: RegExp;
}

interface ToneMatch {
  readonly file: string;
  readonly line: number;
  readonly rule: string;
  readonly excerpt: string;
}

const THIS_DIR = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = resolve(THIS_DIR, '..');

/** Các tệp UI có chứa hoặc hiển thị thông tin liên quan đến gợi ý và tiến độ trong apps/web/. */
const REQUIRED_HINT_UI_FILES: readonly string[] = [
  'app/page.tsx',
  'app/(app)/home/page.tsx',
  'app/(app)/labs/[id]/page.tsx',
  'app/(app)/labs/[id]/writeup/page.tsx',
  'app/(app)/profile/page.tsx',
  'app/(app)/staff/page.tsx',
  'app/(app)/admin/page.tsx',
  'app/(app)/admin/stats/page.tsx',
  'app/(app)/admin/users/page.tsx',
  'app/(app)/admin/users/[uid]/page.tsx',
];

/** Các tệp thành phần gợi ý bổ sung (ví dụ từ UXP-022) — tự động quét khi tồn tại. */
const OPTIONAL_HINT_UI_FILES: readonly string[] = [
  'components/hint-confirm.ts',
  'components/HintConfirmModal.tsx',
];

/** Danh sách từ/cụm từ phán xét, trừ điểm hoặc cảnh cáo không được phép xuất hiện ở UI gợi ý. */
const JUDGMENTAL_RULES: readonly JudgmentalRule[] = [
  { label: 'đã dùng tới', pattern: /đã dùng tới/iu },
  { label: 'bị phạt', pattern: /bị phạt/iu },
  { label: 'trừng phạt', pattern: /trừng phạt/iu },
  { label: 'trừ điểm', pattern: /trừ điểm/iu },
  { label: 'gian lận', pattern: /gian lận/iu },
  { label: 'lạm dụng', pattern: /lạm dụng/iu },
  { label: 'đầu hàng', pattern: /đầu hàng/iu },
  { label: 'thua cuộc', pattern: /thua cuộc/iu },
  { label: 'bỏ cuộc', pattern: /bỏ cuộc/iu },
  { label: 'thất bại', pattern: /thất bại/iu },
  { label: 'xấu hổ', pattern: /xấu hổ/iu },
  { label: 'đáng tiếc', pattern: /đáng tiếc/iu },
  { label: 'lười', pattern: /lười/iu },
  { label: 'đừng mở', pattern: /đừng mở/iu },
  { label: 'cảnh cáo', pattern: /cảnh cáo/iu },
  { label: 'cảnh báo', pattern: /cảnh báo/iu },
  { label: 'không có cửa sau', pattern: /không có cửa sau/iu },
  { label: 'khỏi phải nghĩ', pattern: /khỏi phải nghĩ/iu },
  { label: 'yếu', pattern: /(?:^|[^\p{L}])yếu(?:$|[^\p{L}])/iu },
  { label: 'kém', pattern: /(?:^|[^\p{L}])kém(?:$|[^\p{L}])/iu },
];

function findJudgmentalMatches(file: string, source: string): ToneMatch[] {
  const matches: ToneMatch[] = [];
  const lines = source.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const lineText = lines[index] ?? '';
    for (const rule of JUDGMENTAL_RULES) {
      if (rule.pattern.test(lineText)) {
        matches.push({
          file,
          line: index + 1,
          rule: rule.label,
          excerpt: lineText.trim(),
        });
      }
    }
  }

  return matches;
}

async function fileExists(absPath: string): Promise<boolean> {
  try {
    await access(absPath);
    return true;
  } catch {
    return false;
  }
}

test('UXP-023: bộ kiểm tra phát hiện đúng các từ ngữ phán xét và không báo nhầm câu trung tính', () => {
  const badSamples = [
    'Bạn đã dùng tới mức gợi ý L3.',
    'Mở gợi ý nhiều sẽ bị phạt hoặc trừ điểm.',
    'Hành vi gian lận và lạm dụng gợi ý.',
    'Đừng đầu hàng hay thua cuộc sớm như vậy.',
    'Học viên yếu mới phải xem gợi ý.',
  ];

  for (const sample of badSamples) {
    const hits = findJudgmentalMatches('sample.tsx', sample);
    assert.ok(hits.length > 0, `phải phát hiện sắc thái phán xét trong: "${sample}"`);
  }

  const neutralSamples = [
    'Mở gợi ý là một phần bình thường của quá trình học; mức gợi ý đã xem được ghi nhận để bạn và giảng viên theo dõi tiến độ.',
    'Mở gợi ý mức L2',
    'Mức gợi ý đang mở',
    'Điều kiện còn thiếu: 30 phút hoạt động.',
  ];

  for (const sample of neutralSamples) {
    const hits = findJudgmentalMatches('sample.tsx', sample);
    assert.deepEqual(hits, [], `không được báo nhầm câu trung tính: "${sample}"`);
  }
});

test('UXP-023: toàn bộ tệp UI gợi ý trong apps/web không chứa từ ngữ phán xét', async () => {
  const filesToScan: string[] = [...REQUIRED_HINT_UI_FILES];

  for (const relPath of OPTIONAL_HINT_UI_FILES) {
    if (await fileExists(resolve(WEB_ROOT, relPath))) {
      filesToScan.push(relPath);
    }
  }

  const violations: ToneMatch[] = [];

  for (const relPath of filesToScan) {
    const absPath = resolve(WEB_ROOT, relPath);
    const content = await readFile(absPath, 'utf8');
    assert.ok(content.trim().length > 0, `tệp UI không được rỗng: ${relPath}`);
    violations.push(...findJudgmentalMatches(relPath, content));
  }

  assert.deepEqual(
    violations,
    [],
    `Phát hiện từ ngữ mang tính phán xét trong UI gợi ý:\n${violations
      .map((v) => `- ${v.file}:${v.line} [${v.rule}] ${v.excerpt}`)
      .join('\n')}`,
  );
});

test('UXP-023: trang chi tiết lab có câu trấn an trung tính về việc mở gợi ý và không dùng dấu chấm than', async () => {
  const labPagePath = resolve(WEB_ROOT, 'app/(app)/labs/[id]/page.tsx');
  const content = await readFile(labPagePath, 'utf8');

  const reassuranceMatch = content.match(
    /Mở gợi ý là một phần bình thường của quá trình học[^<]*/u,
  );
  assert.ok(
    reassuranceMatch,
    'HintsPanel trong labs/[id]/page.tsx phải có câu trấn an trung tính về việc mở gợi ý',
  );

  const normalized = reassuranceMatch[0].replace(/\s+/g, ' ').trim();
  assert.equal(
    normalized.includes('!'),
    false,
    `câu trấn an trung tính không được dùng dấu chấm than: "${normalized}"`,
  );
});
