import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '..', '..', '..');
const svgPath = path.join(repoRoot, 'apps', 'web', 'public', 'images', 'flag-submission-guide.svg');
const docPath = path.join(repoRoot, 'docs', 'hoc-vien', 'flag-la-gi-va-nop-o-dau.md');
const cardPath = path.join(currentDir, 'FlagGuideCard.tsx');

const LONG_HEX_PATTERN = /\b[0-9a-f]{32,}\b/i;
const REAL_FLAG_HEX_PATTERN = /FLAG\{[0-9a-f]{16,}\}/i;
const SECRET_PATTERNS: readonly RegExp[] = [
  /MASTER_SECRET\s*=/,
  /LAB_SECRET\s*=/,
  /BEGIN\s+(?:RSA\s+|EC\s+)?PRIVATE\s+KEY/,
  /\bAIza[0-9A-Za-z_-]{20,}\b/,
  /\bsk-[0-9A-Za-z]{20,}\b/,
];

function assertNoSecretOrRealFlag(content: string, label: string): void {
  assert.doesNotMatch(content, LONG_HEX_PATTERN, `${label} không được chứa chuỗi hex từ 32 ký tự`);
  assert.doesNotMatch(
    content,
    REAL_FLAG_HEX_PATTERN,
    `${label} không được chứa chuỗi giống flag thật dạng hex`,
  );
  for (const pattern of SECRET_PATTERNS) {
    assert.doesNotMatch(content, pattern, `${label} không được chứa secret (${pattern.source})`);
  }
}

test('UXP-009: SVG hướng dẫn nộp flag tồn tại, hợp lệ, có title/desc và không lộ secret hay flag thật', async () => {
  const info = await stat(svgPath);
  assert.ok(info.isFile() && info.size > 0, 'tệp SVG phải tồn tại và không rỗng');

  const svg = await readFile(svgPath, 'utf8');
  assert.match(
    svg,
    /<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/,
    'thiếu thẻ <svg> hợp lệ',
  );
  assert.match(svg, /<\/svg>\s*$/, 'thiếu thẻ đóng </svg>');
  assert.match(svg, /role="img"/, 'SVG phải khai báo role="img"');

  const titleMatch = svg.match(/<title\b[^>]*>([^<]+)<\/title>/);
  assert.ok(titleMatch && titleMatch[1] && titleMatch[1].trim().length > 0, 'SVG phải có <title>');

  const descMatch = svg.match(/<desc\b[^>]*>([\s\S]+?)<\/desc>/);
  assert.ok(descMatch && descMatch[1] && descMatch[1].trim().length > 0, 'SVG phải có <desc>');

  assert.match(svg, /FLAG\{/, 'SVG phải minh hoạ định dạng FLAG{...}');
  assert.match(svg, /Nộp flag/, 'SVG phải nêu đúng tên khung Nộp flag');
  assert.match(svg, /L4/, 'SVG phải nhắc mở lời giải L4');
  assert.match(svg, /flag riêng/i, 'SVG phải nhắc mỗi người học có flag riêng');
  const visibleSvgText = svg.replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(visibleSvgText, /!/, 'SVG không dùng dấu chấm than theo CONVENTIONS §7');

  assertNoSecretOrRealFlag(svg, 'flag-submission-guide.svg');
});

test('UXP-009: tài liệu người học và FlagGuideCard trỏ đúng hình minh hoạ và không lộ secret', async () => {
  const [doc, card] = await Promise.all([readFile(docPath, 'utf8'), readFile(cardPath, 'utf8')]);

  assert.match(
    doc,
    /flag-submission-guide\.svg/,
    'tài liệu phải nhúng ảnh flag-submission-guide.svg',
  );
  assert.match(doc, /10 lần/, 'tài liệu phải nêu giới hạn 10 lần');
  assert.match(doc, /5 phút/, 'tài liệu phải nêu khung thời gian 5 phút');
  assert.match(doc, /flag riêng/i, 'tài liệu phải giải thích mỗi người học có flag riêng');
  assert.doesNotMatch(
    doc.replace(/!\[/g, '['),
    /!/,
    'tài liệu không dùng dấu chấm than theo CONVENTIONS §7',
  );
  assertNoSecretOrRealFlag(doc, 'flag-la-gi-va-nop-o-dau.md');

  assert.match(
    card,
    /\/images\/flag-submission-guide\.svg/,
    'FlagGuideCard phải dùng đúng đường dẫn /images/flag-submission-guide.svg',
  );
  assert.match(card, /\balt=/, 'FlagGuideCard phải đặt thuộc tính alt rõ ràng cho hình');
  assertNoSecretOrRealFlag(card, 'FlagGuideCard.tsx');
});
