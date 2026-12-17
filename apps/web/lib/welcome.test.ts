import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_FIRST_LAB_HREF,
  WELCOME_DISMISSED_VALUE,
  WELCOME_STORAGE_KEY,
  deriveFirstLabHref,
  isWelcomeBannerVisible,
  isWelcomeDismissed,
  markWelcomeDismissed,
  resetWelcomeDismissed,
  type StorageLike,
} from './welcome';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const data = new Map<string, string>(Object.entries(initial));
  return {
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

function createThrowingStorage(): StorageLike {
  return {
    getItem(): string | null {
      throw new Error('storage read blocked');
    },
    setItem(): void {
      throw new Error('storage write blocked');
    },
    removeItem(): void {
      throw new Error('storage remove blocked');
    },
  };
}

describe('welcome storage helpers', () => {
  it('xử lý an toàn trong môi trường SSR khi không có window hay storage', () => {
    assert.equal(isWelcomeDismissed(), false);
    assert.equal(isWelcomeBannerVisible(), true);
    assert.equal(markWelcomeDismissed(), false);
    assert.equal(resetWelcomeDismissed(), false);

    assert.equal(isWelcomeDismissed(null), false);
    assert.equal(isWelcomeBannerVisible(null), true);
    assert.equal(markWelcomeDismissed(null), false);
    assert.equal(resetWelcomeDismissed(null), false);
  });

  it('lưu, đọc và đặt lại trạng thái đã bỏ qua đúng cách', () => {
    const storage = createMemoryStorage();

    assert.equal(isWelcomeDismissed(storage), false);
    assert.equal(isWelcomeBannerVisible(storage), true);

    assert.equal(markWelcomeDismissed(storage), true);
    assert.equal(storage.getItem(WELCOME_STORAGE_KEY), WELCOME_DISMISSED_VALUE);
    assert.equal(isWelcomeDismissed(storage), true);
    assert.equal(isWelcomeBannerVisible(storage), false);

    assert.equal(resetWelcomeDismissed(storage), true);
    assert.equal(storage.getItem(WELCOME_STORAGE_KEY), null);
    assert.equal(isWelcomeDismissed(storage), false);
    assert.equal(isWelcomeBannerVisible(storage), true);
  });

  it('chỉ xem giá trị hợp lệ là đã bỏ qua', () => {
    const emptyVal = createMemoryStorage({ [WELCOME_STORAGE_KEY]: '' });
    const zeroVal = createMemoryStorage({ [WELCOME_STORAGE_KEY]: '0' });
    const validVal = createMemoryStorage({ [WELCOME_STORAGE_KEY]: WELCOME_DISMISSED_VALUE });

    assert.equal(isWelcomeDismissed(emptyVal), false);
    assert.equal(isWelcomeDismissed(zeroVal), false);
    assert.equal(isWelcomeDismissed(validVal), true);
  });

  it('không ném lỗi khi storage chặn đọc, ghi hoặc xoá', () => {
    const broken = createThrowingStorage();

    assert.equal(isWelcomeDismissed(broken), false);
    assert.equal(isWelcomeBannerVisible(broken), true);
    assert.equal(markWelcomeDismissed(broken), false);
    assert.equal(resetWelcomeDismissed(broken), false);
  });

  it('tạo đường dẫn lab đầu tiên an toàn với giá trị hợp lệ hoặc rỗng', () => {
    assert.equal(deriveFirstLabHref(), DEFAULT_FIRST_LAB_HREF);
    assert.equal(deriveFirstLabHref(null), DEFAULT_FIRST_LAB_HREF);
    assert.equal(deriveFirstLabHref('   '), DEFAULT_FIRST_LAB_HREF);
    assert.equal(deriveFirstLabHref('   ', '/labs'), '/labs');
    assert.equal(deriveFirstLabHref('ch01-orders-idor'), '/labs/ch01-orders-idor');
    assert.equal(deriveFirstLabHref(' ch02-auth-bypass '), '/labs/ch02-auth-bypass');
  });
});
