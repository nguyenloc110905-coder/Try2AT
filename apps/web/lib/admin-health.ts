export type HealthFailedStep = 'intended' | 'negative' | (string & {});

export interface LabHealthRecord {
  labId: string;
  title?: string;
  ok: boolean;
  failedStep?: HealthFailedStep;
  error?: string;
  failedSince: string | null;
  checkedAt: string | null;
  reportUrl?: string | null;
}

const DEFAULT_REPORT_BASE = '/admin/labs/health';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function parseTimestampMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

function toHealthRecord(raw: unknown, fallbackLabId?: string): LabHealthRecord | null {
  if (!isRecord(raw)) return null;
  const labId =
    readOptionalString(raw.labId) ??
    readOptionalString(raw.id) ??
    readOptionalString(fallbackLabId);
  if (!labId) return null;

  let ok: boolean;
  if (typeof raw.ok === 'boolean') {
    ok = raw.ok;
  } else if (raw.status === 'pass') {
    ok = true;
  } else if (raw.status === 'fail') {
    ok = false;
  } else {
    return null;
  }

  const title = readOptionalString(raw.title);
  const failedStep = readOptionalString(raw.failedStep) ?? readOptionalString(raw.failed);
  const error = readOptionalString(raw.error) ?? readOptionalString(raw.lastError);
  const checkedAt =
    readOptionalString(raw.checkedAt) ??
    readOptionalString(raw.at) ??
    readOptionalString(raw.lastCheckedAt) ??
    null;
  const failedSince =
    readOptionalString(raw.failedSince) ??
    readOptionalString(raw.failingSince) ??
    (ok ? null : checkedAt);
  const reportUrl = readOptionalString(raw.reportUrl) ?? null;

  return {
    labId,
    ...(title !== undefined ? { title } : {}),
    ok,
    ...(failedStep !== undefined ? { failedStep } : {}),
    ...(error !== undefined ? { error } : {}),
    failedSince,
    checkedAt,
    reportUrl,
  };
}

/** Chuẩn hoá phản hồi từ /api/admin/health (hỗ trợ mảng chuẩn lẫn map dạng data/health.json). */
export function normalizeHealthResponse(payload: unknown): LabHealthRecord[] {
  if (Array.isArray(payload)) {
    return payload
      .map((item) => toHealthRecord(item))
      .filter((item): item is LabHealthRecord => item !== null);
  }
  if (!isRecord(payload)) return [];

  if (Array.isArray(payload.labs)) {
    return payload.labs
      .map((item) => toHealthRecord(item))
      .filter((item): item is LabHealthRecord => item !== null);
  }
  if (Array.isArray(payload.items)) {
    return payload.items
      .map((item) => toHealthRecord(item))
      .filter((item): item is LabHealthRecord => item !== null);
  }

  return Object.entries(payload)
    .map(([key, value]) => toHealthRecord(value, key))
    .filter((item): item is LabHealthRecord => item !== null);
}

/** Lọc các lab đang hỏng bộ kiểm và đẩy lab hỏng lâu nhất lên đầu để xử lý trước. */
export function filterFailingLabs(records: readonly LabHealthRecord[]): LabHealthRecord[] {
  return records
    .filter((record) => !record.ok)
    .sort((a, b) => {
      const aMs = parseTimestampMs(a.failedSince) ?? parseTimestampMs(a.checkedAt);
      const bMs = parseTimestampMs(b.failedSince) ?? parseTimestampMs(b.checkedAt);
      if (aMs !== null && bMs !== null && aMs !== bMs) return aMs - bMs;
      if (aMs !== null && bMs === null) return -1;
      if (aMs === null && bMs !== null) return 1;
      return a.labId.localeCompare(b.labId);
    });
}

/** Tính khoảng thời gian tương đối bằng tiếng Việt đủ đơn vị (phút, giờ, ngày). */
export function formatRelativeDuration(
  iso: string | null | undefined,
  nowMs: number = Date.now(),
): string {
  const startMs = parseTimestampMs(iso);
  if (startMs === null) return 'chưa rõ thời lượng';

  const mins = Math.max(0, Math.floor((nowMs - startMs) / 60_000));
  if (mins < 1) return 'vừa mới';
  if (mins < 60) return `${mins} phút trước`;

  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;

  const days = Math.floor(hours / 24);
  return `${days} ngày trước`;
}

/** Hiển thị thời điểm hỏng theo giờ địa phương kèm khoảng thời gian đã hỏng bằng tiếng Việt. */
export function formatFailedDuration(
  failedSince: string | null | undefined,
  nowMs: number = Date.now(),
): string {
  const startMs = parseTimestampMs(failedSince);
  if (startMs === null) return 'Chưa rõ thời điểm';

  const localTime = new Date(startMs).toLocaleString('vi-VN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const relative = formatRelativeDuration(failedSince, nowMs);
  return `${localTime} (${relative})`;
}

/** Tạo liên kết báo cáo an toàn: chỉ chấp nhận đường dẫn nội bộ hoặc https, chống javascript:. */
export function buildHealthReportUrl(labId: string, rawUrl?: string | null): string {
  const safeId = labId.trim();
  const fallback = safeId
    ? `${DEFAULT_REPORT_BASE}#${encodeURIComponent(safeId)}`
    : DEFAULT_REPORT_BASE;

  if (!rawUrl) return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed || hasControlChar(trimmed)) return fallback;

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    // URL sai cú pháp hoặc không có scheme hợp lệ sẽ rơi về liên kết báo cáo nội bộ mặc định.
    return fallback;
  }
}

export function isExternalUrl(url: string): boolean {
  return url.startsWith('https://');
}

export function formatFailedStep(step?: string | null): string | null {
  const trimmed = readOptionalString(step);
  if (!trimmed) return null;
  if (trimmed === 'intended') return 'Bước intended';
  if (trimmed === 'negative') return 'Bước negative';
  return `Bước ${trimmed}`;
}

export function summarizeHealthError(error?: string | null, maxLength = 140): string | null {
  const trimmed = readOptionalString(error);
  if (!trimmed) return null;
  const compact = trimmed.replace(/\s+/g, ' ');
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}
