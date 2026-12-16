import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  LAB_DRAFT_PREFIX,
  clearLabFlagDraft,
  clearLabNoteDraft,
  labDraftKey,
  loadLabDraft,
  saveLabDraft,
  type DraftStorage,
} from './lab-drafts.ts';

function createMemoryStorage(): DraftStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem(key: string): string | null {
      return data.has(key) ? (data.get(key) ?? null) : null;
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
    removeItem(key: string): void {
      data.delete(key);
    },
  };
}

describe('lab-drafts', () => {
  it('tách riêng khóa flag và note với prefix try2at:draft:v1:', () => {
    const store = createMemoryStorage();
    assert.equal(LAB_DRAFT_PREFIX, 'try2at:draft:v1:');
    assert.equal(labDraftKey('sqli-01', 'flag'), 'try2at:draft:v1:sqli-01:flag');
    assert.equal(labDraftKey('sqli-01', 'note'), 'try2at:draft:v1:sqli-01:note');

    assert.equal(saveLabDraft('sqli-01', { flag: 'FLAG{demo-1}' }, store), true);
    assert.equal(
      saveLabDraft('sqli-01', { note: 'Đã thử union select\nKết quả 500\nKiểm tra cột' }, store),
      true,
    );

    assert.equal(store.data.get('try2at:draft:v1:sqli-01:flag'), 'FLAG{demo-1}');
    assert.equal(
      store.data.get('try2at:draft:v1:sqli-01:note'),
      'Đã thử union select\nKết quả 500\nKiểm tra cột',
    );
  });

  it('lưu và khôi phục độc lập theo từng labId, giữ nguyên trường không sửa', () => {
    const store = createMemoryStorage();

    saveLabDraft('lab-a', { flag: 'FLAG{a}', note: 'Ghi chú A\nDòng 2\nDòng 3' }, store);
    saveLabDraft('lab-b', { flag: 'FLAG{b}', note: 'Ghi chú B' }, store);

    // Cập nhật riêng flag của lab-a không làm mất note của lab-a hay dữ liệu lab-b.
    saveLabDraft('lab-a', { flag: 'FLAG{a-moi}' }, store);

    assert.deepEqual(loadLabDraft('lab-a', store), {
      flag: 'FLAG{a-moi}',
      note: 'Ghi chú A\nDòng 2\nDòng 3',
    });
    assert.deepEqual(loadLabDraft('lab-b', store), {
      flag: 'FLAG{b}',
      note: 'Ghi chú B',
    });
    assert.deepEqual(loadLabDraft('lab-chua-co', store), { flag: '', note: '' });
  });

  it('giữ nguyên khoảng trắng đang gõ và chỉ xoá khóa khi chuỗi rỗng hoàn toàn', () => {
    const store = createMemoryStorage();

    saveLabDraft('lab-ws', { note: '  dòng 1 \n\n  dòng 2  ' }, store);
    assert.equal(loadLabDraft('lab-ws', store).note, '  dòng 1 \n\n  dòng 2  ');

    saveLabDraft('lab-ws', { flag: 'FLAG{keep}', note: '' }, store);
    assert.equal(store.data.has(labDraftKey('lab-ws', 'note')), false);
    assert.deepEqual(loadLabDraft('lab-ws', store), { flag: 'FLAG{keep}', note: '' });
  });

  it('chỉ xoá riêng từng trường sau khi nộp flag hoặc lưu ghi chú thành công', () => {
    const store = createMemoryStorage();
    saveLabDraft('lab-1', { flag: 'FLAG{1}', note: 'Ghi chú 1' }, store);
    saveLabDraft('lab-2', { flag: 'FLAG{2}', note: 'Ghi chú 2' }, store);

    // Sau khi nộp flag lab-1 thành công: chỉ mất flag lab-1, ghi chú lab-1 và lab-2 vẫn còn.
    assert.equal(clearLabFlagDraft('lab-1', store), true);
    assert.deepEqual(loadLabDraft('lab-1', store), { flag: '', note: 'Ghi chú 1' });
    assert.deepEqual(loadLabDraft('lab-2', store), { flag: 'FLAG{2}', note: 'Ghi chú 2' });

    // Lưu lại flag rồi giả lập lưu ghi chú lab-1 thành công: chỉ mất note lab-1.
    saveLabDraft('lab-1', { flag: 'FLAG{1b}' }, store);
    assert.equal(clearLabNoteDraft('lab-1', store), true);
    assert.deepEqual(loadLabDraft('lab-1', store), { flag: 'FLAG{1b}', note: '' });
    assert.deepEqual(loadLabDraft('lab-2', store), { flag: 'FLAG{2}', note: 'Ghi chú 2' });
  });

  it('an toàn khi SSR (không có window) hoặc storage là null', () => {
    // Trong môi trường Node SSR không có window.
    assert.equal(typeof window, 'undefined');
    assert.deepEqual(loadLabDraft('lab-ssr'), { flag: '', note: '' });
    assert.equal(saveLabDraft('lab-ssr', { flag: 'FLAG{x}', note: 'abc' }), false);
    assert.equal(clearLabFlagDraft('lab-ssr'), false);
    assert.equal(clearLabNoteDraft('lab-ssr'), false);

    assert.deepEqual(loadLabDraft('lab-ssr', null), { flag: '', note: '' });
    assert.equal(saveLabDraft('lab-ssr', { flag: 'FLAG{x}' }, null), false);
    assert.equal(clearLabFlagDraft('lab-ssr', null), false);
    assert.equal(clearLabNoteDraft('lab-ssr', null), false);
  });

  it('không ném lỗi và không làm hỏng dữ liệu cũ khi localStorage bị khoá hoặc đầy quota', () => {
    const base = createMemoryStorage();
    saveLabDraft('lab-err', { flag: 'FLAG{cu}', note: 'Ghi chú cũ' }, base);

    const quotaStorage: DraftStorage = {
      getItem: (key) => base.getItem(key),
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };

    assert.equal(
      saveLabDraft('lab-err', { flag: 'FLAG{moi}', note: 'Ghi chú mới' }, quotaStorage),
      false,
    );
    // Dữ liệu cũ vẫn nguyên vẹn trong storage khi ghi mới thất bại.
    assert.deepEqual(loadLabDraft('lab-err', quotaStorage), {
      flag: 'FLAG{cu}',
      note: 'Ghi chú cũ',
    });
    assert.equal(clearLabFlagDraft('lab-err', quotaStorage), false);
    assert.equal(clearLabNoteDraft('lab-err', quotaStorage), false);

    const blockedReadStorage: DraftStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    assert.deepEqual(loadLabDraft('lab-err', blockedReadStorage), { flag: '', note: '' });
  });

  it('an toàn khi truy cập window.localStorage bị trình duyệt chặn', () => {
    const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const restrictedWindow = Object.defineProperty({}, 'localStorage', {
      get() {
        throw new Error('SecurityError: Storage disabled');
      },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: restrictedWindow,
      configurable: true,
    });

    try {
      assert.deepEqual(loadLabDraft('lab-blocked'), { flag: '', note: '' });
      assert.equal(saveLabDraft('lab-blocked', { flag: 'FLAG{1}' }), false);
      assert.equal(clearLabFlagDraft('lab-blocked'), false);
      assert.equal(clearLabNoteDraft('lab-blocked'), false);
    } finally {
      if (prevDescriptor) {
        Object.defineProperty(globalThis, 'window', prevDescriptor);
      } else {
        Reflect.deleteProperty(globalThis, 'window');
      }
    }
  });

  it('bỏ qua labId rỗng mà không ghi khóa rác', () => {
    const store = createMemoryStorage();
    assert.equal(saveLabDraft('   ', { flag: 'FLAG{x}', note: 'abc' }, store), false);
    assert.deepEqual(loadLabDraft('', store), { flag: '', note: '' });
    assert.equal(clearLabFlagDraft('', store), false);
    assert.equal(clearLabNoteDraft('  ', store), false);
    assert.equal(store.data.size, 0);
  });
});
