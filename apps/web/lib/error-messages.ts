/**
 * Chuẩn hoá mọi thông báo lỗi hiển thị cho người dùng theo quy ước ba phần (CONVENTIONS.md §7.3):
 * 1. Chuyện gì xảy ra (`what`)
 * 2. Vì sao, nếu người học cần biết (`why`)
 * 3. Làm gì tiếp (`next`)
 *
 * Nguyên tắc: giọng trung tính, không đổ lỗi, không xưng "chúng tôi", không dùng dấu chấm than,
 * và tuyệt đối không trả về mã lỗi thô (`RATE_LIMITED`, `HTTP 500`, ...) hay câu chung chung.
 */

export interface ThreePartError {
  readonly what: string;
  readonly why?: string;
  readonly next: string;
}

export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'HINT_LOCKED'
  | 'LAB_LOCKED'
  | 'INVALID_INPUT'
  | 'INVITE_REQUIRED'
  | 'INVALID_INVITE'
  | 'INVITE_TAKEN'
  | 'INVITE_LIMIT'
  | 'INVALID_IDENTITY'
  | 'ACCOUNT_DISABLED'
  | 'CODE_LOGIN_DISABLED'
  | 'NOT_ENABLED'
  | 'CSRF'
  | 'NOT_IMPLEMENTED'
  | 'CONFLICT'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'HTTP_4XX'
  | 'HTTP_5XX'
  | 'AUTH_POPUP_BLOCKED'
  | 'AUTH_ACCOUNT_EXISTS'
  | 'AUTH_OPERATION_NOT_ALLOWED'
  | 'AUTH_UNAUTHORIZED_DOMAIN'
  | 'AUTH_NETWORK_FAILED'
  | 'AUTH_FAILED';

export interface FormatUserErrorOptions {
  readonly status?: number;
  readonly code?: string;
  readonly fallbackCode?: ErrorCode;
}

export const ERROR_CATALOG: Readonly<Record<ErrorCode, ThreePartError>> = {
  UNAUTHORIZED: {
    what: 'Phiên đăng nhập đã hết hạn hoặc bạn chưa đăng nhập.',
    why: 'Hệ thống cần xác nhận tài khoản trước khi mở nội dung này.',
    next: 'Đăng nhập lại để tiếp tục.',
  },
  FORBIDDEN: {
    what: 'Bạn không có quyền truy cập mục này.',
    why: 'Chức năng này chỉ mở cho giảng viên hoặc tài khoản được cấp quyền.',
    next: 'Quay về trang chủ hoặc đổi sang tài khoản giảng viên.',
  },
  NOT_FOUND: {
    what: 'Không tìm thấy nội dung bạn yêu cầu.',
    why: 'Đường dẫn có thể đã thay đổi hoặc mục này đang tạm ẩn.',
    next: 'Kiểm tra lại đường dẫn hoặc quay lại danh sách để chọn mục khác.',
  },
  RATE_LIMITED: {
    what: 'Bạn đã gửi yêu cầu quá nhanh trong thời gian ngắn.',
    why: 'Hệ thống tạm giới hạn tần suất để bảo vệ phiên thực hành.',
    next: 'Đợi vài phút rồi thử lại.',
  },
  HINT_LOCKED: {
    what: 'Mức gợi ý này chưa mở.',
    why: 'Bạn chưa đạt đủ điều kiện mở khoá của mức hiện tại.',
    next: 'Xem điều kiện ở khung thang gợi ý hoặc tiếp tục thực hành trong lab.',
  },
  LAB_LOCKED: {
    what: 'Lab này đang bị khoá.',
    why: 'Bạn cần hoàn thành bài thi cuối chương trước đó để mở chương tiếp theo.',
    next: 'Quay lại danh sách lab và hoàn thành các bài còn mở trước.',
  },
  INVALID_INPUT: {
    what: 'Dữ liệu gửi lên chưa hợp lệ.',
    why: 'Một số trường có thể đang để trống hoặc sai định dạng cho phép.',
    next: 'Kiểm tra lại nội dung vừa nhập rồi gửi lại.',
  },
  INVITE_REQUIRED: {
    what: 'Tài khoản này chưa được gắn với mã mời của lớp.',
    why: 'Lần đầu đăng nhập bằng tài khoản xã hội cần xác nhận lời mời.',
    next: 'Nhập mã mời giảng viên gửi để gắn tài khoản và tiếp tục.',
  },
  INVALID_INVITE: {
    what: 'Không đăng nhập được bằng mã mời này.',
    why: 'Mã mời không đúng, đã hết hạn hoặc đã bị thu hồi.',
    next: 'Kiểm tra lại từng ký tự mã mời hoặc liên hệ giảng viên để xin mã mới.',
  },
  INVITE_TAKEN: {
    what: 'Không thể gắn mã mời này vào tài khoản hiện tại.',
    why: 'Mã mời đã được liên kết với một tài khoản khác trước đó.',
    next: 'Đăng nhập bằng tài khoản đã gắn trước đó hoặc hỏi giảng viên để được cấp mã mới.',
  },
  INVITE_LIMIT: {
    what: 'Không tạo thêm được lời mời mới.',
    why: 'Số lời mời đang hoạt động đã chạm giới hạn cho phép.',
    next: 'Thu hồi các lời mời không còn dùng rồi thử tạo lại.',
  },
  INVALID_IDENTITY: {
    what: 'Không xác minh được tài khoản đăng nhập.',
    why: 'Phiên xác thực từ nhà cung cấp đã hết hạn hoặc không hợp lệ.',
    next: 'Thử đăng nhập lại từ đầu.',
  },
  ACCOUNT_DISABLED: {
    what: 'Tài khoản này hiện không thể truy cập.',
    why: 'Tài khoản đã bị tạm khoá bởi giảng viên.',
    next: 'Liên hệ giảng viên nếu bạn cần mở lại quyền truy cập.',
  },
  CODE_LOGIN_DISABLED: {
    what: 'Không thể đăng nhập bằng mã mời lúc này.',
    why: 'Chế độ đăng nhập trực tiếp bằng mã đang được tắt.',
    next: 'Chọn đăng nhập bằng Google hoặc Facebook để tiếp tục.',
  },
  NOT_ENABLED: {
    what: 'Phương thức đăng nhập này chưa khả dụng.',
    why: 'Tính năng đăng nhập xã hội hiện chưa được bật trên hệ thống.',
    next: 'Dùng mã mời để vào học hoặc liên hệ giảng viên.',
  },
  CSRF: {
    what: 'Yêu cầu không được chấp nhận.',
    why: 'Phiên trình duyệt hoặc nguồn gửi yêu cầu không khớp với trang hiện tại.',
    next: 'Tải lại trang rồi thực hiện lại thao tác.',
  },
  NOT_IMPLEMENTED: {
    what: 'Chức năng này chưa được hỗ trợ.',
    why: 'Môi trường cho loại lab này chưa mở trong phiên bản hiện tại.',
    next: 'Chọn lab khác trong danh sách hoặc hỏi giảng viên về lịch mở.',
  },
  CONFLICT: {
    what: 'Không thể lưu thay đổi do dữ liệu bị xung đột.',
    why: 'Trạng thái hiện tại đã thay đổi trước khi yêu cầu được xử lý.',
    next: 'Tải lại trang để lấy dữ liệu mới nhất rồi thử lại.',
  },
  NETWORK_ERROR: {
    what: 'Không kết nối được tới máy chủ.',
    why: 'Đường truyền mạng đang gián đoạn hoặc máy chủ tạm thời không phản hồi.',
    next: 'Kiểm tra lại kết nối mạng rồi thử lại sau ít phút.',
  },
  TIMEOUT: {
    what: 'Yêu cầu mất quá nhiều thời gian phản hồi.',
    why: 'Kết nối mạng chậm hoặc máy chủ đang bận xử lý.',
    next: 'Đợi một lát rồi thử lại.',
  },
  HTTP_4XX: {
    what: 'Không thể thực hiện yêu cầu lúc này.',
    why: 'Thông tin gửi lên chưa đúng hoặc phiên làm việc đã thay đổi.',
    next: 'Kiểm tra lại dữ liệu hoặc tải lại trang rồi thử lại.',
  },
  HTTP_5XX: {
    what: 'Máy chủ chưa thể xử lý yêu cầu lúc này.',
    why: 'Hệ thống đang gặp sự cố tạm thời và dữ liệu của bạn vẫn được giữ nguyên.',
    next: 'Đợi vài phút rồi thử lại, hoặc báo giảng viên nếu tình trạng kéo dài.',
  },
  AUTH_POPUP_BLOCKED: {
    what: 'Không mở được cửa sổ đăng nhập.',
    why: 'Trình duyệt đang chặn cửa sổ bật lên cho trang này.',
    next: 'Cho phép mở cửa sổ bật lên trên trình duyệt rồi thử lại.',
  },
  AUTH_ACCOUNT_EXISTS: {
    what: 'Không đăng nhập được bằng phương thức vừa chọn.',
    why: 'Địa chỉ email này đã được liên kết với một nhà cung cấp đăng nhập khác.',
    next: 'Đăng nhập lại bằng phương thức bạn đã dùng trước đó.',
  },
  AUTH_OPERATION_NOT_ALLOWED: {
    what: 'Không dùng được phương thức đăng nhập này.',
    why: 'Nhà cung cấp đăng nhập chưa được bật trong cấu hình hệ thống.',
    next: 'Dùng mã mời để đăng nhập hoặc báo giảng viên kiểm tra cấu hình.',
  },
  AUTH_UNAUTHORIZED_DOMAIN: {
    what: 'Không thể xác thực tài khoản trên tên miền này.',
    why: 'Tên miền hiện tại chưa nằm trong danh sách cho phép đăng nhập.',
    next: 'Báo giảng viên kiểm tra cấu hình tên miền hoặc dùng mã mời.',
  },
  AUTH_NETWORK_FAILED: {
    what: 'Không kết nối được tới dịch vụ đăng nhập.',
    why: 'Kết nối mạng đang gián đoạn hoặc bị chặn tạm thời.',
    next: 'Kiểm tra lại mạng rồi thử đăng nhập lại.',
  },
  AUTH_FAILED: {
    what: 'Chưa hoàn tất được bước đăng nhập.',
    why: 'Phiên xác thực bị gián đoạn trước khi hoàn tất.',
    next: 'Thử đăng nhập lại sau ít phút hoặc dùng mã mời.',
  },
};

const CODE_ALIASES: Readonly<Record<string, ErrorCode>> = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  UNAUTHENTICATED: 'UNAUTHORIZED',
  AUTH_REQUIRED: 'UNAUTHORIZED',
  SESSION_EXPIRED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  ACCESS_DENIED: 'FORBIDDEN',
  PERMISSION_DENIED: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  LAB_NOT_FOUND: 'NOT_FOUND',
  USER_NOT_FOUND: 'NOT_FOUND',
  RATE_LIMITED: 'RATE_LIMITED',
  TOO_MANY_REQUESTS: 'RATE_LIMITED',
  HINT_LOCKED: 'HINT_LOCKED',
  WRITEUP_LOCKED: 'HINT_LOCKED',
  LAB_LOCKED: 'LAB_LOCKED',
  CHAPTER_LOCKED: 'LAB_LOCKED',
  INVALID_INPUT: 'INVALID_INPUT',
  BAD_REQUEST: 'INVALID_INPUT',
  VALIDATION_ERROR: 'INVALID_INPUT',
  INVALID_JSON: 'INVALID_INPUT',
  INVITE_REQUIRED: 'INVITE_REQUIRED',
  INVALID_INVITE: 'INVALID_INVITE',
  INVITE_EXPIRED: 'INVALID_INVITE',
  INVITE_REVOKED: 'INVALID_INVITE',
  INVITE_TAKEN: 'INVITE_TAKEN',
  INVITE_LIMIT: 'INVITE_LIMIT',
  INVALID_IDENTITY: 'INVALID_IDENTITY',
  ACCOUNT_DISABLED: 'ACCOUNT_DISABLED',
  CODE_LOGIN_DISABLED: 'CODE_LOGIN_DISABLED',
  NOT_ENABLED: 'NOT_ENABLED',
  CSRF: 'CSRF',
  CSRF_FAILED: 'CSRF',
  INVALID_ORIGIN: 'CSRF',
  NOT_IMPLEMENTED: 'NOT_IMPLEMENTED',
  CONFLICT: 'CONFLICT',
  NETWORK_ERROR: 'NETWORK_ERROR',
  OFFLINE: 'NETWORK_ERROR',
  ERR_NETWORK: 'NETWORK_ERROR',
  FAILED_TO_FETCH: 'NETWORK_ERROR',
  ECONNREFUSED: 'NETWORK_ERROR',
  TIMEOUT: 'TIMEOUT',
  REQUEST_TIMEOUT: 'TIMEOUT',
  ABORT_ERROR: 'TIMEOUT',
  ETIMEDOUT: 'TIMEOUT',
  HTTP_4XX: 'HTTP_4XX',
  HTTP_5XX: 'HTTP_5XX',
  INTERNAL: 'HTTP_5XX',
  INTERNAL_ERROR: 'HTTP_5XX',
  INTERNAL_SERVER_ERROR: 'HTTP_5XX',
  SERVER_ERROR: 'HTTP_5XX',
  SERVICE_UNAVAILABLE: 'HTTP_5XX',
  BAD_GATEWAY: 'HTTP_5XX',
  GATEWAY_TIMEOUT: 'HTTP_5XX',
  'AUTH/POPUP_BLOCKED': 'AUTH_POPUP_BLOCKED',
  'AUTH/ACCOUNT_EXISTS_WITH_DIFFERENT_CREDENTIAL': 'AUTH_ACCOUNT_EXISTS',
  'AUTH/OPERATION_NOT_ALLOWED': 'AUTH_OPERATION_NOT_ALLOWED',
  'AUTH/UNAUTHORIZED_DOMAIN': 'AUTH_UNAUTHORIZED_DOMAIN',
  'AUTH/NETWORK_REQUEST_FAILED': 'AUTH_NETWORK_FAILED',
  AUTH_POPUP_BLOCKED: 'AUTH_POPUP_BLOCKED',
  AUTH_ACCOUNT_EXISTS: 'AUTH_ACCOUNT_EXISTS',
  AUTH_OPERATION_NOT_ALLOWED: 'AUTH_OPERATION_NOT_ALLOWED',
  AUTH_UNAUTHORIZED_DOMAIN: 'AUTH_UNAUTHORIZED_DOMAIN',
  AUTH_NETWORK_FAILED: 'AUTH_NETWORK_FAILED',
  AUTH_FAILED: 'AUTH_FAILED',
};

const RAW_FRAGMENT_TO_CODE: Readonly<Record<string, ErrorCode>> = {
  'chưa đăng nhập': 'UNAUTHORIZED',
  'không tìm thấy': 'NOT_FOUND',
  'không có lab này': 'NOT_FOUND',
  'không tìm thấy người học': 'NOT_FOUND',
  'không tìm thấy người dùng': 'NOT_FOUND',
  'không tìm thấy mã mời': 'NOT_FOUND',
  'chỉ dành cho người đứng lớp': 'FORBIDDEN',
  'tài khoản đã bị vô hiệu hoá': 'ACCOUNT_DISABLED',
  'dữ liệu không hợp lệ': 'INVALID_INPUT',
  'json không hợp lệ': 'INVALID_INPUT',
  'thiếu header yêu cầu': 'CSRF',
  'origin không được phép': 'CSRF',
  'lỗi máy chủ': 'HTTP_5XX',
  'lab class b chưa được hỗ trợ': 'NOT_IMPLEMENTED',
};

const GENERIC_ERROR_PATTERNS: readonly RegExp[] = [
  /^(?:đã\s+)?có\s+lỗi\s+xảy\s+ra\.?$/i,
  /^đã\s+xảy\s+ra\s+lỗi(?:\s+hệ\s+thống)?\.?$/i,
  /^lỗi(?:\s+không\s+xác\s+định|\s+hệ\s+thống|\s+máy\s+chủ)?\.?$/i,
  /^(?:something\s+went\s+wrong|unknown\s+error|internal\s+server\s+error|an?\s+error\s+occurred)\.?$/i,
];

const SCREAMING_OR_SNAKE_CODE_RE =
  /^[A-Za-z][A-Za-z0-9]*(?:[_/-][A-Za-z0-9]+)+$|^[A-Z][A-Z0-9_]{2,}$/;
const HTTP_STATUS_TEXT_RE = /^(?:http\s+)?(\d{3})(?:\s+[-–—:]?\s*[a-zA-Z\s]+)?$/i;
const RAW_PREFIX_RE = /^(?:lỗi|error)\s*[:-]\s*(.+)$/i;
const NETWORK_MESSAGE_RE =
  /failed\s+to\s+fetch|network\s*error|network\s+request\s+failed|load\s+failed|fetch\s+failed|econnrefused|enotfound|err_network/i;
const TIMEOUT_MESSAGE_RE = /\btimeout\b|timed\s+out|aborterror/i;
const JS_RUNTIME_ERROR_RE =
  /^(?:TypeError|ReferenceError|SyntaxError|RangeError|URIError|EvalError)\b|cannot\s+read\s+propert|undefined\s+is\s+not|is\s+not\s+a\s+function|unexpected\s+token/i;
const VIETNAMESE_CHAR_RE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

const DEFAULT_NEXT_STEP = 'Kiểm tra lại thông tin hoặc thử lại sau ít phút.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readStringField(obj: Record<string, unknown>, key: string): string | undefined {
  const val = obj[key];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
}

function readNumberField(obj: Record<string, unknown>, key: string): number | undefined {
  const val = obj[key];
  return typeof val === 'number' && Number.isFinite(val) ? val : undefined;
}

function normalizeSentence(text: string): string {
  const cleaned = text.replace(/!+/g, '.').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  return /[.…?]$/.test(cleaned) ? cleaned : `${cleaned}.`;
}

/** Ghép 3 phần (Chuyện gì xảy ra · Vì sao · Làm gì tiếp) thành một chuỗi chuẩn CONVENTIONS.md §7.3. */
export function composeThreePartError(parts: ThreePartError): string {
  const segments = [parts.what, parts.why, parts.next]
    .filter(
      (segment): segment is string => typeof segment === 'string' && segment.trim().length > 0,
    )
    .map(normalizeSentence);
  return segments.join(' ');
}

/** Chuẩn hoá mã lỗi bất kỳ (snake_case, SCREAMING_SNAKE, auth/*) sang `ErrorCode`. */
export function normalizeErrorCode(rawCode?: string | null): ErrorCode | null {
  if (!rawCode) return null;
  const key = rawCode
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  if (!key || key === 'ERROR' || key === 'UNKNOWN') return null;
  return CODE_ALIASES[key] ?? null;
}

/** Ánh xạ mã trạng thái HTTP sang `ErrorCode`. */
export function errorCodeFromStatus(status?: number | null): ErrorCode | null {
  if (status === undefined || status === null || !Number.isFinite(status)) return null;
  if (status === 0) return 'NETWORK_ERROR';
  if (status === 400 || status === 422) return 'INVALID_INPUT';
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 408) return 'TIMEOUT';
  if (status === 409) return 'CONFLICT';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 501) return 'NOT_IMPLEMENTED';
  if (status >= 500) return 'HTTP_5XX';
  if (status >= 400) return 'HTTP_4XX';
  return null;
}

/** Kiểm tra một chuỗi có phải là mã lỗi thô (SCREAMING_SNAKE, HTTP 500, "Lỗi: ...") hay không. */
export function isRawErrorCode(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (RAW_PREFIX_RE.test(trimmed)) return true;
  if (HTTP_STATUS_TEXT_RE.test(trimmed)) return true;
  if (SCREAMING_OR_SNAKE_CODE_RE.test(trimmed)) return true;
  return false;
}

/** Kiểm tra một chuỗi có phải là thông báo chung chung không có thông tin hữu ích hay không. */
export function isGenericErrorText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  return GENERIC_ERROR_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function resolveCodeFromMessage(rawMessage: string): ErrorCode | null {
  const trimmed = rawMessage.trim();
  if (!trimmed) return null;

  const direct = normalizeErrorCode(trimmed);
  if (direct) return direct;

  const prefixMatch = RAW_PREFIX_RE.exec(trimmed);
  if (prefixMatch?.[1]) {
    const inner = prefixMatch[1].trim();
    const innerCode = normalizeErrorCode(inner);
    if (innerCode) return innerCode;
    const innerHttp = HTTP_STATUS_TEXT_RE.exec(inner);
    if (innerHttp?.[1]) return errorCodeFromStatus(Number(innerHttp[1]));
  }

  const httpMatch = HTTP_STATUS_TEXT_RE.exec(trimmed);
  if (httpMatch?.[1]) {
    return errorCodeFromStatus(Number(httpMatch[1]));
  }

  if (NETWORK_MESSAGE_RE.test(trimmed)) return 'NETWORK_ERROR';
  if (TIMEOUT_MESSAGE_RE.test(trimmed)) return 'TIMEOUT';

  const lowered = trimmed.replace(/[.!]+$/, '').toLowerCase();
  return RAW_FRAGMENT_TO_CODE[lowered] ?? null;
}

/** Lấy cấu trúc 3 phần theo mã lỗi chuẩn. */
export function getThreePartError(code: ErrorCode): ThreePartError {
  return ERROR_CATALOG[code];
}

/**
 * Chuẩn hoá bất kỳ lỗi nào (`ApiError`, `Error`, object `{ status, code, error }`,
 * chuỗi lỗi thô hoặc `unknown`) thành thông báo tiếng Việt ba phần an toàn cho UI.
 */
export function formatUserError(input: unknown, options: FormatUserErrorOptions = {}): string {
  const fallbackCode: ErrorCode = options.fallbackCode ?? 'HTTP_5XX';

  let rawCode: string | undefined = options.code;
  let status: number | undefined = options.status;
  let rawMessage = '';

  if (typeof input === 'string') {
    rawMessage = input.trim();
  } else if (input instanceof Error) {
    rawMessage = input.message.trim();
    if (isRecord(input)) {
      rawCode = rawCode ?? readStringField(input, 'code');
      status = status ?? readNumberField(input, 'status');
    }
    if (input.name === 'AbortError' || input.name === 'TimeoutError') {
      return composeThreePartError(ERROR_CATALOG.TIMEOUT);
    }
  } else if (isRecord(input)) {
    rawCode = rawCode ?? readStringField(input, 'code');
    status = status ?? readNumberField(input, 'status');
    rawMessage = readStringField(input, 'message') ?? readStringField(input, 'error') ?? '';
  }

  // 1. Ưu tiên mã lỗi tường minh (đã chuẩn hoá sang ErrorCode).
  const mappedCode = normalizeErrorCode(rawCode);
  if (mappedCode) {
    return composeThreePartError(ERROR_CATALOG[mappedCode]);
  }

  // 2. Nhận diện mã lỗi hoặc mẫu lỗi thô bên trong chuỗi thông điệp.
  const messageCode = resolveCodeFromMessage(rawMessage);
  if (messageCode) {
    return composeThreePartError(ERROR_CATALOG[messageCode]);
  }

  // 3. Ánh xạ theo mã trạng thái HTTP nếu có.
  const statusCode = errorCodeFromStatus(status);
  if (statusCode) {
    return composeThreePartError(ERROR_CATALOG[statusCode]);
  }

  // 4. Lọc bỏ thông điệp rỗng, mã lỗi thô không nằm trong danh mục, câu chung chung hoặc lỗi runtime tiếng Anh.
  if (
    !rawMessage ||
    isRawErrorCode(rawMessage) ||
    isGenericErrorText(rawMessage) ||
    JS_RUNTIME_ERROR_RE.test(rawMessage) ||
    !VIETNAMESE_CHAR_RE.test(rawMessage)
  ) {
    return composeThreePartError(ERROR_CATALOG[fallbackCode]);
  }

  // 5. Nếu đã là câu tiếng Việt hợp lệ nhưng chỉ có một vế, bổ sung hướng dẫn bước tiếp theo.
  const sanitized = normalizeSentence(rawMessage);
  const sentenceCount = sanitized.split(/[.…?]+/).filter((part) => part.trim().length > 0).length;
  if (sentenceCount >= 2) {
    return sanitized;
  }

  return composeThreePartError({
    what: sanitized,
    next: DEFAULT_NEXT_STEP,
  });
}
