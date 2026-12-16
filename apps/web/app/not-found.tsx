import Link from 'next/link';
import { formatUserError } from '../lib/error-messages';

/** Trang 404 theo quy ước thông báo lỗi ba phần khi đường dẫn không tồn tại. */
export default function NotFound() {
  return (
    <main className="wrap error-page">
      <h1>Không tìm thấy trang</h1>
      <p className="muted">{formatUserError({ status: 404, code: 'NOT_FOUND' })}</p>
      <Link href="/home" className="btn btn-primary">
        Về trang chủ
      </Link>
    </main>
  );
}
