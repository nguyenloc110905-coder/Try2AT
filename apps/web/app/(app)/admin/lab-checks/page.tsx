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
    document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView({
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
      header: 'Status',
      render: (row) => {
        const display = getHealthDisplay(row.status);
        return <Badge label={`${display.marker} ${display.label}`} tone={display.tone} />;
      },
    },
    {
      key: 'steps',
      header: 'Checks',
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
      header: 'Last Checked',
      render: (row) =>
        row.lastCheckedAt !== null ? (
          <time dateTime={new Date(row.lastCheckedAt).toISOString()}>
            {formatLastCheckedAt(row.lastCheckedAt, 'en-US')}
          </time>
        ) : (
          <span className="muted">Not checked</span>
        ),
    },
    {
      key: 'duration',
      header: 'Duration',
      render: (row) => <span className="mono">{formatDurationMs(row.durationMs)}</span>,
    },
    {
      key: 'error',
      header: 'Error Details',
      render: (row) => {
        if (row.status !== 'failed') return <span className="muted">—</span>;
        return (
          <div className="lab-check-error">
            {row.failedStep && <span className="small muted">Failed step: {row.failedStep}</span>}
            <code>{row.error ?? 'No detailed error message recorded.'}</code>
          </div>
        );
      },
    },
  ];

  return (
    <section className="lab-checks-page" aria-labelledby="adm-lab-checks-title">
      <div className="page-head">
        <div>
          <PageTitle
            id="adm-lab-checks-title"
            className="h-page"
            text="Lab Verification Health Checks"
          />
          <p className="muted small">
            Last checked: {formatLastCheckedAt(summary.latestCheckAt, 'en-US')}
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => void loadHealth()}
          disabled={loading}
          aria-busy={loading}
        >
          {loading ? 'Refreshing status…' : 'Refresh status'}
        </Button>
      </div>

      {loading && items.length === 0 ? (
        <Skeleton lines={5} />
      ) : errorMessage ? (
        <InlineError
          message={errorMessage}
          onRetry={() => void loadHealth()}
          retryLabel="Refresh status"
        />
      ) : (
        <>
          <div className="grid-4 lab-check-summary" aria-label="Verification status summary">
            <Card>
              <div className="muted">Total Labs</div>
              <strong className="lab-check-metric">{summary.total}</strong>
            </Card>
            <Card className="lab-check-card-pass">
              <div className="muted">Passing</div>
              <strong className="lab-check-metric">{summary.passed}</strong>
            </Card>
            <Card className="lab-check-card-fail">
              <div className="muted">Failing</div>
              <strong className="lab-check-metric">{summary.failed}</strong>
            </Card>
            <Card>
              <div className="muted">Unchecked</div>
              <strong className="lab-check-metric">{summary.unknown}</strong>
            </Card>
          </div>

          <div className="filters">
            <Select
              id="lab-check-status-filter"
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as LabCheckFilter)}
              options={[
                { value: 'all', label: `All (${summary.total})` },
                { value: 'passed', label: `Passing (${summary.passed})` },
                { value: 'failed', label: `Failing (${summary.failed})` },
                { value: 'unknown', label: `Unchecked (${summary.unknown})` },
              ]}
            />
          </div>

          {items.length === 0 ? (
            <EmptyState
              title="No verification check results yet"
              description="No automated verification runs have been recorded yet. Run the lab verifier and refresh to view per-lab health."
              actionLabel="Refresh status"
              onAction={() => void loadHealth()}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No labs match the selected status"
              description="No labs match the active filter. Switch back to All to view every lab."
              actionLabel="Show all labs"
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
