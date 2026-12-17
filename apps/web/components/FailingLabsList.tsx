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
    return 'Chưa tải được danh sách lab đang hỏng bộ kiểm. Máy chủ chưa mở nguồn dữ liệu kiểm tra sức khỏe lab. Kiểm tra lại sau hoặc tải lại trang.';
  }
  if (error.status === 0) {
    return 'Không kết nối được tới máy chủ để lấy trạng thái bộ kiểm lab. Kết nối mạng có thể bị gián đoạn. Kiểm tra mạng rồi bấm Tải lại.';
  }
  return 'Không tải được danh sách lab đang hỏng bộ kiểm. Máy chủ trả về phản hồi không hợp lệ. Thử tải lại sau ít phút.';
}

/** ADM-003: Danh sách các lab đang hỏng bộ kiểm, kèm thời điểm hỏng và liên kết báo cáo. */
export default function FailingLabsList() {
  const { data, loading, error, reload } = useApi<unknown>('/admin/health');

  if (loading) {
    return (
      <section className="panel" aria-labelledby="adm-failing-labs-title">
        <h2 id="adm-failing-labs-title" className="h-panel">
          Lab đang hỏng bộ kiểm
        </h2>
        <Skeleton lines={3} />
      </section>
    );
  }

  if (error) {
    return (
      <section className="panel" aria-labelledby="adm-failing-labs-title">
        <h2 id="adm-failing-labs-title" className="h-panel">
          Lab đang hỏng bộ kiểm
        </h2>
        <InlineError
          message={buildHealthErrorMessage(error)}
          onRetry={() => void reload()}
          retryLabel="Tải lại"
        />
      </section>
    );
  }

  const failingLabs = filterFailingLabs(normalizeHealthResponse(data));

  return (
    <section className="panel" aria-labelledby="adm-failing-labs-title">
      <div className="row between" style={{ marginTop: 0, marginBottom: 14 }}>
        <h2 id="adm-failing-labs-title" className="h-panel" style={{ marginBottom: 0 }}>
          Lab đang hỏng bộ kiểm
        </h2>
        {failingLabs.length > 0 ? (
          <Badge label={`${failingLabs.length} lab hỏng`} tone="danger" />
        ) : (
          <Badge label="Tất cả ổn định" tone="success" />
        )}
      </div>

      {failingLabs.length === 0 ? (
        <EmptyState
          title="Không có lab nào đang hỏng bộ kiểm"
          description="Tất cả lab đã kiểm đều đạt bộ kiểm tự động. Danh sách sẽ tự cập nhật khi có lần kiểm mới."
        />
      ) : (
        <ul className="labs">
          {failingLabs.map((lab) => {
            const reportHref = buildHealthReportUrl(lab.labId, lab.reportUrl);
            const failedSinceText = formatFailedDuration(lab.failedSince ?? lab.checkedAt);
            const stepLabel = formatFailedStep(lab.failedStep);
            const errorSummary = summarizeHealthError(lab.error);

            return (
              <li key={lab.labId} className="lab-row">
                <div>
                  <div className="row" style={{ alignItems: 'center' }}>
                    <strong>{lab.title ?? lab.labId}</strong>
                    <Badge label="Hỏng bộ kiểm" tone="danger" />
                    {stepLabel && <Badge label={stepLabel} tone="warning" />}
                  </div>
                  <div className="small muted">
                    <code>{lab.labId}</code> · Hỏng từ: {failedSinceText}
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
                    Xem báo cáo →
                  </a>
                ) : (
                  <Link href={reportHref} className="link-arrow">
                    Xem báo cáo →
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
