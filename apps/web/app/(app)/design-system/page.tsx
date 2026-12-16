'use client';
import { useState } from 'react';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Countdown from '../../../components/Countdown';
import EmptyState from '../../../components/EmptyState';
import InlineError from '../../../components/InlineError';
import ProgressBar from '../../../components/ProgressBar';
import Skeleton from '../../../components/Skeleton';

/** DSN-054 / DSN-055: Trang nội bộ trưng bày component có nút đổi chế độ sáng/tối ngay trên trang. */
export default function DesignSystemPage() {
  const [demoTarget] = useState(() => Date.now() + 15 * 60_000);
  const [previewTheme, setPreviewTheme] = useState<'dark' | 'light'>('dark');

  function toggleTheme(next: 'dark' | 'light') {
    setPreviewTheme(next);
    document.documentElement.dataset.theme = next;
    document.documentElement.style.colorScheme = next;
  }

  return (
    <section
      aria-labelledby="ds-title"
      data-theme={previewTheme}
      className="panel stack ds-preview"
    >
      <div className="page-head">
        <h1 id="ds-title" className="h-page">
          Design System
        </h1>
        <div className="row" role="group" aria-label="Chế độ màu xem thử">
          <Button
            variant={previewTheme === 'dark' ? 'primary' : 'ghost'}
            aria-pressed={previewTheme === 'dark'}
            onClick={() => toggleTheme('dark')}
          >
            Chế độ tối
          </Button>
          <Button
            variant={previewTheme === 'light' ? 'primary' : 'ghost'}
            aria-pressed={previewTheme === 'light'}
            onClick={() => toggleTheme('light')}
          >
            Chế độ sáng
          </Button>
        </div>
      </div>
      <div className="stack">
        <div className="row">
          <Badge label="Mặc định" />
          <Badge label="Thành công" tone="success" />
          <Badge label="Cảnh báo" tone="warning" />
          <Countdown targetMs={demoTarget} />
        </div>
        <ProgressBar value={3} max={5} label="Tiến độ mẫu 3/5" />
        <Skeleton lines={2} />
        <InlineError message="Thông báo lỗi mẫu" />
        <EmptyState title="Trạng thái rỗng mẫu" description="Mô tả ngắn gọn." />
      </div>
    </section>
  );
}
