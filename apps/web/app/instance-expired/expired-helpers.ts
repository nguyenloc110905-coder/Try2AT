export const EXPIRED_DEFAULT_RETURN_PATH = '/labs';
export const EXPIRED_HOME_PATH = '/home';
export const EXPIRED_PAGE_PATH = '/instance-expired';

const LAB_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const LAB_DETAIL_PATH_PATTERN = /^\/labs\/[a-z0-9][a-z0-9-]{0,63}(?:\/|$|\?|#)/;
const INTERNAL_ORIGIN = 'https://try2at.local';
const MAX_RETURN_URL_LENGTH = 512;

export type QueryParamValue = string | string[] | undefined;

export interface ExpiredAction {
  label: string;
  href: string;
}

export interface ExpiredPageModel {
  labId: string | null;
  eyebrow: string;
  title: string;
  whatHappened: string;
  whyItHappened: string;
  whatToDoNext: string;
  primaryAction: ExpiredAction;
  secondaryAction: ExpiredAction;
}

/** Chuẩn hoá một giá trị query string đơn hoặc mảng về chuỗi đã cắt khoảng trắng. */
export function normalizeQueryParam(value: QueryParamValue): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Chỉ chấp nhận mã lab dạng slug chữ thường và dấu gạch ngang để ghép đường dẫn an toàn. */
export function sanitizeLabId(value: QueryParamValue): string | null {
  const normalized = normalizeQueryParam(value);
  if (!normalized || !LAB_ID_PATTERN.test(normalized)) return null;
  return normalized;
}

/**
 * Kiểm tra returnUrl chỉ cho phép đường dẫn nội bộ bắt đầu bằng `/`.
 * Chặn tuyệt đối URL tuyệt đối, protocol-relative (`//`), dấu `\`, ký tự điều khiển và vòng lặp tự chuyển hướng.
 */
export function sanitizeReturnUrl(value: QueryParamValue): string | null {
  const normalized = normalizeQueryParam(value);
  if (!normalized || normalized.length > MAX_RETURN_URL_LENGTH) return null;
  if (!normalized.startsWith('/') || normalized.startsWith('//')) return null;
  if (normalized.includes('\\')) return null;

  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized, INTERNAL_ORIGIN);
  } catch {
    return null;
  }

  if (parsed.origin !== INTERNAL_ORIGIN || parsed.protocol !== 'https:') return null;
  if (parsed.username !== '' || parsed.password !== '') return null;
  if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) return null;
  if (parsed.pathname === EXPIRED_PAGE_PATH) return null;

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

/** Tạo nội dung 3 phần và các nút hành động an toàn cho trang báo instance đã hết hạn. */
export function resolveExpiredPageModel(params: {
  lab?: QueryParamValue;
  returnUrl?: QueryParamValue;
}): ExpiredPageModel {
  const labId = sanitizeLabId(params.lab);
  const safeReturnUrl = sanitizeReturnUrl(params.returnUrl);

  const whatHappened = labId
    ? `Môi trường thực hành của lab ${labId} đã hết hạn và dừng hoạt động. Liên kết cũ bạn vừa mở không còn sử dụng được.`
    : 'Môi trường thực hành bạn vừa truy cập đã hết hạn và dừng hoạt động. Liên kết cũ không còn sử dụng được.';

  const whyItHappened =
    'Hệ thống tự đóng instance khi hết thời lượng phiên để bảo vệ tài nguyên máy chủ và giữ dữ liệu thực hành tách biệt giữa các người học.';

  const whatToDoNext =
    'Tiến độ học và các flag bạn đã nộp trên portal vẫn được lưu nguyên. Bạn có thể mở lại lab để nhận phiên mới sạch sẽ hoặc quay lại danh sách lab.';

  let primaryAction: ExpiredAction;
  if (safeReturnUrl) {
    if (labId !== null || LAB_DETAIL_PATH_PATTERN.test(safeReturnUrl)) {
      primaryAction = { label: 'Mở lại lab', href: safeReturnUrl };
    } else if (safeReturnUrl === EXPIRED_DEFAULT_RETURN_PATH) {
      primaryAction = { label: 'Quay lại danh sách lab', href: EXPIRED_DEFAULT_RETURN_PATH };
    } else {
      primaryAction = { label: 'Quay lại trang trước', href: safeReturnUrl };
    }
  } else if (labId) {
    primaryAction = { label: 'Mở lại lab', href: `/labs/${labId}` };
  } else {
    primaryAction = { label: 'Quay lại danh sách lab', href: EXPIRED_DEFAULT_RETURN_PATH };
  }

  const secondaryAction: ExpiredAction =
    primaryAction.href !== EXPIRED_DEFAULT_RETURN_PATH
      ? { label: 'Quay lại danh sách lab', href: EXPIRED_DEFAULT_RETURN_PATH }
      : { label: 'Về trang chủ', href: EXPIRED_HOME_PATH };

  return {
    labId,
    eyebrow: 'Môi trường thực hành · Phiên đã đóng',
    title: 'Phiên lab đã hết hạn',
    whatHappened,
    whyItHappened,
    whatToDoNext,
    primaryAction,
    secondaryAction,
  };
}
