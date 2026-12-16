import type { BadgeTone } from '../components/Badge';

export type LabCheckHealth = 'passed' | 'failed' | 'unknown';
export type LabCheckFilter = 'all' | 'passed' | 'failed' | 'unknown';
export type LabStepName = 'intended' | 'negative';
export type LabStepStatus = 'passed' | 'failed' | 'skipped' | 'unknown';

export interface LabCheckSteps {
  intended: LabStepStatus;
  negative: LabStepStatus;
}

export interface LabCheckItem {
  labId: string;
  title: string;
  chapter?: number;
  status: LabCheckHealth;
  lastCheckedAt: number | null;
  durationMs: number | null;
  steps: LabCheckSteps;
  failedStep: LabStepName | null;
  error: string | null;
}

export interface LabCheckSummary {
  total: number;
  passed: number;
  failed: number;
  unknown: number;
  latestCheckAt: number | null;
}

export interface LabCheckBadgeDisplay {
  label: string;
  marker: string;
  tone: BadgeTone;
}

export interface LabCheckApiErrorInfo {
  status?: number;
  message?: string;
}

const PASSED_TOKENS = new Set(['passed', 'pass', 'ok', 'green', 'healthy']);
const FAILED_TOKENS = new Set(['failed', 'fail', 'error', 'red', 'unhealthy']);
const SKIPPED_TOKENS = new Set(['skipped', 'skip', 'not_run']);
const STATUS_SORT_ORDER: Record<LabCheckHealth, number> = {
  failed: 0,
  unknown: 1,
  passed: 2,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

function parseTimestampMs(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value;
  }
  const text = readNonEmptyString(value);
  if (!text) return null;
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? null : parsed;
}

function parseStepName(value: unknown): LabStepName | null {
  const text = readNonEmptyString(value)?.toLowerCase();
  if (text === 'intended' || text === 'negative') return text;
  return null;
}

function parseHealthStatus(raw: Record<string, unknown>): LabCheckHealth {
  if (typeof raw.ok === 'boolean') return raw.ok ? 'passed' : 'failed';
  if (typeof raw.healthy === 'boolean') return raw.healthy ? 'passed' : 'failed';
  const statusText = readNonEmptyString(raw.status)?.toLowerCase();
  if (statusText) {
    if (PASSED_TOKENS.has(statusText)) return 'passed';
    if (FAILED_TOKENS.has(statusText)) return 'failed';
  }
  return 'unknown';
}

function parseSingleStepStatus(value: unknown): LabStepStatus | null {
  if (typeof value === 'boolean') return value ? 'passed' : 'failed';
  const text = readNonEmptyString(value)?.toLowerCase();
  if (text) {
    if (PASSED_TOKENS.has(text)) return 'passed';
    if (FAILED_TOKENS.has(text)) return 'failed';
    if (SKIPPED_TOKENS.has(text)) return 'skipped';
    return 'unknown';
  }
  if (isRecord(value)) {
    if (typeof value.ok === 'boolean') return value.ok ? 'passed' : 'failed';
    const nested = readNonEmptyString(value.status)?.toLowerCase();
    if (nested) {
      if (PASSED_TOKENS.has(nested)) return 'passed';
      if (FAILED_TOKENS.has(nested)) return 'failed';
      if (SKIPPED_TOKENS.has(nested)) return 'skipped';
    }
  }
  return null;
}

function readStepError(stepsRaw: unknown, stepName: LabStepName): string | null {
  if (!isRecord(stepsRaw)) return null;
  const entry = stepsRaw[stepName];
  if (!isRecord(entry)) return null;
  return readNonEmptyString(entry.error) ?? readNonEmptyString(entry.message);
}

function deriveSteps(
  status: LabCheckHealth,
  failedStep: LabStepName | null,
  stepsRaw: unknown,
): { steps: LabCheckSteps; failedStep: LabStepName | null } {
  const explicitIntended = isRecord(stepsRaw) ? parseSingleStepStatus(stepsRaw.intended) : null;
  const explicitNegative = isRecord(stepsRaw) ? parseSingleStepStatus(stepsRaw.negative) : null;

  let defaultIntended: LabStepStatus = 'unknown';
  let defaultNegative: LabStepStatus = 'unknown';

  if (status === 'passed') {
    defaultIntended = 'passed';
    defaultNegative = 'passed';
  } else if (status === 'failed') {
    if (failedStep === 'intended') {
      defaultIntended = 'failed';
      defaultNegative = 'skipped';
    } else if (failedStep === 'negative') {
      defaultIntended = 'passed';
      defaultNegative = 'failed';
    }
  }

  const steps: LabCheckSteps = {
    intended: explicitIntended ?? defaultIntended,
    negative: explicitNegative ?? defaultNegative,
  };

  let resolvedFailedStep = failedStep;
  if (!resolvedFailedStep) {
    if (steps.intended === 'failed') resolvedFailedStep = 'intended';
    else if (steps.negative === 'failed') resolvedFailedStep = 'negative';
  }

  return { steps, failedStep: resolvedFailedStep };
}

function normalizeEntry(raw: Record<string, unknown>, fallbackId?: string): LabCheckItem | null {
  const labId = readNonEmptyString(raw.labId) ?? readNonEmptyString(raw.id) ?? fallbackId ?? null;
  if (!labId) return null;

  const title = readNonEmptyString(raw.title) ?? labId;
  const chapter = readFiniteNumber(raw.chapter) ?? undefined;
  const status = parseHealthStatus(raw);
  const lastCheckedAt =
    parseTimestampMs(raw.at) ??
    parseTimestampMs(raw.lastCheckAt) ??
    parseTimestampMs(raw.checkedAt) ??
    parseTimestampMs(raw.updatedAt) ??
    parseTimestampMs(raw.ts);

  const rawDuration = readFiniteNumber(raw.ms) ?? readFiniteNumber(raw.durationMs);
  const durationMs = rawDuration !== null && rawDuration >= 0 ? Math.round(rawDuration) : null;

  const explicitFailedStep = parseStepName(raw.failed) ?? parseStepName(raw.failedStep);
  const { steps, failedStep } = deriveSteps(status, explicitFailedStep, raw.steps);

  const error =
    readNonEmptyString(raw.error) ??
    readNonEmptyString(raw.reason) ??
    readNonEmptyString(raw.message) ??
    (failedStep ? readStepError(raw.steps, failedStep) : null);

  return {
    labId,
    title,
    ...(chapter !== undefined ? { chapter } : {}),
    status,
    lastCheckedAt,
    durationMs,
    steps,
    failedStep,
    error,
  };
}

function unwrapPayload(payload: unknown): unknown {
  if (!isRecord(payload)) return payload;
  if (isRecord(payload.data)) {
    return unwrapPayload(payload.data);
  }
  for (const key of ['items', 'labs', 'checks', 'results', 'health'] as const) {
    if (key in payload && payload[key] !== undefined) {
      return payload[key];
    }
  }
  return payload;
}

/** Chuẩn hoá dữ liệu từ `/api/admin/health` hoặc `/api/admin/labs/health` sang danh sách thống nhất. */
export function normalizeLabChecks(payload: unknown): LabCheckItem[] {
  const source = unwrapPayload(payload);
  const items: LabCheckItem[] = [];

  if (Array.isArray(source)) {
    for (const entry of source) {
      if (!isRecord(entry)) continue;
      const item = normalizeEntry(entry);
      if (item) items.push(item);
    }
  } else if (isRecord(source)) {
    for (const [key, value] of Object.entries(source)) {
      if (!isRecord(value)) continue;
      const item = normalizeEntry(value, key.trim() || undefined);
      if (item) items.push(item);
    }
  }

  return items.sort(
    (a, b) =>
      STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status] ||
      (a.chapter ?? Number.MAX_SAFE_INTEGER) - (b.chapter ?? Number.MAX_SAFE_INTEGER) ||
      a.labId.localeCompare(b.labId),
  );
}

/** Lọc danh sách kết quả kiểm theo trạng thái. */
export function filterLabChecks(
  items: ReadonlyArray<LabCheckItem>,
  filter: LabCheckFilter,
): LabCheckItem[] {
  if (filter === 'all') return [...items];
  return items.filter((item) => item.status === filter);
}

/** Tính tổng quan số lab xanh / đỏ / chưa kiểm và mốc kiểm gần nhất. */
export function summarizeLabChecks(items: ReadonlyArray<LabCheckItem>): LabCheckSummary {
  let passed = 0;
  let failed = 0;
  let unknown = 0;
  let latestCheckAt: number | null = null;

  for (const item of items) {
    if (item.status === 'passed') passed += 1;
    else if (item.status === 'failed') failed += 1;
    else unknown += 1;

    if (
      item.lastCheckedAt !== null &&
      (latestCheckAt === null || item.lastCheckedAt > latestCheckAt)
    ) {
      latestCheckAt = item.lastCheckedAt;
    }
  }

  return {
    total: items.length,
    passed,
    failed,
    unknown,
    latestCheckAt,
  };
}

/** Định dạng thời điểm lần kiểm gần nhất theo giờ địa phương của người xem. */
export function formatLastCheckedAt(
  ts: number | null,
  locale = 'vi-VN',
  timeZone?: string,
): string {
  if (ts === null || !Number.isFinite(ts)) return 'Chưa kiểm';
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'short',
    timeStyle: 'medium',
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(ts));
}

/** Định dạng thời lượng chạy bộ kiểm theo đơn vị ms. */
export function formatDurationMs(durationMs: number | null): string {
  if (durationMs === null || !Number.isFinite(durationMs) || durationMs < 0) return '—';
  return `${Math.round(durationMs)} ms`;
}

/** Trả về chữ, ký hiệu và màu hiển thị cho trạng thái tổng thể của bộ kiểm. */
export function getHealthDisplay(status: LabCheckHealth): LabCheckBadgeDisplay {
  switch (status) {
    case 'passed':
      return { label: 'Đạt', marker: '✓', tone: 'success' };
    case 'failed':
      return { label: 'Hỏng', marker: '✕', tone: 'danger' };
    case 'unknown':
      return { label: 'Chưa kiểm', marker: '○', tone: 'neutral' };
  }
}

/** Trả về chữ, ký hiệu và màu hiển thị cho từng bước `intended` / `negative`. */
export function getStepDisplay(status: LabStepStatus): LabCheckBadgeDisplay {
  switch (status) {
    case 'passed':
      return { label: 'Đạt', marker: '✓', tone: 'success' };
    case 'failed':
      return { label: 'Hỏng', marker: '✕', tone: 'danger' };
    case 'skipped':
      return { label: 'Bỏ qua', marker: '—', tone: 'neutral' };
    case 'unknown':
      return { label: 'Chưa kiểm', marker: '○', tone: 'neutral' };
  }
}

/**
 * Tạo thông báo lỗi 3 phần theo CONVENTIONS.md §7.3 (chuyện gì xảy ra, vì sao, làm gì tiếp).
 * Không đổ lỗi cho người dùng và không dùng dấu chấm than.
 */
export function formatLabCheckError(error: LabCheckApiErrorInfo): string {
  if (error.status === 404) {
    return 'Không tải được trạng thái bộ kiểm lab. Dịch vụ kiểm tra (/api/admin/health) chưa sẵn sàng trên máy chủ hiện tại. Chạy bộ kiểm cục bộ hoặc thử tải lại sau khi cổng cập nhật.';
  }
  if (error.status === 403) {
    return 'Không xem được trạng thái bộ kiểm lab. Tài khoản hiện tại không có quyền giảng viên cho khu vực này. Đăng nhập bằng tài khoản giảng viên hoặc quay lại trang chủ.';
  }
  if (error.status === 0) {
    return 'Không kết nối được tới máy chủ để lấy trạng thái bộ kiểm lab. Kết nối mạng bị gián đoạn hoặc dịch vụ tạm dừng. Kiểm tra lại kết nối và bấm tải lại.';
  }
  return 'Không tải được trạng thái bộ kiểm lab. Máy chủ gặp sự cố khi đọc kết quả kiểm gần nhất. Thử tải lại sau vài phút hoặc kiểm tra nhật ký hệ thống.';
}
