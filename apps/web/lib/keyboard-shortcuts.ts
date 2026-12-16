export type ShortcutGroup = 'chung' | 'dieu-huong' | 'thao-tac';

export type ShortcutPrefix = 'g';

export type ShortcutRoute = '/home' | '/labs' | '/profile';

export interface KeyboardShortcutItem {
  id: string;
  keys: readonly string[];
  description: string;
  group: ShortcutGroup;
}

export const SHORTCUT_SEQUENCE_TIMEOUT_MS = 1000;

export const KEYBOARD_SHORTCUTS: readonly KeyboardShortcutItem[] = [
  {
    id: 'toggle-help',
    keys: ['?'],
    description: 'Mở hoặc đóng bảng tra lối tắt bàn phím',
    group: 'chung',
  },
  {
    id: 'close-dialog',
    keys: ['Esc'],
    description: 'Đóng hộp thoại đang mở',
    group: 'chung',
  },
  {
    id: 'go-home',
    keys: ['g', 'h'],
    description: 'Về trang chủ',
    group: 'dieu-huong',
  },
  {
    id: 'go-labs',
    keys: ['g', 'l'],
    description: 'Mở danh sách lab',
    group: 'dieu-huong',
  },
  {
    id: 'go-profile',
    keys: ['g', 'p'],
    description: 'Mở hồ sơ',
    group: 'dieu-huong',
  },
  {
    id: 'focus-input',
    keys: ['/'],
    description: 'Đưa con trỏ vào ô tìm kiếm hoặc ô nhập flag trên trang hiện tại',
    group: 'thao-tac',
  },
];

export type ShortcutAction =
  | { type: 'toggle-help' }
  | { type: 'close-dialog' }
  | { type: 'navigate'; href: ShortcutRoute }
  | { type: 'focus-input' }
  | { type: 'pending'; prefix: ShortcutPrefix }
  | { type: 'none' };

export interface EditableTargetLike {
  tagName?: string | null;
  isContentEditable?: boolean | null;
  getAttribute?: (name: string) => string | null;
}

export type ShortcutEventTarget = EventTarget | EditableTargetLike | null | undefined;

export interface ShortcutKeyEvent {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  target?: ShortcutEventTarget;
}

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/**
 * Kiểm tra phần tử nhận sự kiện bàn phím có phải ô nhập liệu hay không
 * (`input`, `textarea`, `select`, hoặc `contentEditable`).
 */
export function isEditableTarget(target: ShortcutEventTarget): boolean {
  if (!target || typeof target !== 'object') {
    return false;
  }

  if ('isContentEditable' in target && target.isContentEditable === true) {
    return true;
  }

  if ('getAttribute' in target && typeof target.getAttribute === 'function') {
    const attr = target.getAttribute('contenteditable');
    if (attr !== null) {
      const normalized = attr.toLowerCase();
      if (normalized === '' || normalized === 'true' || normalized === 'plaintext-only') {
        return true;
      }
    }
  }

  if ('tagName' in target && typeof target.tagName === 'string') {
    return EDITABLE_TAGS.has(target.tagName.toUpperCase());
  }

  return false;
}

/**
 * Ánh xạ sự kiện bàn phím (kèm tiền tố đang chờ nếu có) sang hành động tương ứng.
 * Tự động bỏ qua khi đang gõ trong ô nhập liệu (chỉ giữ phím `Esc`).
 */
export function matchShortcutAction(
  event: ShortcutKeyEvent,
  pendingPrefix: ShortcutPrefix | null = null,
): ShortcutAction {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return { type: 'none' };
  }

  if (event.key === 'Escape') {
    return { type: 'close-dialog' };
  }

  if (isEditableTarget(event.target)) {
    return { type: 'none' };
  }

  if (pendingPrefix === 'g') {
    if (event.shiftKey) {
      return { type: 'none' };
    }
    const lower = event.key.toLowerCase();
    if (lower === 'h') return { type: 'navigate', href: '/home' };
    if (lower === 'l') return { type: 'navigate', href: '/labs' };
    if (lower === 'p') return { type: 'navigate', href: '/profile' };
    return { type: 'none' };
  }

  if (event.key === '?') {
    return { type: 'toggle-help' };
  }

  if (event.key === '/' && !event.shiftKey) {
    return { type: 'focus-input' };
  }

  if (event.key.toLowerCase() === 'g' && !event.shiftKey) {
    return { type: 'pending', prefix: 'g' };
  }

  return { type: 'none' };
}
