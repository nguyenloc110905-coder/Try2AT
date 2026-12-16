import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NO_SPOILERS_COPY, formatNoSpoilersText } from './no-spoilers-copy';

const MIN_BODY_WORDS = 40;
const MAX_BODY_WORDS = 90;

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
  'writeup',
  'spoiler',
  'danh sách gian lận',
  'gian lận',
];

/** Từ ngữ giảng đạo, lên lớp hoặc phán xét cần tránh. */
const PREACHY_TERMS: readonly string[] = [
  'hãy nhớ',
  'bạn phải',
  'bạn cần phải',
  'điều quan trọng là',
  'cố gắng lên',
  'đừng bỏ cuộc',
  'không có đường tắt',
  'thành công',
  'kiên trì',
  'tự giác',
  'kém',
  'yếu',
  'dốt',
  'ngốc',
  'lười',
  'xấu hổ',
  'phạt',
  'trừ điểm',
  'bị phạt',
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

describe('NO_SPOILERS_COPY (UXP-008)', () => {
  it('chỉ gồm đúng một đoạn văn ngắn (≤ 90 từ) kèm tiêu đề rõ ràng', () => {
    assert.ok(NO_SPOILERS_COPY.title.trim().length > 0, 'tiêu đề không được rỗng');
    assert.equal(/\r|\n/.test(NO_SPOILERS_COPY.title), false, 'tiêu đề phải trên một dòng');

    const body = NO_SPOILERS_COPY.body.trim();
    assert.ok(body.length > 0, 'đoạn văn không được rỗng');
    assert.equal(/\r|\n/.test(body), false, 'nội dung phải là đúng một đoạn văn duy nhất');

    const bodyWords = computeWordCount(body);
    assert.ok(
      bodyWords >= MIN_BODY_WORDS,
      `đoạn văn quá ngắn (${bodyWords} từ, tối thiểu ${MIN_BODY_WORDS} từ)`,
    );
    assert.ok(
      bodyWords <= MAX_BODY_WORDS,
      `đoạn văn quá dài (${bodyWords} từ, tối đa ${MAX_BODY_WORDS} từ)`,
    );
  });

  it('xưng "bạn" và dùng đúng thuật ngữ chuẩn §7.7 cùng thông tin mở lời giải thực tế', () => {
    const body = NO_SPOILERS_COPY.body;

    assert.equal(hasTerm(body, 'bạn'), true, 'nội dung phải xưng "bạn"');
    assert.equal(hasTerm(body, 'lab'), true, 'thiếu thuật ngữ "lab"');
    assert.equal(hasTerm(body, 'flag'), true, 'thiếu thuật ngữ "flag"');
    assert.equal(hasTerm(body, 'gợi ý'), true, 'thiếu thuật ngữ "gợi ý"');
    assert.equal(hasTerm(body, 'lời giải'), true, 'thiếu thuật ngữ "lời giải"');
    assert.equal(hasTerm(body, 'người học'), true, 'thiếu thuật ngữ "người học"');
    assert.equal(hasTerm(body, 'giảng viên'), true, 'thiếu thuật ngữ "giảng viên"');
    assert.match(body, /L0[–-]L3/);
    assert.match(body, /L4/);
    assert.match(body, /(bảy|7) ngày/i);
  });

  it('không chứa dấu chấm than', () => {
    const allText = formatNoSpoilersText(NO_SPOILERS_COPY);
    assert.equal(allText.includes('!'), false, 'không được dùng dấu chấm than trong copy');
  });

  it('không chứa thuật ngữ cấm theo §7.7', () => {
    const allText = formatNoSpoilersText(NO_SPOILERS_COPY);

    for (const term of FORBIDDEN_TERMS) {
      assert.equal(hasTerm(allText, term), false, `phát hiện thuật ngữ cấm "${term}" trong copy`);
    }
  });

  it('không chứa từ ngữ giảng đạo hoặc phán xét', () => {
    const allText = formatNoSpoilersText(NO_SPOILERS_COPY);

    for (const term of PREACHY_TERMS) {
      assert.equal(
        hasTerm(allText, term),
        false,
        `phát hiện ngôn ngữ giảng đạo/phán xét "${term}" trong copy`,
      );
    }
  });
});
