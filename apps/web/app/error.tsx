'use client';

/** Trang lỗi 500: hiển thị thông báo an toàn (không lộ chi tiết nội bộ) và nút thử lại. */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="wrap error-page" role="alert">
      <h1>Đã xảy ra lỗi hệ thống</h1>
      <p className="muted">Không thể xử lý yêu cầu lúc này. Vui lòng thử lại sau ít phút.</p>
      <button type="button" className="btn btn-primary" onClick={reset}>
        Thử lại
      </button>
    </main>
  );
}
