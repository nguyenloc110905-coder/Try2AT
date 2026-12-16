'use client';
import { useState } from 'react';
import Badge from '../../../../components/Badge';
import DataTable, { type DataColumn } from '../../../../components/DataTable';
import InlineError from '../../../../components/InlineError';
import Select from '../../../../components/Select';
import Skeleton from '../../../../components/Skeleton';
import TextInput from '../../../../components/TextInput';
import { useApi } from '../../../../lib/use-api';
import {
  filterVerifyRows,
  formatFailingDuration,
  summarizeVerifyRows,
  type VerifyLabRow,
  type VerifyState,
} from '../../../../lib/verify-status';

function fmtTime(iso: string | null): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleString('vi-VN');
}

function checkLabel(ok: boolean | null): string {
  if (ok === true) return 'Đạt';
  if (ok === false) return 'Lỗi';
  return '—';
}

/** VER-040: Trang xem trạng thái bộ kiểm từng lab (xanh, đỏ, hỏng từ lúc nào). */
export default function AdminVerifyStatusPage() {
  const { data, loading, error, reload } = useApi<VerifyLabRow[]>('/admin/verify-status');
  const [statusFilter, setStatusFilter] = useState<'all' | VerifyState>('all');
  const [query, setQuery] = useState('');

  if (loading) return <Skeleton lines={5} />;
  if (error) {
    return (
      <section aria-labelledby="adm-verify-title">
        <h1 id="adm-verify-title" className="h-page">
          Trạng thái bộ kiểm lab
        </h1>
        <InlineError message={error.message} />
        <button type="button" className="btn btn-ghost" onClick={reload}>
          Thử lại
        </button>
      </section>
    );
  }

  const rows = data ?? [];
  const summary = summarizeVerifyRows(rows);
  const filtered = filterVerifyRows(rows, statusFilter, query);

  const columns: DataColumn<VerifyLabRow>[] = [
    { key: 'chap', header: 'Chương', render: (r) => `C${r.chapter}` },
    {
      key: 'lab',
      header: 'Bài lab',
      render: (r) => (
        <div>
          <strong>{r.title}</strong>
          <div className="small muted">
            <code>{r.labId}</code>
          </div>
          {r.status === 'fail' && r.lastError && (
            <div className="small form-err">{r.lastError}</div>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (r) => (
        <Badge
          label={r.status === 'pass' ? 'Xanh' : r.status === 'fail' ? 'Đỏ' : 'Chưa kiểm'}
          tone={r.status === 'pass' ? 'success' : r.status === 'fail' ? 'danger' : 'neutral'}
        />
      ),
    },
    { key: 'intended', header: 'Khai thác', render: (r) => checkLabel(r.intendedOk) },
    { key: 'negative', header: 'Âm tính', render: (r) => checkLabel(r.negativeOk) },
    { key: 'checked', header: 'Kiểm gần nhất', render: (r) => fmtTime(r.lastCheckedAt) },
    {
      key: 'failingSince',
      header: 'Hỏng từ lúc',
      render: (r) =>
        r.status === 'fail' && r.failingSince ? (
          <span>
            {fmtTime(r.failingSince)}{' '}
            <span className="small muted">({formatFailingDuration(r.failingSince)})</span>
          </span>
        ) : (
          '—'
        ),
    },
  ];

  return (
    <section aria-labelledby="adm-verify-title">
      <div className="page-head">
        <h1 id="adm-verify-title" className="h-page">
          Trạng thái bộ kiểm lab
        </h1>
        <button type="button" className="btn btn-ghost" onClick={reload}>
          Tải lại
        </button>
      </div>

      <dl className="stats">
        <div>
          <dt>Tổng số lab</dt>
          <dd>{summary.total}</dd>
        </div>
        <div>
          <dt>Đang xanh</dt>
          <dd>{summary.passed}</dd>
        </div>
        <div>
          <dt>Đang đỏ</dt>
          <dd>{summary.failed}</dd>
        </div>
        <div>
          <dt>Lần chạy gần nhất</dt>
          <dd>{fmtTime(summary.latestRunAt)}</dd>
        </div>
      </dl>

      <div className="filters">
        <TextInput
          id="verify-search"
          label="Tìm bài lab"
          placeholder="Mã lab hoặc tên bài…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select
          id="verify-status"
          label="Trạng thái"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | VerifyState)}
          options={[
            { value: 'all', label: 'Tất cả' },
            { value: 'fail', label: 'Đang đỏ' },
            { value: 'pass', label: 'Đang xanh' },
            { value: 'unknown', label: 'Chưa kiểm' },
          ]}
        />
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        keyOf={(r) => r.labId}
        emptyTitle="Chưa có dữ liệu bộ kiểm"
        emptyDescription="Chưa có kết quả kiểm tra tự động nào phù hợp với bộ lọc hiện tại."
      />
    </section>
  );
}
