/** UXP-013: Chuẩn hoá và định dạng thời gian còn lại của phiên lab theo CONVENTIONS.md §7.6. */

export type SessionTimerLevel = 'normal' | 'warning' | 'expired';

export type SessionTimerAriaLive = 'off' | 'polite';

export type SessionTimerSnapshot = {
  remainingSeconds: number;
  level: SessionTimerLevel;
  text: string;
  statusLabel: string;
  ariaLive: SessionTimerAriaLive;
};

/** Ngưỡng cảnh báo: còn từ 5 phút trở xuống chuyển sang mức warning. */
export const SESSION_WARNING_THRESHOLD_SECONDS = 5 * 60;

/** Thời lượng mặc định cho một phiên lab khi API chưa trả về expiresAt tường minh. */
export const DEFAULT_LAB_SESSION_TTL_MS = 45 * 60_000;

/** Đọc mốc hết hạn dạng epoch ms hoặc chuỗi thời gian ISO; trả về null nếu không hợp lệ. */
export function parseExpiresAt(value: string | number | null | undefined): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      const parsedNumber = Number(trimmed);
      return Number.isFinite(parsedNumber) && parsedNumber > 0 ? parsedNumber : null;
    }
    const parsedDate = Date.parse(trimmed);
    return Number.isFinite(parsedDate) && parsedDate > 0 ? parsedDate : null;
  }
  return null;
}

/** Suy ra mốc hết hạn cuối cùng từ API hoặc fallback theo TTL mặc định. */
export function resolveSessionExpiresAt(
  expiresAt: string | number | null | undefined,
  nowMs: number = Date.now(),
  fallbackTtlMs: number = DEFAULT_LAB_SESSION_TTL_MS,
): number {
  const parsed = parseExpiresAt(expiresAt);
  if (parsed !== null) return parsed;
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  const safeTtl = Number.isFinite(fallbackTtlMs) && fallbackTtlMs > 0 ? fallbackTtlMs : 0;
  return safeNow + safeTtl;
}

/** Tính số giây còn lại của phiên (làm tròn lên để không báo hết hạn sớm khi vẫn còn < 1 giây). */
export function computeRemainingSeconds(expiresAtMs: number, nowMs: number = Date.now()): number {
  if (!Number.isFinite(expiresAtMs) || !Number.isFinite(nowMs)) return 0;
  const diffMs = expiresAtMs - nowMs;
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / 1000);
}

/** Phân mức hiển thị: normal (> 5 phút), warning (≤ 5 phút), expired (= 0). */
export function computeTimerLevel(
  remainingSeconds: number,
  warningThresholdSeconds: number = SESSION_WARNING_THRESHOLD_SECONDS,
): SessionTimerLevel {
  if (!Number.isFinite(remainingSeconds) || remainingSeconds <= 0) return 'expired';
  const threshold = Number.isFinite(warningThresholdSeconds)
    ? Math.max(0, warningThresholdSeconds)
    : SESSION_WARNING_THRESHOLD_SECONDS;
  return remainingSeconds <= threshold ? 'warning' : 'normal';
}

/** Định dạng thời gian còn lại bằng tiếng Việt đầy đủ đơn vị (giờ, phút, giây), không viết tắt. */
export function formatRemainingTime(remainingSeconds: number): string {
  if (!Number.isFinite(remainingSeconds) || remainingSeconds <= 0) {
    return 'Phiên đã hết hạn';
  }
  const safeSeconds = Math.floor(remainingSeconds);
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} giờ`);
  if (minutes > 0) parts.push(`${minutes} phút`);
  if (seconds > 0) parts.push(`${seconds} giây`);

  if (parts.length === 0) return 'Phiên đã hết hạn';
  return `Còn ${parts.join(' ')}`;
}

/** Định dạng giờ hết hạn theo múi giờ địa phương của người xem (CONVENTIONS.md §7.6). */
export function formatLocalExpiryTime(expiresAtMs: number): string | null {
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= 0) return null;
  return new Date(expiresAtMs).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/** Tạo toàn bộ trạng thái hiển thị cho đồng hồ phiên lab tại thời điểm nowMs. */
export function computeSessionTimerSnapshot(
  expiresAtMs: number,
  nowMs: number = Date.now(),
  warningThresholdSeconds: number = SESSION_WARNING_THRESHOLD_SECONDS,
): SessionTimerSnapshot {
  const remainingSeconds = computeRemainingSeconds(expiresAtMs, nowMs);
  const level = computeTimerLevel(remainingSeconds, warningThresholdSeconds);
  const text = formatRemainingTime(remainingSeconds);

  const statusLabel =
    level === 'expired' ? 'Hết hạn' : level === 'warning' ? 'Sắp hết hạn' : 'Đang hoạt động';

  return {
    remainingSeconds,
    level,
    text,
    statusLabel,
    ariaLive: level === 'normal' ? 'off' : 'polite',
  };
}
