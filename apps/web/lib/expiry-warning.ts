/** Ngưỡng cảnh báo trước khi hết hạn phiên lab: 5 phút (300 giây). */
export const EXPIRY_WARNING_THRESHOLD_SEC = 5 * 60;

/** Thời lượng mặc định của phiên lab khi API không trả về mốc expiresAt (45 phút). */
export const DEFAULT_LAB_SESSION_MS = 45 * 60_000;

/** Nội dung thông báo nhẹ nhàng khi phiên lab còn dưới năm phút (giọng bình tĩnh, không dấu chấm than). */
export const EXPIRY_WARNING_MESSAGE =
  'Phiên lab còn dưới năm phút. Bạn có thể gia hạn hoặc lưu lại ghi chú đang làm.';

/** Nội dung thông báo khi phiên lab đã hết hạn (giọng bình tĩnh, không dấu chấm than). */
export const EXPIRY_EXPIRED_MESSAGE =
  'Phiên lab đã hết hạn. Tiến độ của bạn trên portal vẫn được giữ nguyên, bạn có thể mở lại lab để tiếp tục.';

export type ExpiryWarningPhase = 'ok' | 'warning' | 'expired';

export interface ExpiryWarningState {
  shouldWarn: boolean;
  phase: ExpiryWarningPhase;
  message: string | null;
}

/**
 * UXP-014: Đánh giá trạng thái cảnh báo hết hạn phiên lab.
 * Chỉ kích hoạt `shouldWarn: true` đúng một lần khi thời gian còn lại giảm xuống `<= 300` giây.
 */
export function evaluateExpiryWarning(
  remainingSec: number,
  alreadyWarned: boolean,
): ExpiryWarningState {
  if (!Number.isFinite(remainingSec)) {
    return {
      shouldWarn: false,
      phase: 'ok',
      message: null,
    };
  }

  if (remainingSec <= 0) {
    return {
      shouldWarn: false,
      phase: 'expired',
      message: EXPIRY_EXPIRED_MESSAGE,
    };
  }

  if (remainingSec <= EXPIRY_WARNING_THRESHOLD_SEC) {
    return {
      shouldWarn: !alreadyWarned,
      phase: 'warning',
      message: EXPIRY_WARNING_MESSAGE,
    };
  }

  return {
    shouldWarn: false,
    phase: 'ok',
    message: null,
  };
}

/** Tính số giây còn lại đến mốc `expiresAtMs` (không âm). */
export function getRemainingSeconds(expiresAtMs: number, nowMs = Date.now()): number {
  if (!Number.isFinite(expiresAtMs) || !Number.isFinite(nowMs)) {
    return 0;
  }
  return Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000));
}

/** Định dạng số giây còn lại thành chuỗi `MM:SS`. */
export function formatRemainingTime(remainingSec: number): string {
  const safeSec = Number.isFinite(remainingSec) ? Math.max(0, Math.floor(remainingSec)) : 0;
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** Chuẩn hoá mốc hết hạn trả về từ API mở lab thành timestamp ms. */
export function resolveSessionExpiryMs(
  expiresAt: string | number | null | undefined,
  nowMs = Date.now(),
): number {
  if (typeof expiresAt === 'number' && Number.isFinite(expiresAt)) {
    return expiresAt;
  }
  if (typeof expiresAt === 'string' && expiresAt.trim().length > 0) {
    const parsed = Date.parse(expiresAt);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return nowMs + DEFAULT_LAB_SESSION_MS;
}
