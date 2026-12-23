'use client';
import Link from 'next/link';
import Badge from './Badge';
import EmptyState from './EmptyState';
import InlineError from './InlineError';
import Skeleton from './Skeleton';
import {
  buildHealthReportUrl,
  filterFailingLabs,
  formatFailedDuration,
  formatFailedStep,
  isExternalUrl,
  normalizeHealthResponse,
  summarizeHealthError,
} from '../lib/admin-health';
import type { ApiError } from '../lib/api';
import { useApi } from '../lib/use-api';

function buildHealthErrorMessage(error: ApiError): string {
  if (error.status === 404) {
    return 'Could not load failing lab checks. The lab health check endpoint is not available yet. Try reloading later.';
  }
  if (error.status === 0) {
    return 'Unable to reach the server to fetch lab health checks. Your network connection may be interrupted. Check your connection and click Retry.';
  }
  return 'Could not load failing lab checks. The server returned an unexpected response. Try again in a moment.';
}

/** The overview shows the first few; the full list has its own page. */
const MAX_ROWS = 8;

/** ADM-003: List of labs currently failing automated verification checks with timestamps and report links. */
export default function FailingLabsList() {
  const { data, loading, error, reload } = useApi<unknown>('/admin/health');

  if (loading) {
    return (
      <section className="panel" aria-labelledby="adm-failing-labs-title">
        <h2 id="adm-failing-labs-title" className="h-panel">
          Failing Lab Checks
        </h2>
        <Skeleton lines={3} />
      </section>
    );
  }

  if (error) {
    return (
      <section className="panel" aria-labelledby="adm-failing-labs-title">
        <h2 id="adm-failing-labs-title" className="h-panel">
          Failing Lab Checks
        </h2>
        <InlineError
          message={buildHealthErrorMessage(error)}
          onRetry={() => void reload()}
          retryLabel="Retry"
        />
      </section>
    );
  }

  const failingLabs = filterFailingLabs(normalizeHealthResponse(data));

  return (
    <section className="panel" aria-labelledby="adm-failing-labs-title">
      <div className="row between" style={{ marginTop: 0, marginBottom: 14 }}>
        <h2 id="adm-failing-labs-title" className="h-panel" style={{ marginBottom: 0 }}>
          Failing Lab Checks
        </h2>
        {failingLabs.length > 0 ? (
          <Badge label={`${failingLabs.length} failing`} tone="danger" />
        ) : (
          <Badge label="All healthy" tone="success" />
        )}
      </div>

      {failingLabs.length === 0 ? (
        <EmptyState
          title="No labs failing verification checks"
          description="All checked labs pass automated verification. This list updates automatically on the next run."
        />
      ) : (
        <ul className="labs">
          {failingLabs.slice(0, MAX_ROWS).map((lab) => {
            const reportHref = buildHealthReportUrl(lab.labId, lab.reportUrl);
            const failedSinceText = formatFailedDuration(lab.failedSince ?? lab.checkedAt);
            const stepLabel = formatFailedStep(lab.failedStep);
            const errorSummary = summarizeHealthError(lab.error);

            return (
              <li key={lab.labId} className="lab-row">
                <div>
                  <div className="row" style={{ alignItems: 'center' }}>
                    <strong>{lab.title ?? lab.labId}</strong>
                    <Badge label="Failed" tone="danger" />
                    {stepLabel && <Badge label={stepLabel} tone="warning" />}
                  </div>
                  <div className="small muted">
                    <code>{lab.labId}</code> · Failing since: {failedSinceText}
                  </div>
                  {errorSummary && <p className="small form-err">{errorSummary}</p>}
                </div>

                {isExternalUrl(reportHref) ? (
                  <a
                    href={reportHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link-arrow"
                  >
                    View report →
                  </a>
                ) : (
                  <Link href={reportHref} className="link-arrow">
                    View report →
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {failingLabs.length > MAX_ROWS && (
        <p style={{ margin: '14px 0 0' }}>
          <Link href="/admin/lab-checks" className="link-arrow">
            See all {failingLabs.length} failing labs →
          </Link>
        </p>
      )}
    </section>
  );
}
