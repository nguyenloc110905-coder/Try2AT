import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PLATFORM_HOW_IT_WORKS, formatPlatformHowItWorksText } from './onboarding-copy';

const MAX_WORD_COUNT = 250;

/** Thuật ngữ cấm theo CONVENTIONS.md §7.2 và §7.7. */
const FORBIDDEN_TERMS: readonly string[] = [
  'bài lab',
  'phòng lab',
  'challenge',
  'cờ',
  'đáp án',
  'hint',
  'capstone',
  'học viên',
  'sinh viên',
  'user',
  'admin',
  'quản trị viên',
  'chúng tôi',
];

function computeWordCount(text: string): number {
  const words = text.match(/[\p{L}\p{N}]+/gu);
  return words ? words.length : 0;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasForbiddenTerm(text: string, term: string): boolean {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, 'iu');
  return pattern.test(text);
}

describe('PLATFORM_HOW_IT_WORKS copy (UXP-006)', () => {
  it('có đủ tiêu đề, thời gian đọc 1 phút, 4 bước trực quan và ranh giới portal/lab', () => {
    assert.ok(PLATFORM_HOW_IT_WORKS.title.length > 0);
    assert.equal(PLATFORM_HOW_IT_WORKS.readingTime, '1 phút');
    assert.equal(
      PLATFORM_HOW_IT_WORKS.flowSummary,
      'Chọn lab → Mở môi trường riêng → Tìm flag của riêng bạn → Nộp flag và đọc lời giải',
    );

    const expectedStepTitles = [
      'Chọn lab',
      'Mở môi trường riêng',
      'Tìm flag của riêng bạn',
      'Nộp flag và đọc lời giải',
    ];
    assert.equal(PLATFORM_HOW_IT_WORKS.steps.length, 4);
    assert.deepEqual(
      PLATFORM_HOW_IT_WORKS.steps.map((step) => step.title),
      expectedStepTitles,
    );
    assert.deepEqual(
      PLATFORM_HOW_IT_WORKS.steps.map((step) => step.order),
      [1, 2, 3, 4],
    );
    for (const step of PLATFORM_HOW_IT_WORKS.steps) {
      assert.ok(step.summary.trim().length > 0);
    }

    assert.ok(PLATFORM_HOW_IT_WORKS.boundary.title.trim().length > 0);
    assert.ok(PLATFORM_HOW_IT_WORKS.boundary.portalRole.trim().length > 0);
    assert.ok(PLATFORM_HOW_IT_WORKS.boundary.labRole.trim().length > 0);
    assert.ok(PLATFORM_HOW_IT_WORKS.boundary.outOfScope.length > 0);
  });

  it('giữ tổng độ dài trong ngưỡng đọc một phút (≤ 250 từ)', () => {
    const allText = formatPlatformHowItWorksText(PLATFORM_HOW_IT_WORKS);
    const wordCount = computeWordCount(allText);

    assert.ok(wordCount > 0, 'nội dung không được rỗng');
    assert.ok(
      wordCount <= MAX_WORD_COUNT,
      `nội dung quá dài (${wordCount} từ, tối đa ${MAX_WORD_COUNT} từ)`,
    );
  });

  it('không chứa thuật ngữ cấm theo CONVENTIONS.md §7.2 và §7.7', () => {
    const allText = formatPlatformHowItWorksText(PLATFORM_HOW_IT_WORKS);

    for (const term of FORBIDDEN_TERMS) {
      assert.equal(
        hasForbiddenTerm(allText, term),
        false,
        `phát hiện thuật ngữ cấm "${term}" trong copy`,
      );
    }
  });

  it('không sử dụng dấu chấm than', () => {
    const allText = formatPlatformHowItWorksText(PLATFORM_HOW_IT_WORKS);
    assert.equal(allText.includes('!'), false, 'không được dùng dấu chấm than trong copy');
  });
});
