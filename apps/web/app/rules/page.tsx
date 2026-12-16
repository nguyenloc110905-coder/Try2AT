import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Nội quy sử dụng',
};

const UPDATED_ISO = '2026-12-16';
const UPDATED_LABEL = '16/12/2026';

/** PAG-063 / LEG-016: Trang nội quy sử dụng nền tảng thực hành Try2AT kèm ngày cập nhật. */
export default function RulesPage() {
  return (
    <main className="wrap legal-page stack">
      <header>
        <h1 className="h-page">Nội quy sử dụng</h1>
        <p className="small muted">
          Cập nhật lần cuối: <time dateTime={UPDATED_ISO}>{UPDATED_LABEL}</time>
        </p>
      </header>

      <section className="panel stack" aria-labelledby="scope-heading">
        <h2 id="scope-heading" className="h-panel">
          1. Phạm vi thực hành được phép
        </h2>
        <ul className="checks">
          <li>
            Chỉ thực hành khai thác lỗ hổng trên ứng dụng trong tab lab được cấp riêng cho bạn.
          </li>
          <li>
            Không quét, tấn công hoặc thử khai thác portal, hạ tầng máy chủ hay hệ thống ngoài lớp
            học.
          </li>
          <li>Không can thiệp vào dữ liệu hoặc phiên thực hành của người học khác.</li>
        </ul>
      </section>

      <section className="panel stack" aria-labelledby="integrity-heading">
        <h2 id="integrity-heading" className="h-panel">
          2. Flag và trung thực học tập
        </h2>
        <ul className="checks">
          <li>
            Mỗi tài khoản có flag riêng theo từng lab; không chia sẻ hoặc nộp flag của người khác.
          </li>
          <li>
            Các lần nộp flag trùng tài khoản khác được đưa vào hàng chờ xem xét để giảng viên trao
            đổi trực tiếp.
          </li>
          <li>
            Nếu phát hiện lỗ hổng trên chính portal, hãy báo riêng cho giảng viên thay vì khai thác
            hay công bố rộng rãi.
          </li>
        </ul>
      </section>

      <div className="row">
        <Link href="/home" className="btn btn-primary">
          Về trang chủ
        </Link>
        <Link href="/privacy" className="btn btn-ghost">
          Chính sách riêng tư
        </Link>
      </div>
    </main>
  );
}
