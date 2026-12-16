import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Nội quy sử dụng' };

/** Trang nội quy sử dụng nền tảng thực hành Try2AT. */
export default function RulesPage() {
  return (
    <main className="wrap legal-page">
      <h1>Nội quy sử dụng</h1>
      <ul>
        <li>Chỉ thực hành khai thác lỗ hổng trong phạm vi bài lab được cấp quyền.</li>
        <li>Không tấn công, quét hạ tầng hoặc can thiệp vào dữ liệu của người học khác.</li>
        <li>
          Không chia sẻ hoặc nộp lại flag của người khác (hệ thống sẽ ghi nhận để giảng viên xem
          xét).
        </li>
      </ul>
      <Link href="/home" className="btn btn-secondary">
        Quay lại trang chủ
      </Link>
    </main>
  );
}
