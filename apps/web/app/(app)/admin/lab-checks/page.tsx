'use client';
import PageTitle from '@/components/PageTitle';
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

/** ADM-031: Automated verification status per lab (pass/fail, step results, last checked). */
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

  // "View report" links point at one lab; the browser looked for it before the rows arrived.
  useEffect(() => {
    if (items.length === 0 || !window.location.hash) return;
    let labId: string;
    try {
      labId = decodeURIComponent(window.location.hash.slice(1));
    } catch {
      // A malformed or truncated link should not stop the report from rendering.
      return;
    }
    document.getElementById(labId)?.scrollIntoView({
      block: 'center',
    });
  }, [items]);

  const summary = summarizeLabChecks(items);
  const filtered = filterLabChecks(items, statusFilter);

  const columns: DataColumn<LabCheckItem>[] = [
    {
      key: 'lab',
      header: 'Lab',
      render: (row) => (
        <div className="lab-check-name" id={row.labId}>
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
      header: 'Các bước kiểm',
      render: (row) => {
        const intended = getStepDisplay(row.steps.intended);
        const negative = getStepDisplay(row.steps.negative);
        return (
          <div className="lab-check-steps">
            <Badge
              label={`Giải đúng cách: ${intended.marker} ${intended.label}`}
              tone={intended.tone}
            />
            <Badge
              label={`Chặn sai cách: ${negative.marker} ${negative.label}`}
              tone={negative.tone}
            />
          </div>
        );
      },
    },
    {
      key: 'lastCheckedAt',
      header: 'Kiểm lần cuối',
      render: (row) =>
        row.lastCheckedAt !== null ? (
          <time dateTime={new Date(row.lastCheckedAt).toISOString()}>
            {formatLastCheckedAt(row.lastCheckedAt, 'vi-VN')}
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
            {row.failedStep && <span className="small muted">Bước lỗi: {row.failedStep}</span>}
            <code>{row.error ?? 'Không có thông tin lỗi chi tiết.'}</code>
          </div>
        );
      },
    },
  ];

  return (
    <section className="lab-checks-page" aria-labelledby="adm-lab-checks-title">
      <div className="page-head">
        <div>
          <PageTitle id="adm-lab-checks-title" className="h-page" text="Kết quả bộ kiểm lab" />
          <p className="muted small">
            {loading && items.length === 0
              ? 'Đang tải kết quả kiểm…'
              : errorMessage
                ? 'Không tải được kết quả kiểm.'
                : `${summary.passed + summary.failed}/${summary.total} lab có kết quả · Kiểm lần cuối: ${formatLastCheckedAt(summary.latestCheckAt, 'vi-VN')}`}
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => void loadHealth()}
          disabled={loading}
          aria-busy={loading}
        >
          {loading ? 'Đang tải lại…' : 'Tải lại'}
        </Button>
      </div>

      {loading && items.length === 0 ? (
        <Skeleton lines={5} />
      ) : errorMessage ? (
        <InlineError
          message={errorMessage}
          onRetry={() => void loadHealth()}
          retryLabel="Tải lại"
        />
      ) : (
        <>
          <div className="grid-4 lab-check-summary" aria-label="Tóm tắt kết quả kiểm">
            <Card>
              <div className="muted">Tổng số lab</div>
              <strong className="lab-check-metric">{summary.total}</strong>
            </Card>
            <Card className="lab-check-card-pass">
              <div className="muted">Đạt</div>
              <strong className="lab-check-metric">{summary.passed}</strong>
            </Card>
            <Card className="lab-check-card-fail">
              <div className="muted">Lỗi</div>
              <strong className="lab-check-metric">{summary.failed}</strong>
            </Card>
            <Card>
              <div className="muted">Chưa kiểm</div>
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
                { value: 'failed', label: `Lỗi (${summary.failed})` },
                { value: 'unknown', label: `Chưa kiểm (${summary.unknown})` },
              ]}
            />
          </div>

          {items.length === 0 ? (
            <EmptyState
              title="Chưa có kết quả kiểm nào"
              description="Chưa ghi nhận lần kiểm tự động nào. Hãy chạy bộ kiểm rồi tải lại."
              actionLabel="Tải lại"
              onAction={() => void loadHealth()}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="Không có lab nào ở trạng thái này"
              description="Không có lab nào khớp bộ lọc. Chọn Tất cả để xem mọi lab."
              actionLabel="Hiện tất cả lab"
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
