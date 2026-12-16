/** Phiên bản nội quy hiện hành — khớp với ngày cập nhật trên trang `/rules`. */
export const RULES_VERSION = '2026-12-16';

const KEY_PREFIX = 'try2at:rules-accepted';

export interface SimpleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function consentStorageKey(userId: string, version: string = RULES_VERSION): string {
  return `${KEY_PREFIX}:${version}:${userId}`;
}

function getDefaultStorage(): SimpleStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Kiểm tra người dùng đã đồng ý nội quy phiên bản hiện hành chưa.
 * Ưu tiên dấu vết từ máy chủ (`serverAcceptedAt`, khi BE PAG-065 hoàn tất),
 * fallback sang trạng thái đã lưu phía trình duyệt theo đúng `userId` + `RULES_VERSION`.
 */
export function hasAcceptedRules(
  userId: string | null | undefined,
  serverAcceptedAt?: string | null,
  storage: SimpleStorage | null = getDefaultStorage(),
  version: string = RULES_VERSION,
): boolean {
  if (serverAcceptedAt && serverAcceptedAt.trim().length > 0) return true;
  if (!userId || !storage) return false;
  try {
    const raw = storage.getItem(consentStorageKey(userId, version));
    return Boolean(raw && raw.trim().length > 0);
  } catch {
    return false;
  }
}

/** Ghi nhận thời điểm đồng ý nội quy phía trình duyệt cho người dùng hiện tại. */
export function recordRulesAcceptance(
  userId: string,
  storage: SimpleStorage | null = getDefaultStorage(),
  version: string = RULES_VERSION,
  now: Date = new Date(),
): string {
  const iso = now.toISOString();
  if (storage && userId) {
    try {
      storage.setItem(consentStorageKey(userId, version), iso);
    } catch {
      // Bỏ qua khi trình duyệt chặn lưu trữ cục bộ; trạng thái trong bộ nhớ vẫn cho phép mở lab.
    }
  }
  return iso;
}
