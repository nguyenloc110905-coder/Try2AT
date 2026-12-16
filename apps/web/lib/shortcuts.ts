export interface ShortcutItem {
  keys: readonly string[];
  description: string;
  scope: 'global' | 'lab';
}

export const SHORTCUTS: readonly ShortcutItem[] = [
  { keys: ['?'], description: 'Mở hoặc đóng bảng tra lối tắt bàn phím', scope: 'global' },
  { keys: ['g', 'h'], description: 'Đi tới Trang chủ', scope: 'global' },
  { keys: ['g', 'l'], description: 'Đi tới danh sách Bài thực hành', scope: 'global' },
  { keys: ['g', 'p'], description: 'Đi tới Hồ sơ cá nhân', scope: 'global' },
  { keys: ['g', 'r'], description: 'Đi tới Nội quy thực hành', scope: 'global' },
  { keys: ['f'], description: 'Chuyển con trỏ vào ô nhập flag (trong bài lab)', scope: 'lab' },
  { keys: ['Esc'], description: 'Đóng hộp thoại đang mở', scope: 'global' },
];

export type ShortcutAction =
  | { type: 'toggle-help' }
  | { type: 'navigate'; href: string }
  | { type: 'focus-flag' }
  | { type: 'pending'; prefix: 'g' }
  | { type: 'none' };

/** Kiểm tra sự kiện bàn phím có đang xảy ra trong ô nhập liệu hay không. */
export function isEditableElement(
  el: { tagName?: string; isContentEditable?: boolean } | null | undefined,
): boolean {
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = (el.tagName ?? '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/** Giải mã phím vừa bấm (kèm tiền tố `g` nếu đang chờ phím thứ hai). */
export function resolveShortcut(key: string, pendingPrefix: string | null): ShortcutAction {
  if (pendingPrefix === 'g') {
    const k = key.toLowerCase();
    if (k === 'h') return { type: 'navigate', href: '/home' };
    if (k === 'l') return { type: 'navigate', href: '/labs' };
    if (k === 'p') return { type: 'navigate', href: '/profile' };
    if (k === 'r') return { type: 'navigate', href: '/rules' };
    return { type: 'none' };
  }

  if (key === '?') return { type: 'toggle-help' };
  const lower = key.toLowerCase();
  if (lower === 'g') return { type: 'pending', prefix: 'g' };
  if (lower === 'f') return { type: 'focus-flag' };
  return { type: 'none' };
}
