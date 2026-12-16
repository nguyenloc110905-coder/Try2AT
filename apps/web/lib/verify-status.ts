export type VerifyState = 'pass' | 'fail' | 'unknown';

export interface VerifyLabRow {
  labId: string;
  title: string;
  chapter: number;
  status: VerifyState;
  intendedOk: boolean | null;
  negativeOk: boolean | null;
  lastCheckedAt: string | null;
  /** Thời điểm lab bắt đầu chuyển sang trạng thái đỏ (ISO timestamp), null nếu đang xanh. */
  failingSince: string | null;
  lastError?: string | null;
}

export interface VerifyStatusSummary {
  total: number;
  passed: number;
  failed: number;
  unknown: number;
  latestRunAt: string | null;
}

export function summarizeVerifyRows(rows: readonly VerifyLabRow[]): VerifyStatusSummary {
  let passed = 0;
  let failed = 0;
  let unknown = 0;
  let latestMs = -1;
  let latestRunAt: string | null = null;

  for (const r of rows) {
    if (r.status === 'pass') passed += 1;
    else if (r.status === 'fail') failed += 1;
    else unknown += 1;

    if (r.lastCheckedAt) {
      const ms = Date.parse(r.lastCheckedAt);
      if (!Number.isNaN(ms) && ms > latestMs) {
        latestMs = ms;
        latestRunAt = r.lastCheckedAt;
      }
    }
  }

  return { total: rows.length, passed, failed, unknown, latestRunAt };
}

export function filterVerifyRows(
  rows: readonly VerifyLabRow[],
  status: 'all' | VerifyState,
  query: string,
): VerifyLabRow[] {
  const q = query.trim().toLowerCase();
  return rows
    .filter((r) => {
      if (status !== 'all' && r.status !== status) return false;
      if (q && !r.labId.toLowerCase().includes(q) && !r.title.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      // Ưu tiên đẩy các lab đang đỏ lên đầu để giảng viên xử lý trước.
      const rank = (s: VerifyState) => (s === 'fail' ? 0 : s === 'unknown' ? 1 : 2);
      const diff = rank(a.status) - rank(b.status);
      if (diff !== 0) return diff;
      if (a.chapter !== b.chapter) return a.chapter - b.chapter;
      return a.labId.localeCompare(b.labId);
    });
}

/** Định dạng khoảng thời gian lab đã bị hỏng tính tới `nowMs` (vd: "45 phút", "3 giờ", "2 ngày"). */
export function formatFailingDuration(
  failingSince: string | null,
  nowMs: number = Date.now(),
): string {
  if (!failingSince) return '—';
  const start = Date.parse(failingSince);
  if (Number.isNaN(start)) return '—';
  const mins = Math.max(0, Math.floor((nowMs - start) / 60_000));
  if (mins < 1) return 'vừa mới';
  if (mins < 60) return `${mins} phút`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ`;
  const days = Math.floor(hours / 24);
  return `${days} ngày`;
}
