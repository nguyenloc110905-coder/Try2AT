import Link from 'next/link';

/** Trang 404 thân thiện khi đường dẫn không tồn tại. */
export default function NotFound() {
  return (
    <main className="wrap error-page">
      <h1>404 — Không tìm thấy trang</h1>
      <p className="muted">Đường dẫn bạn truy cập không tồn tại hoặc đã bị di chuyển.</p>
      <Link href="/home" className="btn btn-primary">
        Về trang chủ
      </Link>
    </main>
  );
}
