'use client';
import Link from 'next/link';
import { useMemo } from 'react';

function makeFallbackTraceId(): string {
  return `ERR-${Date.now().toString(36).toUpperCase()}`;
}

/** DSN-037: Trang lỗi 500 hiển thị mã theo dõi để báo lỗi, không lộ vết ngăn xếp hay chi tiết nội bộ. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const traceId = useMemo(() => error.digest ?? makeFallbackTraceId(), [error.digest]);

  return (
    <main className="wrap error-page" role="alert">
      <h1>Đã xảy ra lỗi hệ thống</h1>
      <p className="muted">
        Không xử lý được yêu cầu lúc này. Thử lại sau ít phút hoặc gửi mã theo dõi bên dưới cho
        giảng viên nếu lỗi lặp lại.
      </p>
      <p className="small muted">
        Mã theo dõi: <code className="mono">{traceId}</code>
      </p>
      <div className="row">
        <button type="button" className="btn btn-primary" onClick={reset}>
          Thử lại
        </button>
        <Link href="/home" className="btn btn-ghost">
          Về trang chủ
        </Link>
      </div>
    </main>
  );
}
