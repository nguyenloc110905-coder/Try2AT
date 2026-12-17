export const WELCOME_STORAGE_KEY = 'try2at:welcome-dismissed';
export const WELCOME_DISMISSED_VALUE = '1';
export const DEFAULT_FIRST_LAB_HREF = '/labs/ch01-orders-idor';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    // Một số trình duyệt chặn truy cập localStorage khi dùng chế độ riêng tư hoặc iframe bị cô lập.
    return null;
  }
}

/** Kiểm tra người học đã bỏ qua hoặc xem qua màn hình chào hay chưa. */
export function isWelcomeDismissed(storage?: StorageLike | null): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    return target.getItem(WELCOME_STORAGE_KEY) === WELCOME_DISMISSED_VALUE;
  } catch {
    // Không đọc được localStorage; trả về false để không làm gián đoạn giao diện.
    return false;
  }
}

/** Lưu trạng thái đã bỏ qua màn hình chào vào bộ nhớ trình duyệt. */
export function markWelcomeDismissed(storage?: StorageLike | null): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    target.setItem(WELCOME_STORAGE_KEY, WELCOME_DISMISSED_VALUE);
    return true;
  } catch {
    // Bỏ qua lỗi ghi (hết dung lượng hoặc bị chặn) để người học vẫn điều hướng bình thường.
    return false;
  }
}

/** Xoá trạng thái đã bỏ qua để hiển thị lại gợi ý màn hình chào trên trang chủ. */
export function resetWelcomeDismissed(storage?: StorageLike | null): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    target.removeItem(WELCOME_STORAGE_KEY);
    return true;
  } catch {
    // Bỏ qua lỗi xoá khi bộ nhớ trình duyệt không khả dụng.
    return false;
  }
}

/** Kiểm tra có nên hiển thị banner gợi ý mở màn hình chào trên trang chủ hay không. */
export function isWelcomeBannerVisible(storage?: StorageLike | null): boolean {
  return !isWelcomeDismissed(storage);
}

/** Tạo đường dẫn tới lab đầu tiên từ mã lab hoặc dùng đường dẫn mặc định. */
export function deriveFirstLabHref(
  nextLabId?: string | null,
  fallbackHref: string = DEFAULT_FIRST_LAB_HREF,
): string {
  const trimmed = nextLabId?.trim();
  if (!trimmed) return fallbackHref;
  return `/labs/${encodeURIComponent(trimmed)}`;
}
