'use client';
import { useRouter } from 'next/navigation';
import { DEFAULT_FIRST_LAB_HREF, markWelcomeDismissed } from '@/lib/welcome';

export interface WelcomeScreenProps {
  firstLabHref?: string;
}

const HINT_LEVELS = [
  {
    level: 'L0–L1',
    title: 'Nguyên lý và vùng cần nhìn',
    condition: 'Luôn mở ngay khi bạn vào lab.',
  },
  {
    level: 'L2',
    title: 'Câu hỏi dẫn hướng',
    condition: 'Mở sau 30 phút hoạt động hoặc năm lần nộp sai.',
  },
  {
    level: 'L3',
    title: 'Tên kỹ thuật và tài liệu ngoài',
    condition: 'Mở sau khi bạn ghi lại ít nhất ba dòng về những gì đã thử.',
  },
  {
    level: 'L4',
    title: 'Lời giải đầy đủ',
    condition: 'Mở sau khi bạn giải xong hoặc sau bảy ngày.',
  },
] as const;

/** UXP-005: Màn hình chào ngắn gọn, bỏ qua được và có thể mở lại bất cứ lúc nào. */
export default function WelcomeScreen({
  firstLabHref = DEFAULT_FIRST_LAB_HREF,
}: WelcomeScreenProps) {
  const router = useRouter();

  function handleStartFirstLab() {
    markWelcomeDismissed();
    router.push(firstLabHref);
  }

  function handleSkipToLabs() {
    markWelcomeDismissed();
    router.push('/labs');
  }

  return (
    <article className="welcome-page" aria-labelledby="welcome-title">
      <header className="welcome-head">
        <p className="eyebrow">Hướng dẫn mở đầu · Đọc trong một phút</p>
        <h1 id="welcome-title" className="h-page">
          Chào mừng bạn đến với Try2AT
        </h1>
        <p className="muted welcome-lead">
          Nền tảng giúp bạn rèn bảo mật web trên ứng dụng thật có lỗ hổng được gài sẵn. Bạn có thể
          đọc nhanh bốn điểm bên dưới hoặc bỏ qua để vào thẳng danh sách lab.
        </p>
      </header>

      <div className="welcome-grid">
        <section className="panel" aria-labelledby="welcome-how">
          <h2 id="welcome-how" className="h-panel">
            Cách nền tảng hoạt động
          </h2>
          <ul className="checks">
            <li>
              Mỗi lab chạy trên một ứng dụng web tách biệt ở tab riêng cùng dữ liệu riêng của bạn.
            </li>
            <li>
              Bạn quan sát hành vi ứng dụng, tìm và khai thác lỗ hổng, rồi nộp flag tại portal để
              ghi nhận tiến độ.
            </li>
            <li>
              Không có lời giải sẵn trước khi hoàn thành để bạn hình thành phản xạ tự phân tích và
              vá lỗi.
            </li>
          </ul>
        </section>

        <section className="panel" aria-labelledby="welcome-hints">
          <h2 id="welcome-hints" className="h-panel">
            Cơ chế gợi ý bốn mức
          </h2>
          <ol className="ladder" aria-label="Thang gợi ý bốn mức">
            {HINT_LEVELS.map((item) => (
              <li key={item.level}>
                <span className="lv">{item.level}</span>
                <div>
                  <strong>{item.title}</strong>
                  <small>{item.condition}</small>
                </div>
              </li>
            ))}
          </ol>
          <p className="muted small welcome-note">
            Bài thi cuối chương không mở gợi ý nội dung, chỉ hiển thị số bước bạn đã đạt.
          </p>
        </section>

        <section className="panel" aria-labelledby="welcome-flag">
          <h2 id="welcome-flag" className="h-panel">
            Flag cá nhân
          </h2>
          <ul className="checks">
            <li>
              Mỗi người học có một flag riêng suy ra từ tài khoản của bạn, không lưu sẵn ở bất kỳ
              đâu.
            </li>
            <li>
              Nộp flag của người khác sẽ không được tính và được chuyển tới giảng viên xem xét.
            </li>
          </ul>
        </section>

        <section className="panel" aria-labelledby="welcome-scope">
          <h2 id="welcome-scope" className="h-panel">
            Phạm vi thực hành
          </h2>
          <ul className="checks">
            <li>Chỉ kiểm thử lỗ hổng trên ứng dụng trong phạm vi lab được cấp quyền.</li>
            <li>
              Không tấn công portal, không quét hạ tầng và không can thiệp dữ liệu của người học
              khác.
            </li>
            <li>Khi phát hiện lỗi ở portal, hãy báo cho giảng viên để được ghi nhận.</li>
          </ul>
        </section>
      </div>

      <div className="panel welcome-actions">
        <div className="row">
          <button type="button" className="btn btn-primary" onClick={handleStartFirstLab}>
            Bắt đầu với lab đầu tiên
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleSkipToLabs}>
            Bỏ qua, vào danh sách lab
          </button>
        </div>
        <p className="muted small welcome-note">
          Bạn luôn có thể quay lại trang này bất cứ lúc nào qua liên kết Xem lại hướng dẫn mở đầu ở
          cuối trang.
        </p>
      </div>
    </article>
  );
}
