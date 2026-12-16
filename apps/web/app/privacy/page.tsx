import type { Metadata } from 'next';
import Link from 'next/link';
import Logo from '../../components/Logo';
import { BRAND, TAGLINE } from '../../lib';

export const metadata: Metadata = {
  title: 'Chính sách riêng tư',
  description:
    'Dữ liệu Try2AT lưu để vận hành lớp thực hành bảo mật, thời gian lưu giữ và quyền kiểm soát dữ liệu của người học.',
};

const UPDATED_AT = '16/12/2026';

const STORED_DATA = [
  {
    title: 'Tài khoản và danh tính đăng nhập',
    detail:
      'Mã tài khoản do mã mời quy định, tên hiển thị, vai trò (người học hoặc giảng viên), thời điểm tạo tài khoản và lần đăng nhập gần nhất. Khi bạn đăng nhập bằng Google hoặc Facebook, hệ thống chỉ lưu liên kết định danh với mã tài khoản và mã băm SHA-256 của mã mời để bảo đảm một mã mời không gắn cho hai người.',
  },
  {
    title: 'Tiến độ giải lab',
    detail:
      'Thời điểm mở lab lần đầu, thời điểm hoạt động gần nhất, tổng số phút hoạt động, số lần nộp sai và thời điểm giải xong. Dữ liệu này dùng để hiển thị tiến độ của bạn và tự động mở gợi ý mức L2, L4 theo điều kiện.',
  },
  {
    title: 'Ghi chú mở gợi ý L3',
    detail:
      'Các dòng ghi chú mô tả hướng bạn đã thử trong từng lab. Khi đủ ba dòng ghi chú trở lên cho một lab, hệ thống mở gợi ý mức L3.',
  },
  {
    title: 'Lịch sử nộp flag',
    detail:
      'Mỗi lần bạn nộp flag đều được ghi lại gồm mã lab, chuỗi đã nộp, kết quả đúng hay sai và thời điểm. Nếu chuỗi nộp trùng với flag của người học khác, hệ thống ghi một mục vào hàng chờ xem xét để giảng viên trao đổi trực tiếp, không tự động phạt.',
  },
  {
    title: 'Nhật ký hoạt động và giới hạn tốc độ',
    detail:
      'Ghi nhận ba loại mốc chính là đăng nhập, mở lab và lần giải xong đầu tiên của mỗi lab. Ngoài ra, hệ thống giữ bộ đếm ngắn hạn theo tài khoản, lab hoặc địa chỉ IP để chặn thử mã mời hoặc gửi yêu cầu liên tục.',
  },
  {
    title: 'Cookie phiên đăng nhập',
    detail:
      'Trình duyệt lưu một cookie phiên duy nhất tên là psess có cờ HttpOnly và SameSite=Lax (kèm Secure khi chạy HTTPS) để giữ trạng thái đăng nhập. Cookie này không đọc được từ JavaScript phía trình duyệt và không dùng để theo dõi sang trang khác.',
  },
] as const;

const NOT_COLLECTED = [
  'Không lưu flag ở bất kỳ đâu: flag riêng của từng người học được tính trực tiếp bằng hàm băm có khoá (HMAC) từ danh tính và mã lab khi cần đối chiếu.',
  'Không lưu mật khẩu: nền tảng không dùng đăng nhập bằng mật khẩu riêng mà xác thực qua mã mời hoặc tài khoản Google, Facebook.',
  'Không chia sẻ cho bên thứ ba: dữ liệu học tập chỉ dùng trong phạm vi lớp học, không bán và không chuyển cho đơn vị ngoài.',
  'Không quảng cáo, không theo dõi ngoài: không gắn mã phân tích hành vi bên thứ ba, không cookie quảng cáo và chặn lập chỉ mục trên công cụ tìm kiếm.',
] as const;

const ACCESS_SCOPES = [
  {
    who: 'Bạn',
    detail:
      'Xem toàn bộ tiến độ giải lab, ghi chú của mình trong giao diện và tải xuống bản sao đầy đủ dạng JSON bất cứ lúc nào.',
  },
  {
    who: 'Giảng viên phụ trách lớp',
    detail:
      'Xem tiến độ giải lab, lịch sử nộp flag, hàng chờ xem xét khi có flag trùng lặp và nhật ký hoạt động để hỗ trợ khi bạn bế tắc và theo dõi lớp học.',
  },
  {
    who: 'Người học khác',
    detail:
      'Không xem được tiến độ, ghi chú, lịch sử nộp hay dữ liệu thực hành của bạn. Nền tảng không có bảng xếp hạng và tách riêng vùng dữ liệu trong từng lab theo từng người học.',
  },
  {
    who: 'Ranh giới truy cập kỹ thuật',
    detail:
      'Trình duyệt không bao giờ kết nối trực tiếp vào cơ sở dữ liệu. Mọi thao tác đọc và ghi đều đi qua máy chủ cổng học tập sau khi kiểm tra phiên và quyền hạn.',
  },
] as const;

const RETENTION_ITEMS = [
  {
    label: 'Cookie phiên psess',
    detail: 'Có hiệu lực 24 giờ kể từ lúc đăng nhập, hoặc bị xoá ngay khi bạn bấm Đăng xuất.',
  },
  {
    label: 'Bộ đếm giới hạn tốc độ',
    detail:
      'Chỉ phục vụ chống gửi liên tục trong cửa sổ vài phút và được gắn mốc hết hạn để dọn định kỳ.',
  },
  {
    label: 'Tài khoản, tiến độ, ghi chú và nhật ký',
    detail:
      'Được giữ trong suốt thời gian khoá học cho đến khi bạn tự xoá tài khoản hoặc lớp học kết thúc và được dọn dữ liệu.',
  },
  {
    label: 'Lịch sử nộp flag',
    detail: 'Có thể được dọn định kỳ khi quá hạn lưu trữ do lớp học quy định.',
  },
] as const;

/** Trang chính sách riêng tư của nền tảng thực hành bảo mật Try2AT. */
export default function PrivacyPage() {
  return (
    <>
      <a href="#main" className="skip">
        Bỏ qua điều hướng
      </a>
      <header className="nav">
        <div className="wrap nav-in">
          <Logo href="/" />
          <nav aria-label="Điều hướng chính sách">
            <Link href="/rules" className="navlink">
              Nội quy
            </Link>
            <Link href="/profile" className="navlink">
              Hồ sơ
            </Link>
            <Link href="/home" className="btn btn-ghost btn-sm">
              Về trang chủ
            </Link>
          </nav>
        </div>
      </header>

      <main id="main" className="wrap app-main">
        <article className="stack">
          <header>
            <p className="eyebrow">Quyền riêng tư · {BRAND}</p>
            <h1 className="h-page">Chính sách riêng tư</h1>
            <p className="lead">
              {BRAND} chỉ lưu phần dữ liệu thật sự cần để xác thực phiên đăng nhập, theo dõi tiến độ
              giải lab và hỗ trợ bạn trong phạm vi lớp học. Nền tảng không gắn quảng cáo, không theo
              dõi ngoài và không chia sẻ dữ liệu cho bên thứ ba.
            </p>
            <p className="muted small">Cập nhật lần cuối: {UPDATED_AT}</p>
          </header>

          <section className="panel" aria-labelledby="stored-data-title">
            <h2 id="stored-data-title" className="h-panel">
              Dữ liệu được lưu và mục đích sử dụng
            </h2>
            <p className="muted">
              Mọi thông tin dưới đây đều phục vụ trực tiếp quá trình thực hành của bạn và việc theo
              dõi lớp học của giảng viên.
            </p>
            <ul className="road">
              {STORED_DATA.map((item) => (
                <li key={item.title}>
                  <strong>{item.title}</strong>
                  <span>{item.detail}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel" aria-labelledby="not-collected-title">
            <h2 id="not-collected-title" className="h-panel">
              Những gì {BRAND} không lưu và không làm
            </h2>
            <ul className="checks">
              {NOT_COLLECTED.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section className="panel" aria-labelledby="access-scope-title">
            <h2 id="access-scope-title" className="h-panel">
              Ai xem được dữ liệu của bạn
            </h2>
            <ul className="road">
              {ACCESS_SCOPES.map((item) => (
                <li key={item.who}>
                  <strong>{item.who}</strong>
                  <span>{item.detail}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel" aria-labelledby="retention-title">
            <h2 id="retention-title" className="h-panel">
              Thời gian lưu giữ dữ liệu
            </h2>
            <ul className="road">
              {RETENTION_ITEMS.map((item) => (
                <li key={item.label}>
                  <strong>{item.label}</strong>
                  <span>{item.detail}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel" aria-labelledby="rights-contact-title">
            <h2 id="rights-contact-title" className="h-panel">
              Quyền kiểm soát dữ liệu và kênh liên hệ
            </h2>
            <p className="muted">
              Bạn có thể chủ động xem, chỉnh sửa hoặc xoá dữ liệu của mình ngay tại trang{' '}
              <Link href="/profile" className="link">
                Hồ sơ cá nhân
              </Link>
              :
            </p>
            <ul className="checks">
              <li>Đổi tên hiển thị bất cứ lúc nào.</li>
              <li>
                Tải xuống toàn bộ dữ liệu gắn với tài khoản (thông tin tài khoản, tiến độ giải lab,
                lịch sử nộp flag, ghi chú, hàng chờ xem xét, nhật ký hoạt động và liên kết danh
                tính) thành tệp JSON.
              </li>
              <li>
                Tự xoá vĩnh viễn tài khoản và toàn bộ bản ghi liên quan bằng nút Xoá tài khoản;
                phiên đăng nhập bị huỷ ngay lập tức.
              </li>
            </ul>
            <p className="muted" style={{ marginTop: 16 }}>
              Nếu cần hỗ trợ xoá dữ liệu khi không đăng nhập được, có câu hỏi về chính sách này,
              hoặc phát hiện vấn đề riêng tư trên cổng học tập, hãy liên hệ trực tiếp với giảng viên
              phụ trách lớp nơi bạn nhận mã mời.
            </p>
          </section>

          <div className="row">
            <Link href="/profile" className="btn btn-primary">
              Mở hồ sơ cá nhân
            </Link>
            <Link href="/rules" className="btn btn-ghost">
              Đọc nội quy sử dụng
            </Link>
            <Link href="/home" className="btn btn-ghost">
              Về trang chủ
            </Link>
          </div>
        </article>
      </main>

      <footer className="foot">
        <div className="wrap foot-in">
          <div className="foot-brand">
            <Logo size={24} />
            <p>{TAGLINE}</p>
          </div>
          <nav aria-label="Chân trang" className="foot-nav">
            <Link href="/rules">Nội quy sử dụng</Link>
            <Link href="/privacy">Chính sách riêng tư</Link>
            <Link href="/home">Trang chủ</Link>
          </nav>
          <p className="foot-note">
            © 2026 {BRAND}. Học để phòng thủ. Chỉ thử trên hệ thống có phép.
          </p>
        </div>
      </footer>
    </>
  );
}
