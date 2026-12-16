import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Chính sách riêng tư' };

/** Trang chính sách riêng tư của nền tảng thực hành bảo mật Try2AT. */
export default function PrivacyPage() {
  return (
    <main className="wrap legal-page">
      <h1>Chính sách riêng tư</h1>
      <p>
        Try2AT chỉ lưu thông tin cần thiết để quản lý tiến độ học tập và xác thực phiên: mã tài
        khoản, tên hiển thị, vai trò, tiến độ bài lab, ghi chú cá nhân và lịch sử nộp flag.
      </p>
      <ul>
        <li>Không lưu mật khẩu dạng văn bản rõ; phiên đăng nhập dùng cookie bảo mật HttpOnly.</li>
        <li>Dữ liệu bài lab Class A được tách riêng theo từng người học.</li>
        <li>Không chia sẻ dữ liệu học tập ra ngoài phạm vi lớp học.</li>
      </ul>
      <Link href="/home" className="btn btn-secondary">
        Quay lại trang chủ
      </Link>
    </main>
  );
}
