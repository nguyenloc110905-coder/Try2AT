import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Nội quy sử dụng',
};

const UPDATED_ISO = '2026-12-16';
const UPDATED_LABEL = '16/12/2026';

/** LEG-016 / PAG-063: Trang nội quy sử dụng nền tảng thực hành Try2AT kèm ngày cập nhật. */
export default function RulesPage() {
  return (
    <main className="wrap app-main legal-page stack">
      <header>
        <h1 className="h-page">Nội quy sử dụng</h1>
        <p className="small muted">
          Cập nhật lần cuối: <time dateTime={UPDATED_ISO}>{UPDATED_LABEL}</time>
        </p>
        <p className="muted">
          Mọi kỹ thuật thực hành trên Try2AT chỉ được dùng trên hệ thống bạn có phép kiểm thử.
        </p>
      </header>

      <section className="panel stack" aria-labelledby="scope-heading">
        <h2 id="scope-heading" className="h-panel">
          1. Phạm vi được phép thử nghiệm
        </h2>
        <ul className="checks">
          <li>Chỉ thực hành khai thác lỗ hổng trong đúng URL lab được cấp riêng cho bạn.</li>
          <li>
            Portal nằm ngoài phạm vi tấn công. Không quét, thử khai thác hoặc tác động lên portal,
            hạ tầng máy chủ hay hệ thống bên ngoài lớp học.
          </li>
          <li>
            Không truy cập trái phép, can thiệp vào dữ liệu hay làm gián đoạn phiên thực hành của
            người học khác.
          </li>
        </ul>
      </section>

      <section className="panel stack" aria-labelledby="integrity-heading">
        <h2 id="integrity-heading" className="h-panel">
          2. Flag, gợi ý và trung thực học tập
        </h2>
        <ul className="checks">
          <li>
            Mỗi tài khoản có flag riêng theo từng lab. Không chia sẻ flag, không đưa lời giải trọn
            vẹn và không nộp flag của người học khác.
          </li>
          <li>
            Khi bế tắc, hãy dùng thang gợi ý theo tiến độ hoặc trao đổi hướng suy luận với giảng
            viên.
          </li>
          <li>
            Các lần nộp flag trùng tài khoản khác được ghi nhận để giảng viên xem xét và trao đổi
            trực tiếp, không xử phạt tự động.
          </li>
        </ul>
      </section>

      <section className="panel stack" aria-labelledby="report-heading">
        <h2 id="report-heading" className="h-panel">
          3. Kênh báo lỗi nền tảng
        </h2>
        <ul className="checks">
          <li>
            Nếu phát hiện lỗ hổng hoặc sự cố trên chính portal hay hạ tầng nền tảng, hãy dừng thử
            nghiệm và báo riêng cho giảng viên kèm mô tả cách tái hiện.
          </li>
          <li>
            Không tiếp tục khai thác lỗ hổng ngoài phạm vi lab và không công bố thông tin lỗi trên
            kênh chung trước khi được khắc phục.
          </li>
          <li>Mọi đóng góp báo lỗi thiện chí từ người học đều được giảng viên ghi nhận.</li>
        </ul>
      </section>

      <div className="row">
        <Link href="/home" className="btn btn-primary">
          Về trang chủ
        </Link>
        <Link href="/privacy" className="btn btn-ghost">
          Xem chính sách riêng tư
        </Link>
      </div>
    </main>
  );
}
