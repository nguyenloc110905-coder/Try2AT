import Link from 'next/link';
import Logo from '../components/Logo';

export default function NotFound() {
  return (
    <main className="login" style={{ minHeight: '70vh', alignContent: 'center' }}>
      <Logo size={40} />
      <p className="eyebrow">Lỗi 404</p>
      <h1 className="h-page">Không tìm thấy trang này</h1>
      <p className="muted">Đường dẫn sai, hoặc trang đã được chuyển đi.</p>
      <Link href="/" className="btn btn-primary">Về trang chủ</Link>
    </main>
  );
}
