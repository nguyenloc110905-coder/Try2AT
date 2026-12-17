export type MaintenanceEnv = {
  readonly NEXT_PUBLIC_MAINTENANCE_UNTIL?: string;
  readonly NEXT_PUBLIC_MAINTENANCE_REASON?: string;
  readonly NEXT_PUBLIC_MAINTENANCE_CONTACT?: string;
};

export type MaintenanceSearchParams = {
  readonly until?: string | readonly string[];
  readonly reason?: string | readonly string[];
};

export type MaintenanceSchedule =
  | {
      readonly kind: 'scheduled';
      readonly untilIso: string;
      readonly untilMs: number;
      readonly isPast: boolean;
      readonly remainingMinutes: number;
    }
  | {
      readonly kind: 'estimated';
      readonly checkAgainMinutes: number;
    };

export type MaintenanceContact = {
  readonly label: string;
  readonly href: string | null;
};

export type MaintenanceInfo = {
  readonly title: string;
  readonly reason: string;
  readonly schedule: MaintenanceSchedule;
  readonly formattedReturnTime: string | null;
  readonly returnSummary: string;
  readonly returnGuidance: string;
  readonly commitments: readonly string[];
  readonly contact: MaintenanceContact;
};

export type FormatReturnTimeOptions = {
  readonly timeZone?: string;
};

export const DEFAULT_MAINTENANCE_TITLE = 'Hệ thống đang bảo trì';
export const DEFAULT_MAINTENANCE_REASON =
  'Hệ thống đang nâng cấp định kỳ để cải thiện độ ổn định và bảo mật.';
export const DEFAULT_FALLBACK_WINDOW_MINUTES = 15;
export const DEFAULT_MAINTENANCE_CONTACT =
  'Liên hệ giảng viên phụ trách lớp qua kênh trao đổi của lớp nếu bạn cần hỗ trợ.';

const MAX_REASON_LENGTH = 240;
const MAX_CONTACT_LENGTH = 200;
const MAX_UNTIL_LENGTH = 64;

const ISO_TIMESTAMP_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|([+-])(\d{2}):(\d{2}))$/;
const SAFE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MAINTENANCE_COMMITMENTS: readonly string[] = [
  'Các phiên lab đang chạy của bạn không bị cắt ngang trong lúc bảo trì.',
  'Tiến độ học tập, flag đã nộp và ghi chú đã lưu của bạn vẫn được giữ nguyên.',
  'Sau khi hệ thống hoạt động trở lại, bạn có thể tiếp tục từ đúng vị trí đang làm dở.',
];

function pickFirstParam(value: string | readonly string[] | undefined): string | undefined {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    const first = value[0];
    return typeof first === 'string' ? first : undefined;
  }
  return undefined;
}

function stripControlChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    out += code < 0x20 || code === 0x7f ? ' ' : input.charAt(i);
  }
  return out;
}

function sanitizeText(raw: string | undefined, maxLength: number): string | null {
  if (typeof raw !== 'string') return null;
  // Loại bỏ ký tự điều khiển và gộp khoảng trắng để tránh vỡ bố cục khi nhận từ query params.
  const cleaned = stripControlChars(raw).replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength).trimEnd() : cleaned;
}

/** Phân tích mốc thời gian ISO 8601 có múi giờ rõ ràng; trả về null nếu chuỗi sai định dạng hoặc ngày không hợp lệ. */
export function parseMaintenanceUntil(raw: string | undefined): { iso: string; ms: number } | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_UNTIL_LENGTH) return null;

  const match = ISO_TIMESTAMP_RE.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] !== undefined ? Number(match[6]) : 0;

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  const utcCalendar = new Date(Date.UTC(year, month - 1, day));
  if (
    utcCalendar.getUTCFullYear() !== year ||
    utcCalendar.getUTCMonth() !== month - 1 ||
    utcCalendar.getUTCDate() !== day
  ) {
    return null;
  }

  if (match[7] !== 'Z') {
    const tzHour = Number(match[9]);
    const tzMinute = Number(match[10]);
    if (tzHour > 23 || tzMinute > 59) return null;
  }

  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return null;
  return { iso: new Date(ms).toISOString(), ms };
}

/** Định dạng mốc thời gian dự kiến theo giờ địa phương (hoặc múi giờ chỉ định) dạng "HH:MM ngày DD/MM/YYYY". */
export function formatLocalReturnTime(untilMs: number, options?: FormatReturnTimeOptions): string {
  const formatter = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hourCycle: 'h23',
    ...(options?.timeZone ? { timeZone: options.timeZone } : {}),
  });
  const parts = formatter.formatToParts(new Date(untilMs));
  const partValue = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  const rawHour = partValue('hour');
  const hour = rawHour === '24' ? '00' : rawHour;
  return `${hour}:${partValue('minute')} ngày ${partValue('day')}/${partValue('month')}/${partValue('year')}`;
}

/** Định dạng thời lượng bằng đơn vị tiếng Việt đầy đủ (phút, giờ), không viết tắt. */
export function formatDurationVi(totalMinutes: number): string {
  const normalized = Math.max(1, Math.round(totalMinutes));
  if (normalized < 60) return `${normalized} phút`;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return minutes === 0 ? `${hours} giờ` : `${hours} giờ ${minutes} phút`;
}

/** Chuẩn hoá thông tin liên hệ giảng viên từ biến môi trường và chỉ cho phép liên kết an toàn (mailto/http/https). */
export function resolveMaintenanceContact(raw: string | undefined): MaintenanceContact {
  const cleaned = sanitizeText(raw, MAX_CONTACT_LENGTH);
  if (!cleaned) {
    return { label: DEFAULT_MAINTENANCE_CONTACT, href: null };
  }

  if (cleaned.toLowerCase().startsWith('mailto:')) {
    const email = cleaned.slice('mailto:'.length).trim();
    if (SAFE_EMAIL_RE.test(email)) {
      return { label: email, href: `mailto:${email}` };
    }
    return { label: DEFAULT_MAINTENANCE_CONTACT, href: null };
  }

  if (SAFE_EMAIL_RE.test(cleaned)) {
    return { label: cleaned, href: `mailto:${cleaned}` };
  }

  try {
    const parsedUrl = new URL(cleaned);
    if (parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:') {
      return { label: cleaned, href: parsedUrl.toString() };
    }
    // Chặn các lược đồ không an toàn như javascript: hoặc data:.
    return { label: DEFAULT_MAINTENANCE_CONTACT, href: null };
  } catch {
    // Không phải URL; giữ nguyên dạng văn bản thuần để hiển thị kênh liên hệ lớp.
    return { label: cleaned, href: null };
  }
}

export type ScheduledDisplay = {
  readonly isPast: boolean;
  readonly remainingMinutes: number;
  readonly formattedReturnTime: string;
  readonly returnSummary: string;
  readonly returnGuidance: string;
};

/** Tạo nội dung mô tả thời điểm dự kiến quay lại từ mốc thời gian đã xác thực. */
export function describeScheduledReturn(
  untilMs: number,
  nowMs: number,
  options?: FormatReturnTimeOptions,
): ScheduledDisplay {
  const diffMs = untilMs - nowMs;
  const isPast = diffMs <= 0;
  const remainingMinutes = isPast ? 0 : Math.max(1, Math.ceil(diffMs / 60_000));
  const formattedReturnTime = formatLocalReturnTime(untilMs, options);

  const returnSummary = isPast
    ? `Mốc dự kiến ban đầu là ${formattedReturnTime}, hiện đã quá giờ dự kiến.`
    : `Dự kiến quay lại lúc ${formattedReturnTime} (còn khoảng ${formatDurationVi(remainingMinutes)}).`;

  const returnGuidance = isPast
    ? 'Quá trình nâng cấp có thể kéo dài thêm vài phút. Bạn hãy bấm Kiểm tra lại trạng thái hoặc quay lại sau 10 phút.'
    : 'Thời điểm hiển thị theo giờ địa phương của bạn. Bạn có thể bấm Kiểm tra lại trạng thái khi đến mốc dự kiến.';

  return {
    isPast,
    remainingMinutes,
    formattedReturnTime,
    returnSummary,
    returnGuidance,
  };
}

/** Tổng hợp thông tin hiển thị cho trang bảo trì từ query params an toàn và biến môi trường. */
export function resolveMaintenanceInfo(options?: {
  readonly env?: MaintenanceEnv;
  readonly searchParams?: MaintenanceSearchParams;
  readonly nowMs?: number;
  readonly timeZone?: string;
}): MaintenanceInfo {
  const env = options?.env ?? {};
  const searchParams = options?.searchParams ?? {};
  const nowMs = options?.nowMs ?? Date.now();

  const queryReason = sanitizeText(pickFirstParam(searchParams.reason), MAX_REASON_LENGTH);
  const envReason = sanitizeText(env.NEXT_PUBLIC_MAINTENANCE_REASON, MAX_REASON_LENGTH);
  const reason = queryReason ?? envReason ?? DEFAULT_MAINTENANCE_REASON;

  const queryUntil = parseMaintenanceUntil(pickFirstParam(searchParams.until));
  const envUntil = parseMaintenanceUntil(env.NEXT_PUBLIC_MAINTENANCE_UNTIL);
  const resolvedUntil = queryUntil ?? envUntil;

  // Chỉ nhận thông tin liên hệ từ biến môi trường để tránh chèn liên kết ngoài ý muốn qua query URL.
  const contact = resolveMaintenanceContact(env.NEXT_PUBLIC_MAINTENANCE_CONTACT);

  if (resolvedUntil) {
    const described = describeScheduledReturn(resolvedUntil.ms, nowMs, {
      timeZone: options?.timeZone,
    });

    const schedule: MaintenanceSchedule = {
      kind: 'scheduled',
      untilIso: resolvedUntil.iso,
      untilMs: resolvedUntil.ms,
      isPast: described.isPast,
      remainingMinutes: described.remainingMinutes,
    };

    return {
      title: DEFAULT_MAINTENANCE_TITLE,
      reason,
      schedule,
      formattedReturnTime: described.formattedReturnTime,
      returnSummary: described.returnSummary,
      returnGuidance: described.returnGuidance,
      commitments: MAINTENANCE_COMMITMENTS,
      contact,
    };
  }

  const schedule: MaintenanceSchedule = {
    kind: 'estimated',
    checkAgainMinutes: DEFAULT_FALLBACK_WINDOW_MINUTES,
  };

  return {
    title: DEFAULT_MAINTENANCE_TITLE,
    reason,
    schedule,
    formattedReturnTime: null,
    returnSummary: `Chưa chốt giờ kết thúc cụ thể; dự kiến hệ thống hoạt động trở lại sau khoảng ${DEFAULT_FALLBACK_WINDOW_MINUTES} phút.`,
    returnGuidance: `Bạn hãy đợi khoảng ${DEFAULT_FALLBACK_WINDOW_MINUTES} phút rồi bấm Kiểm tra lại trạng thái, hoặc mở lại trang chủ sau.`,
    commitments: MAINTENANCE_COMMITMENTS,
    contact,
  };
}
