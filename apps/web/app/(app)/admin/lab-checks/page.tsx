'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import Badge from '../../../../components/Badge';
import Button from '../../../../components/Button';
import Card from '../../../../components/Card';
import DataTable, { type DataColumn } from '../../../../components/DataTable';
import EmptyState from '../../../../components/EmptyState';
import InlineError from '../../../../components/InlineError';
import Select from '../../../../components/Select';
import Skeleton from '../../../../components/Skeleton';
import { ApiError, api } from '../../../../lib/api';
import {
  type LabCheckFilter,
  type LabCheckItem,
  filterLabChecks,
  formatDurationMs,
  formatLabCheckError,
  formatLastCheckedAt,
  getHealthDisplay,
  getStepDisplay,
  normalizeLabChecks,
  summarizeLabChecks,
} from '../../../../lib/lab-check-status';
import './lab-checks.css';

async function fetchLabHealthPayload(): Promise<unknown> {
  try {
    return await api<unknown>('/admin/health');
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return await api<unknown>('/admin/labs/health');
    }
    throw err;
  }
}

/** ADM-031: Trang xem trạng thái bộ kiểm từng lab (xanh/đỏ, bước kiểm, lần kiểm gần nhất). */
export default function AdminLabChecksPage() {
  const router = useRouter();
  const [items, setItems] = useState<LabCheckItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<LabCheckFilter>('all');

  const loadHealth = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await fetchLabHealthPayload();
      setItems(normalizeLabChecks(payload));
      setErrorMessage(null);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          router.replace('/login');
          return;
        }
        setErrorMessage(formatLabCheckError({ status: err.status, message: err.message }));
      } else {
        setErrorMessage(formatLabCheckError({}));
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const summary = summarizeLabChecks(items);
  const filtered = filterLabChecks(items, statusFilter);

  const columns: DataColumn<LabCheckItem>[] = [
    {
      key: 'lab',
      header: 'Lab',
      render: (row) => (
        <div className="lab-check-name">
          <span>
            {row.chapter !== undefined ? `C${row.chapter} · ` : ''}
            {row.title}
          </span>
          {row.title !== row.labId && <code className="muted small">{row.labId}</code>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (row) => {
        const display = getHealthDisplay(row.status);
        return <Badge label={`${display.marker} ${display.label}`} tone={display.tone} />;
      },
    },
    {
      key: 'steps',
      header: 'Bước kiểm',
      render: (row) => {
        const intended = getStepDisplay(row.steps.intended);
        const negative = getStepDisplay(row.steps.negative);
        return (
          <div className="lab-check-steps">
            <Badge label={`intended: ${intended.marker} ${intended.label}`} tone={intended.tone} />
            <Badge label={`negative: ${negative.marker} ${negative.label}`} tone={negative.tone} />
          </div>
        );
      },
    },
    {
      key: 'lastCheckedAt',
      header: 'Lần kiểm gần nhất',
      render: (row) =>
        row.lastCheckedAt !== null ? (
          <time dateTime={new Date(row.lastCheckedAt).toISOString()}>
            {formatLastCheckedAt(row.lastCheckedAt)}
          </time>
        ) : (
          <span className="muted">Chưa kiểm</span>
        ),
    },
    {
      key: 'duration',
      header: 'Thời gian chạy',
      render: (row) => <span className="mono">{formatDurationMs(row.durationMs)}</span>,
    },
    {
      key: 'error',
      header: 'Chi tiết lỗi',
      render: (row) => {
        if (row.status !== 'failed') return <span className="muted">—</span>;
        return (
          <div className="lab-check-error">
            {row.failedStep && <span className="small muted">Bước hỏng: {row.failedStep}</span>}
            <code>{row.error ?? 'Không có thông báo lỗi chi tiết.'}</code>
          </div>
        );
      },
    },
  ];

  return (
    <section className="lab-checks-page" aria-labelledby="adm-lab-checks-title">
      <div className="page-head">
        <div>
          <h1 id="adm-lab-checks-title" className="h-page">
            Trạng thái bộ kiểm từng lab
          </h1>
          <p className="muted small">
            Lần kiểm gần nhất: {formatLastCheckedAt(summary.latestCheckAt)}
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => void loadHealth()}
          disabled={loading}
          aria-busy={loading}
        >
          {loading ? 'Đang tải trạng thái…' : 'Tải lại trạng thái'}
        </Button>
      </div>

      {loading && items.length === 0 ? (
        <Skeleton lines={5} />
      ) : errorMessage ? (
        <InlineError
          message={errorMessage}
          onRetry={() => void loadHealth()}
          retryLabel="Tải lại trạng thái"
        />
      ) : (
        <>
          <div className="grid-4 lab-check-summary" aria-label="Tổng quan trạng thái bộ kiểm">
            <Card>
              <div className="muted">Tổng số lab</div>
              <strong className="lab-check-metric">{summary.total}</strong>
            </Card>
            <Card className="lab-check-card-pass">
              <div className="muted">Đạt (xanh)</div>
              <strong className="lab-check-metric">{summary.passed}</strong>
            </Card>
            <Card className="lab-check-card-fail">
              <div className="muted">Hỏng (đỏ)</div>
              <strong className="lab-check-metric">{summary.failed}</strong>
            </Card>
            <Card>
              <div className="muted">Chưa kiểm (xám)</div>
              <strong className="lab-check-metric">{summary.unknown}</strong>
            </Card>
          </div>

          <div className="filters">
            <Select
              id="lab-check-status-filter"
              label="Trạng thái"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as LabCheckFilter)}
              options={[
                { value: 'all', label: `Tất cả (${summary.total})` },
                { value: 'passed', label: `Đạt (${summary.passed})` },
                { value: 'failed', label: `Hỏng (${summary.failed})` },
                { value: 'unknown', label: `Chưa kiểm (${summary.unknown})` },
              ]}
            />
          </div>

          {items.length === 0 ? (
            <EmptyState
              title="Chưa có kết quả bộ kiểm lab"
              description="Hệ thống chưa ghi nhận lần chạy bộ kiểm nào. Chạy bộ kiểm tự động rồi bấm tải lại để xem trạng thái từng lab."
              actionLabel="Tải lại trạng thái"
              onAction={() => void loadHealth()}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="Không có lab ở trạng thái đã chọn"
              description="Chưa có lab nào khớp bộ lọc trạng thái hiện tại. Chuyển về Tất cả để xem toàn bộ danh sách."
              actionLabel="Xem tất cả lab"
              onAction={() => setStatusFilter('all')}
            />
          ) : (
            <DataTable columns={columns} rows={filtered} keyOf={(row) => row.labId} />
          )}
        </>
      )}
    </section>
  );
}
