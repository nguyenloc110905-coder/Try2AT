import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  FIRST_LAB_CTA_LABEL,
  FIRST_LAB_FALLBACK_TITLE,
  FIRST_LAB_ID,
  deriveFirstLabHref,
  isNewLearner,
  resolveFirstLabTarget,
  type FirstLabHomeInput,
} from './first-lab';
import type { LabSummary } from './types';

function createLab(overrides: Partial<LabSummary> = {}): LabSummary {
  return {
    id: FIRST_LAB_ID,
    chapter: 1,
    title: FIRST_LAB_FALLBACK_TITLE,
    mode: 'guided',
    class: 'A',
    tags: ['idor'],
    solved: false,
    started: false,
    ...overrides,
  };
}

describe('first-lab target resolver', () => {
  it('rơi về lab nhập môn mặc định khi chưa có danh sách lab và dữ liệu trang chủ', () => {
    const target = resolveFirstLabTarget();

    assert.equal(target.id, FIRST_LAB_ID);
    assert.equal(target.title, FIRST_LAB_FALLBACK_TITLE);
    assert.equal(target.href, `/labs/${FIRST_LAB_ID}`);
    assert.equal(target.ctaLabel, FIRST_LAB_CTA_LABEL);
    assert.equal(target.ctaLabel, 'Bắt đầu lab đầu tiên');
  });

  it('ưu tiên lab nhập môn ch01-orders-idor khi có mặt và chưa giải trong danh sách lab', () => {
    const labs: LabSummary[] = [
      createLab({ id: 'ch02-jwt-none', chapter: 2, title: 'Token không chữ ký', tags: ['jwt'] }),
      createLab({
        id: FIRST_LAB_ID,
        chapter: 1,
        title: 'Đơn hàng của người khác',
        tags: ['idor'],
        started: true,
      }),
    ];
    const home: FirstLabHomeInput = {
      stats: { solved: 0 },
      next: {
        id: 'ch02-jwt-none',
        title: 'Token không chữ ký',
        chapter: 2,
        tags: ['jwt'],
        inProgress: false,
      },
    };

    const target = resolveFirstLabTarget(labs, home);

    assert.equal(target.id, FIRST_LAB_ID);
    assert.equal(target.title, 'Đơn hàng của người khác');
    assert.equal(target.href, '/labs/ch01-orders-idor');
    assert.equal(target.ctaLabel, 'Bắt đầu lab đầu tiên');
    assert.equal(target.chapter, 1);
    assert.deepEqual(target.tags, ['idor']);
    assert.equal(target.inProgress, true);
  });

  it('dùng gợi ý next hoặc nextLab từ /api/home khi người học chưa giải bài nào', () => {
    const fromNext = resolveFirstLabTarget(undefined, {
      stats: { solved: 0 },
      next: {
        id: 'ch01-cart-idor',
        title: 'Giỏ hàng không kiểm quyền',
        chapter: 1,
        tags: ['idor'],
        inProgress: false,
      },
    });

    assert.equal(fromNext.id, 'ch01-cart-idor');
    assert.equal(fromNext.title, 'Giỏ hàng không kiểm quyền');
    assert.equal(fromNext.href, '/labs/ch01-cart-idor');
    assert.equal(fromNext.ctaLabel, 'Bắt đầu lab đầu tiên');

    const fromNextLab = resolveFirstLabTarget([], {
      stats: { solved: 0 },
      nextLab: {
        id: ' ch01-profile-idor ',
        title: ' Hồ sơ người dùng khác ',
      },
    });

    assert.equal(fromNextLab.id, 'ch01-profile-idor');
    assert.equal(fromNextLab.title, 'Hồ sơ người dùng khác');
    assert.equal(fromNextLab.href, '/labs/ch01-profile-idor');
    assert.equal(fromNextLab.ctaLabel, 'Bắt đầu lab đầu tiên');
  });

  it('không lấy gợi ý next của người đã giải lab làm lab đầu tiên', () => {
    const target = resolveFirstLabTarget(undefined, {
      stats: { solved: 2 },
      next: {
        id: 'ch02-session-fixation',
        title: 'Cố định phiên đăng nhập',
        chapter: 2,
        tags: ['session'],
        inProgress: false,
      },
    });

    assert.equal(target.id, FIRST_LAB_ID);
    assert.equal(target.href, '/labs/ch01-orders-idor');
    assert.equal(target.ctaLabel, 'Bắt đầu lab đầu tiên');
  });

  it('tự chọn lab sẵn sàng sớm nhất ưu tiên chương nhỏ hơn và chế độ guided khi không có ch01-orders-idor', () => {
    const labs: LabSummary[] = [
      createLab({ id: 'ch02-auth-bypass', chapter: 2, title: 'Vượt đăng nhập', mode: 'guided' }),
      createLab({ id: 'ch01-capstone', chapter: 1, title: 'Bài thi chương 1', mode: 'capstone' }),
      createLab({
        id: 'ch01-mass-assign',
        chapter: 1,
        title: 'Gán thuộc tính hàng loạt',
        mode: 'guided',
      }),
    ];

    const target = resolveFirstLabTarget(labs);

    assert.equal(target.id, 'ch01-mass-assign');
    assert.equal(target.title, 'Gán thuộc tính hàng loạt');
    assert.equal(target.href, '/labs/ch01-mass-assign');
    assert.equal(target.ctaLabel, 'Bắt đầu lab đầu tiên');
  });

  it('bỏ qua mã lab rỗng và mã hoá đường dẫn an toàn', () => {
    assert.equal(deriveFirstLabHref(), `/labs/${FIRST_LAB_ID}`);
    assert.equal(deriveFirstLabHref(null), `/labs/${FIRST_LAB_ID}`);
    assert.equal(deriveFirstLabHref('   '), `/labs/${FIRST_LAB_ID}`);
    assert.equal(deriveFirstLabHref(' ch01-orders-idor '), '/labs/ch01-orders-idor');
    assert.equal(deriveFirstLabHref('ch01/weird id'), '/labs/ch01%2Fweird%20id');

    const target = resolveFirstLabTarget([], {
      stats: { solved: 0 },
      nextLab: { id: '   ', title: '' },
      next: null,
    });
    assert.equal(target.id, FIRST_LAB_ID);
    assert.equal(target.href, '/labs/ch01-orders-idor');
  });

  it('xác định chính xác trạng thái người học mới qua isNewLearner', () => {
    assert.equal(isNewLearner(), true);
    assert.equal(isNewLearner({ stats: { solved: 0 } }), true);
    assert.equal(isNewLearner({ stats: { solved: 1 } }), false);
    assert.equal(isNewLearner(null, [createLab({ solved: false })]), true);
    assert.equal(isNewLearner(null, [createLab({ solved: true })]), false);
  });
});
