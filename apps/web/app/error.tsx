'use client';
import { formatUserError } from '../lib/error-messages';

/** Trang lỗi 500: hiển thị thông báo ba phần an toàn (không lộ chi tiết nội bộ) và nút thử lại. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const message = formatUserError(error, { fallbackCode: 'HTTP_5XX' });
  return (
    <main className="wrap error-page" role="alert">
      <h1>Không tải được trang</h1>
      <p className="muted">{message}</p>
      <button type="button" className="btn btn-primary" onClick={reset}>
        Thử tải lại trang
      </button>
    </main>
  );
}
