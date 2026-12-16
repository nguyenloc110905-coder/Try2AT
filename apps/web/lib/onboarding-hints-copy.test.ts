import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ONBOARDING_HINTS_COPY,
  formatOnboardingHintsText,
  type OnboardingHintLevelCode,
} from './onboarding-hints-copy';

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
  'danh sách gian lận',
  'gian lận',
];

/** Ngôn ngữ phán xét, đổ lỗi hoặc gây xấu hổ cần tránh khi giải thích cơ chế gợi ý. */
const JUDGMENTAL_TERMS: readonly string[] = [
  'kém',
  'yếu',
  'dốt',
  'ngốc',
  'lười',
  'xấu hổ',
  'phạt',
  'trừ điểm',
  'bị phạt',
  'cảnh báo',
  'thất bại',
  'đáng tiếc',
  'sai rồi',
  'không cố gắng',
];

function computeWordCount(text: string): number {
  const words = text.match(/[\p{L}\p{N}]+/gu);
  return words ? words.length : 0;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasTerm(text: string, term: string): boolean {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, 'iu');
  return pattern.test(text);
}

describe('ONBOARDING_HINTS_COPY (UXP-007)', () => {
  it('có đủ 5 mức gợi ý L0–L4 với mô tả và điều kiện mở khớp docs/HINTS-SYSTEM.md', () => {
    const expectedLevels: readonly OnboardingHintLevelCode[] = ['L0', 'L1', 'L2', 'L3', 'L4'];
    assert.equal(ONBOARDING_HINTS_COPY.levels.length, 5);
    assert.deepEqual(
      ONBOARDING_HINTS_COPY.levels.map((item) => item.level),
      expectedLevels,
    );

    for (const item of ONBOARDING_HINTS_COPY.levels) {
      assert.ok(item.title.trim().length > 0, `thiếu tiêu đề cho ${item.level}`);
      assert.ok(item.summary.trim().length > 0, `thiếu mô tả cho ${item.level}`);
      assert.ok(item.unlockCondition.trim().length > 0, `thiếu điều kiện mở cho ${item.level}`);
    }

    const byLevel = new Map(ONBOARDING_HINTS_COPY.levels.map((item) => [item.level, item]));
    assert.match(byLevel.get('L0')?.unlockCondition ?? '', /luôn mở/i);
    assert.match(byLevel.get('L1')?.unlockCondition ?? '', /luôn mở/i);
    assert.match(byLevel.get('L2')?.unlockCondition ?? '', /30 phút/i);
    assert.match(byLevel.get('L2')?.unlockCondition ?? '', /(năm|5) lần nộp sai/i);
    assert.match(byLevel.get('L3')?.unlockCondition ?? '', /L2/);
    assert.match(byLevel.get('L3')?.unlockCondition ?? '', /ghi chú.*(ba|3) dòng/i);
    assert.match(byLevel.get('L4')?.unlockCondition ?? '', /giải xong/i);
    assert.match(byLevel.get('L4')?.unlockCondition ?? '', /(bảy|7) ngày/i);
  });

  it('có ghi chú trung tính về việc ghi nhận lượt mở gợi ý, thời gian hoạt động và bài thi cuối chương', () => {
    assert.ok(ONBOARDING_HINTS_COPY.title.trim().length > 0);
    assert.ok(ONBOARDING_HINTS_COPY.intro.trim().length > 0);
    assert.match(ONBOARDING_HINTS_COPY.neutralTrackingNote, /bình thường/i);
    assert.match(ONBOARDING_HINTS_COPY.neutralTrackingNote, /giảng viên/i);
    assert.match(ONBOARDING_HINTS_COPY.activityNote, /(năm|5) phút/i);
    assert.match(ONBOARDING_HINTS_COPY.capstoneNote.title, /bài thi cuối chương/i);
    assert.match(ONBOARDING_HINTS_COPY.capstoneNote.body, /không có.*gợi ý/i);
    assert.match(ONBOARDING_HINTS_COPY.capstoneNote.body, /số bước/i);
  });

  it('giữ nội dung ngắn gọn, dễ đọc trước khi gặp lần đầu', () => {
    const allText = formatOnboardingHintsText(ONBOARDING_HINTS_COPY);
    const wordCount = computeWordCount(allText);

    assert.ok(wordCount > 0, 'nội dung không được rỗng');
    assert.ok(
      wordCount <= MAX_WORD_COUNT,
      `nội dung quá dài (${wordCount} từ, tối đa ${MAX_WORD_COUNT} từ)`,
    );
  });

  it('không chứa thuật ngữ cấm theo CONVENTIONS.md §7.2 và §7.7', () => {
    const allText = formatOnboardingHintsText(ONBOARDING_HINTS_COPY);

    for (const term of FORBIDDEN_TERMS) {
      assert.equal(hasTerm(allText, term), false, `phát hiện thuật ngữ cấm "${term}" trong copy`);
    }
  });

  it('không chứa dấu chấm than', () => {
    const allText = formatOnboardingHintsText(ONBOARDING_HINTS_COPY);
    assert.equal(allText.includes('!'), false, 'không được dùng dấu chấm than trong copy');
  });

  it('không chứa ngôn ngữ phán xét hoặc đổ lỗi người học', () => {
    const allText = formatOnboardingHintsText(ONBOARDING_HINTS_COPY);

    for (const term of JUDGMENTAL_TERMS) {
      assert.equal(
        hasTerm(allText, term),
        false,
        `phát hiện ngôn ngữ phán xét "${term}" trong copy`,
      );
    }
  });
});
