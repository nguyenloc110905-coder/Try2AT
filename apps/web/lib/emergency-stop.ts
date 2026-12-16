import { ApiError } from './api';

/** Cụm từ xác nhận bắt buộc ở bước hai khi dừng khẩn cấp toàn bộ lab. */
export const EMERGENCY_STOP_CONFIRM_PHRASE = 'TAT TOAN BO LAB' as const;

/** Giới hạn độ dài cho lý do vận hành gửi kèm lệnh dừng khẩn cấp. */
export const EMERGENCY_STOP_REASON_MAX_LENGTH = 240;

/** Danh sách hệ quả cần hiển thị đầy đủ ở bước xác nhận đầu tiên. */
export const EMERGENCY_STOP_CONSEQUENCES: readonly string[] = [
  'Ngắt ngay toàn bộ instance lab đang chạy của tất cả người học.',
  'Dữ liệu chưa lưu trong phiên lab đang mở sẽ mất và không thể khôi phục.',
  'Người học không thể mở lab mới cho đến khi hệ thống lab được bật lại.',
  'Tiến độ, lịch sử nộp flag và điểm đã giải trên portal được giữ nguyên.',
];

export type EmergencyStopStep = 1 | 2;

export interface EmergencyStopRequest {
  confirmation: typeof EMERGENCY_STOP_CONFIRM_PHRASE;
  reason?: string;
}

export interface EmergencyStopResponse {
  ok: boolean;
  stoppedCount?: number;
  stoppedAt?: number;
  message?: string;
}

export interface EmergencyStopDialogState {
  open: boolean;
  step: EmergencyStopStep;
  acknowledged: boolean;
  phrase: string;
  reason: string;
}

/** Khởi tạo trạng thái mặc định cho hộp thoại xác nhận hai bước. */
export function createInitialEmergencyStopState(): EmergencyStopDialogState {
  return {
    open: false,
    step: 1,
    acknowledged: false,
    phrase: '',
    reason: '',
  };
}

/** Kiểm tra chuỗi giảng viên nhập có khớp chính xác cụm từ xác nhận hay không. */
export function isConfirmationPhraseMatch(phrase: string): boolean {
  return phrase.trim() === EMERGENCY_STOP_CONFIRM_PHRASE;
}

/** Chỉ cho phép chuyển sang bước hai khi giảng viên đã tích xác nhận hiểu rõ hệ quả. */
export function canProceedToStepTwo(acknowledged: boolean): boolean {
  return acknowledged === true;
}

/** Chỉ mở khoá hành động dừng khẩn cấp khi đang ở bước hai, đã xác nhận hệ quả và gõ đúng cụm từ. */
export function canConfirmEmergencyStop(
  step: EmergencyStopStep,
  phrase: string,
  acknowledged: boolean,
): boolean {
  return step === 2 && acknowledged === true && isConfirmationPhraseMatch(phrase);
}

/** Chuẩn hoá dữ liệu gửi lên endpoint dừng toàn bộ lab, bỏ qua lý do nếu để trống. */
export function buildEmergencyStopPayload(reason: string): EmergencyStopRequest {
  const trimmed = reason.trim().slice(0, EMERGENCY_STOP_REASON_MAX_LENGTH);
  if (!trimmed) {
    return { confirmation: EMERGENCY_STOP_CONFIRM_PHRASE };
  }
  return {
    confirmation: EMERGENCY_STOP_CONFIRM_PHRASE,
    reason: trimmed,
  };
}

/** Tạo thông báo kết quả trung tính sau khi lệnh tắt toàn bộ lab thành công. */
export function formatEmergencyStopSuccess(response: EmergencyStopResponse): string {
  const base =
    typeof response.stoppedCount === 'number'
      ? response.stoppedCount === 0
        ? 'Đã hoàn tất lệnh tắt toàn bộ lab. Hiện không có instance lab nào đang chạy.'
        : `Đã tắt toàn bộ lab. Hệ thống đã dừng ${response.stoppedCount} instance lab đang chạy.`
      : 'Đã gửi lệnh tắt toàn bộ lab. Toàn bộ phiên lab đang chạy đã được yêu cầu dừng và việc mở lab mới đang tạm khoá.';

  if (typeof response.stoppedAt === 'number' && Number.isFinite(response.stoppedAt)) {
    const formattedTime = new Date(response.stoppedAt).toLocaleString('vi-VN');
    return `${base} Thời điểm ghi nhận: ${formattedTime}.`;
  }
  return base;
}

function sanitizeSentence(text: string): string {
  const cleaned = text.replace(/!+/g, '.').trim();
  if (!cleaned) return '';
  return cleaned.endsWith('.') ? cleaned : `${cleaned}.`;
}

/**
 * Chuẩn hoá thông báo lỗi theo cấu trúc ba phần (CONVENTIONS.md §7.3):
 * chuyện gì xảy ra · vì sao (nếu cần biết) · làm gì tiếp; giọng trung tính, không dấu chấm than.
 */
export function formatEmergencyStopError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return 'Không thể tắt toàn bộ lab. Không kết nối được tới máy chủ portal. Kiểm tra đường truyền mạng rồi thử lại.';
    }
    if (error.status === 401) {
      return 'Không thể tắt toàn bộ lab. Phiên đăng nhập giảng viên đã hết hạn. Đăng nhập lại rồi thực hiện lại thao tác.';
    }
    if (error.status === 403) {
      return 'Không thể tắt toàn bộ lab. Tài khoản hiện tại không có quyền thực hiện thao tác vận hành này. Kiểm tra lại quyền giảng viên hoặc liên hệ người phụ trách hạ tầng.';
    }
    if (error.status === 404 || error.status === 501) {
      return 'Không thể tắt toàn bộ lab. Dịch vụ portal chưa kích hoạt điểm cuối dừng khẩn cấp. Kiểm tra trạng thái dịch vụ hoặc dùng quy trình vận hành trực tiếp trên máy chủ.';
    }
    if (error.status === 429) {
      return 'Không thể tắt toàn bộ lab lúc này. Hệ thống vừa nhận quá nhiều yêu cầu trong thời gian ngắn. Chờ ít phút rồi thử lại.';
    }
    if (error.status >= 500) {
      return 'Không thể tắt toàn bộ lab. Máy chủ gặp sự cố khi xử lý lệnh dừng khẩn cấp. Thử lại sau ít phút hoặc kiểm tra nhật ký vận hành.';
    }

    const detail = sanitizeSentence(error.message);
    if (detail) {
      return `Không thể tắt toàn bộ lab. ${detail} Kiểm tra lại thông tin xác nhận rồi thử lại.`;
    }
  }

  return 'Không thể tắt toàn bộ lab. Yêu cầu gặp lỗi không xác định trong quá trình thực thi. Thử lại sau ít phút hoặc kiểm tra nhật ký hệ thống.';
}
