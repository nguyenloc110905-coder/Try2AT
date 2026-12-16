import { ApiError, api } from './api';

export type MaintenanceAction = 'load' | 'enable' | 'disable';
export type MaintenanceValidationField = 'message' | 'expectedReturnAt';

export interface MaintenanceState {
  enabled: boolean;
  message: string;
  expectedReturnAt: string | null;
  preserveRunningInstances: true;
  updatedAt: string | null;
}

export interface MaintenanceInput {
  enabled: boolean;
  message: string;
  expectedReturnAt?: string | null;
}

export interface MaintenancePayload {
  enabled: boolean;
  message: string;
  expectedReturnAt: string | null;
  preserveRunningInstances: true;
}

export type MaintenanceValidationResult =
  | { ok: true; payload: MaintenancePayload }
  | { ok: false; field: MaintenanceValidationField; error: string };

export type MaintenanceApiCaller = <T>(
  path: string,
  init?: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown },
) => Promise<T>;

export const MAINTENANCE_API_PATH = '/admin/maintenance';
export const MAX_MAINTENANCE_MESSAGE_LENGTH = 300;
export const DEFAULT_MAINTENANCE_MESSAGE =
  'Portal đang được nâng cấp định kỳ. Dữ liệu tiến độ và flag của bạn được giữ nguyên.';

export const DEFAULT_MAINTENANCE_STATE: MaintenanceState = {
  enabled: false,
  message: DEFAULT_MAINTENANCE_MESSAGE,
  expectedReturnAt: null,
  preserveRunningInstances: true,
  updatedAt: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeTimestamp(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const ms = Date.parse(trimmed);
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
  }
  return null;
}

/** Kiểm tra dữ liệu đầu vào và tạo payload gửi POST /api/admin/maintenance, luôn giữ preserveRunningInstances: true. */
export function validateMaintenanceInput(
  input: MaintenanceInput,
  nowMs: number = Date.now(),
): MaintenanceValidationResult {
  const trimmedMessage = input.message.trim();

  if (!input.enabled) {
    return {
      ok: true,
      payload: {
        enabled: false,
        message: trimmedMessage || DEFAULT_MAINTENANCE_MESSAGE,
        expectedReturnAt: null,
        preserveRunningInstances: true,
      },
    };
  }

  if (!trimmedMessage) {
    return {
      ok: false,
      field: 'message',
      error:
        'Chưa nhập lý do bảo trì. Người học cần biết vì sao hệ thống tạm dừng. Nhập thông báo ngắn rồi thử lại.',
    };
  }

  if (trimmedMessage.length > MAX_MAINTENANCE_MESSAGE_LENGTH) {
    return {
      ok: false,
      field: 'message',
      error: `Lý do bảo trì vượt quá ${MAX_MAINTENANCE_MESSAGE_LENGTH} ký tự. Thông báo quá dài sẽ khó đọc trên trang bảo trì. Rút gọn nội dung rồi thử lại.`,
    };
  }

  const rawReturnAt =
    typeof input.expectedReturnAt === 'string' ? input.expectedReturnAt.trim() : '';
  let expectedReturnAt: string | null = null;

  if (rawReturnAt.length > 0) {
    const parsedMs = Date.parse(rawReturnAt);
    if (Number.isNaN(parsedMs)) {
      return {
        ok: false,
        field: 'expectedReturnAt',
        error:
          'Thời điểm dự kiến quay lại không hợp lệ. Định dạng ngày giờ chưa đúng chuẩn. Chọn lại ngày giờ từ ô nhập hoặc để trống nếu chưa xác định.',
      };
    }
    if (parsedMs <= nowMs) {
      return {
        ok: false,
        field: 'expectedReturnAt',
        error:
          'Thời điểm dự kiến quay lại đã qua. Mốc thời gian cần nằm sau hiện tại để người học biết khi nào quay lại. Chọn mốc sau hiện tại hoặc để trống.',
      };
    }
    expectedReturnAt = new Date(parsedMs).toISOString();
  }

  return {
    ok: true,
    payload: {
      enabled: true,
      message: trimmedMessage,
      expectedReturnAt,
      preserveRunningInstances: true,
    },
  };
}

/** Tạo payload hợp lệ gửi POST /api/admin/maintenance; ném lỗi nếu dữ liệu đầu vào không đạt. */
export function createMaintenancePayload(
  input: MaintenanceInput,
  nowMs: number = Date.now(),
): MaintenancePayload {
  const result = validateMaintenanceInput(input, nowMs);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.payload;
}

/** Chuẩn hoá phản hồi từ API trạng thái bảo trì, luôn khẳng định preserveRunningInstances: true. */
export function normalizeMaintenanceState(raw: unknown): MaintenanceState {
  if (!isRecord(raw)) {
    return { ...DEFAULT_MAINTENANCE_STATE };
  }
  const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : false;
  const message =
    typeof raw.message === 'string' && raw.message.trim().length > 0
      ? raw.message.trim()
      : DEFAULT_MAINTENANCE_MESSAGE;
  const expectedReturnAt = normalizeTimestamp(raw.expectedReturnAt);
  const updatedAt = normalizeTimestamp(raw.updatedAt);

  return {
    enabled,
    message,
    expectedReturnAt,
    preserveRunningInstances: true,
    updatedAt,
  };
}

/** Đọc trạng thái bảo trì hiện tại từ portal. */
export async function fetchMaintenanceState(
  caller: MaintenanceApiCaller = api,
): Promise<MaintenanceState> {
  const raw = await caller<unknown>(MAINTENANCE_API_PATH, { method: 'GET' });
  return normalizeMaintenanceState(raw);
}

/** Gửi cấu hình bật/tắt chế độ bảo trì kèm cam kết không cắt instance lab đang chạy. */
export async function submitMaintenanceState(
  payload: MaintenancePayload,
  caller: MaintenanceApiCaller = api,
  nowMs: number = Date.now(),
): Promise<MaintenanceState> {
  const safePayload: MaintenancePayload = {
    enabled: payload.enabled,
    message: payload.message,
    expectedReturnAt: payload.expectedReturnAt,
    preserveRunningInstances: true,
  };

  const raw = await caller<unknown>(MAINTENANCE_API_PATH, {
    method: 'POST',
    body: safePayload,
  });

  if (isRecord(raw) && typeof raw.enabled === 'boolean') {
    return normalizeMaintenanceState(raw);
  }

  return {
    enabled: safePayload.enabled,
    message: safePayload.message,
    expectedReturnAt: safePayload.expectedReturnAt,
    preserveRunningInstances: true,
    updatedAt: new Date(nowMs).toISOString(),
  };
}

/** Chuyển chuỗi thời gian ISO sang giá trị cho ô nhập datetime-local theo giờ địa phương. */
export function toDateTimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Định dạng thời điểm bảo trì theo giờ địa phương của người xem. */
export function formatMaintenanceTime(iso: string | null): string {
  if (!iso) return 'Chưa xác định';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return 'Chưa xác định';
  return new Date(ms).toLocaleString('vi-VN');
}

function readErrorStatus(error: unknown): number | null {
  if (error instanceof ApiError) return error.status;
  if (isRecord(error) && typeof error.status === 'number') return error.status;
  return null;
}

/** Định dạng thông báo lỗi 3 phần chuẩn CONVENTIONS.md §7.3 (chuyện gì, vì sao, làm gì tiếp). */
export function formatMaintenanceError(error: unknown, action: MaintenanceAction): string {
  const status = readErrorStatus(error);
  const actionLabel =
    action === 'load'
      ? 'Không tải được trạng thái chế độ bảo trì.'
      : action === 'enable'
        ? 'Chưa bật được chế độ bảo trì.'
        : 'Chưa tắt được chế độ bảo trì.';

  if (status === 0) {
    return `${actionLabel} Không kết nối được tới máy chủ nên trạng thái hiện tại chưa thay đổi. Kiểm tra mạng rồi thử lại.`;
  }

  if (status === 401) {
    return `${actionLabel} Phiên đăng nhập giảng viên đã hết hạn. Đăng nhập lại rồi thực hiện lại thao tác.`;
  }

  if (status === 403) {
    return `${actionLabel} Tài khoản hiện tại không có quyền giảng viên cho thao tác này. Kiểm tra lại tài khoản đang đăng nhập.`;
  }

  if (status === 404 || status === 501) {
    return `${actionLabel} Máy chủ hiện chưa kích hoạt điểm cuối cấu hình bảo trì. Kiểm tra phiên bản portal hoặc dùng biến cấu hình bảo trì.`;
  }

  if (status === 400 || status === 422) {
    return `${actionLabel} Dữ liệu gửi lên chưa hợp lệ. Kiểm tra lại lý do bảo trì và thời điểm dự kiến quay lại rồi thử lại.`;
  }

  if (action === 'enable') {
    return `${actionLabel} Máy chủ đang gặp sự cố tạm thời và các instance lab đang chạy vẫn được giữ nguyên. Thử lại sau ít phút.`;
  }

  return `${actionLabel} Máy chủ đang gặp sự cố tạm thời. Thử lại sau ít phút.`;
}
