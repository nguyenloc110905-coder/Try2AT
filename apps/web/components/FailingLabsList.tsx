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
    return 'Không tải được danh sách lab lỗi. Dịch vụ kiểm tra chưa sẵn sàng, hãy thử lại sau.';
  }
  if (error.status === 0) {
    return 'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi bấm Thử lại.';
  }
  return 'Không tải được danh sách lab lỗi. Máy chủ trả về kết quả lạ, hãy thử lại sau.';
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
          Lab có bộ kiểm lỗi
        </h2>
        <Skeleton lines={3} />
      </section>
    );
  }

  if (error) {
    return (
      <section className="panel" aria-labelledby="adm-failing-labs-title">
        <h2 id="adm-failing-labs-title" className="h-panel">
          Lab có bộ kiểm lỗi
        </h2>
        <InlineError
          message={buildHealthErrorMessage(error)}
          onRetry={() => void reload()}
          retryLabel="Thử lại"
        />
      </section>
    );
  }

  const failingLabs = filterFailingLabs(normalizeHealthResponse(data));

  return (
    <section className="panel" aria-labelledby="adm-failing-labs-title">
      <div className="row between" style={{ marginTop: 0, marginBottom: 14 }}>
        <h2 id="adm-failing-labs-title" className="h-panel" style={{ marginBottom: 0 }}>
          Lab có bộ kiểm lỗi
        </h2>
        {failingLabs.length > 0 ? (
          <Badge label={`${failingLabs.length} lỗi`} tone="danger" />
        ) : (
          <Badge label="Tất cả đều đạt" tone="success" />
        )}
      </div>

      {failingLabs.length === 0 ? (
        <EmptyState
          title="Không có lab nào lỗi"
          description="Mọi lab đã kiểm đều đạt. Danh sách tự cập nhật ở lần kiểm sau."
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
                    <Badge label="Lỗi" tone="danger" />
                    {stepLabel && <Badge label={stepLabel} tone="warning" />}
                  </div>
                  <div className="small muted">
                    <code>{lab.labId}</code> · Lỗi từ: {failedSinceText}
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
                    Xem chi tiết →
                  </a>
                ) : (
                  <Link href={reportHref} className="link-arrow">
                    Xem chi tiết →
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
            Xem tất cả {failingLabs.length} lab lỗi →
          </Link>
        </p>
      )}
    </section>
  );
}
