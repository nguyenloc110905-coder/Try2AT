'use client';
import Badge from '../../../components/Badge';
import Countdown from '../../../components/Countdown';
import EmptyState from '../../../components/EmptyState';
import InlineError from '../../../components/InlineError';
import ProgressBar from '../../../components/ProgressBar';
import Skeleton from '../../../components/Skeleton';

/** DSN-054: Trang nội bộ trưng bày các component dùng chung. */
export default function DesignSystemPage() {
  const demoTarget = Date.now() + 15 * 60_000;
  return (
    <section aria-labelledby="ds-title">
      <h1 id="ds-title" className="h-page">
        Design System
      </h1>
      <div className="stack">
        <div className="row">
          <Badge label="Mặc định" />
          <Badge label="Thành công" tone="success" />
          <Badge label="Cảnh báo" tone="warning" />
          <Countdown targetMs={demoTarget} />
        </div>
        <ProgressBar value={3} max={5} label="Tiến độ mẫu 3/5" />
        <Skeleton lines={2} />
        <InlineError message="Không tải được dữ liệu mẫu vì máy chủ chưa phản hồi. Nhấn Thử lại sau ít phút." />
        <EmptyState title="Trạng thái rỗng mẫu" description="Mô tả ngắn gọn." />
      </div>
    </section>
  );
}
