'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Home } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { isWelcomeBannerVisible, markWelcomeDismissed } from '@/lib/welcome';

function greeting() {
  const h = new Date().getHours();
  return h < 11
    ? 'Chào buổi sáng'
    : h < 14
      ? 'Chào buổi trưa'
      : h < 18
        ? 'Chào buổi chiều'
        : 'Chào buổi tối';
}
const fmtMinutes = (m: number) =>
  m >= 60 ? `${Math.floor(m / 60)} giờ ${m % 60} phút` : `${m} phút`;

export default function HomePage() {
  const { data, error, loading, reload } = useApi<Home>('/home');
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);

  useEffect(() => {
    setShowWelcomeBanner(isWelcomeBannerVisible());
  }, []);

  function dismissWelcomeBanner() {
    markWelcomeDismissed();
    setShowWelcomeBanner(false);
  }

  if (loading)
    return (
      <p className="muted" role="status">
        Đang tải…
      </p>
    );
  if (error || !data)
    return (
      <div className="notice err" role="alert">
        {error?.message}{' '}
        <button className="link" onClick={reload}>
          Thử lại
        </button>
      </div>
    );
  const { user, stats, next, allSolved } = data;

  return (
    <>
      <header className="home-head">
        <p className="eyebrow">{greeting()}</p>
        <h1 className="h-page">{user.name}</h1>
        <p className="muted">
          {stats.solved === 0
            ? 'Bạn chưa giải bài nào. Bắt đầu với bài đầu tiên nhé.'
            : `Bạn đã giải ${stats.solved}/${stats.total} bài đang mở.`}
        </p>
      </header>

      {showWelcomeBanner && (
        <section className="panel welcome-banner" aria-labelledby="welcome-banner-title">
          <div>
            <p className="eyebrow">Mới bắt đầu</p>
            <h2 id="welcome-banner-title" className="h-panel">
              Hướng dẫn mở đầu trong một phút
            </h2>
            <p className="muted small">
              Xem nhanh cách lab hoạt động, cơ chế gợi ý bốn mức, flag cá nhân và phạm vi thực hành
              trước khi bắt đầu.
            </p>
          </div>
          <div className="row">
            <Link href="/welcome" className="btn btn-primary btn-sm">
              Mở hướng dẫn mở đầu
            </Link>
            <button type="button" className="btn btn-ghost btn-sm" onClick={dismissWelcomeBanner}>
              Để sau
            </button>
          </div>
        </section>
      )}

      <dl className="stats home-stats">
        <div>
          <dt>Đã giải</dt>
          <dd>
            {stats.solved}
            <span className="of">/{stats.total}</span>
          </dd>
        </div>
        <div>
          <dt>Thời gian hoạt động</dt>
          <dd>{fmtMinutes(stats.activeMinutes)}</dd>
        </div>
        <div>
          <dt>Lần nộp sai</dt>
          <dd>{stats.wrongSubmits}</dd>
        </div>
      </dl>

      <div className="home-grid">
        <div className="stack">
          <section className="panel next" aria-labelledby="tiep">
            {next ? (
              <>
                <p className="eyebrow">
                  {next.inProgress ? 'Tiếp tục' : 'Bài tiếp theo'} · Chương {next.chapter}
                </p>
                <h2 id="tiep" className="next-title">
                  {next.title}
                </h2>
                <div className="tags">
                  {next.tags.map((t) => (
                    <span className="tag" key={t}>
                      {t}
                    </span>
                  ))}
                </div>
                <p className="muted next-d">
                  {next.inProgress
                    ? 'Bạn đang làm dở bài này. Vào lại và làm tiếp từ chỗ đã dừng.'
                    : 'Một ứng dụng thật với lỗ hổng được gài sẵn. Tìm ra nó, khai thác, rồi nộp flag.'}
                </p>
                <Link href={`/labs/${next.id}`} className="btn btn-primary">
                  {next.inProgress ? 'Làm tiếp' : 'Bắt đầu'}
                </Link>
              </>
            ) : allSolved ? (
              <>
                <p className="eyebrow">Hoàn thành</p>
                <h2 id="tiep" className="next-title">
                  Bạn đã giải hết các bài đang mở
                </h2>
                <p className="muted next-d">
                  Các chủ đề và bài lab mới đang tiếp tục được bổ sung theo lộ trình. Bạn có thể xem
                  lại lời giải và tài liệu nguyên lý bất cứ lúc nào.
                </p>
                <Link href="/labs" className="btn btn-ghost">
                  Xem tất cả bài lab theo chủ đề
                </Link>
              </>
            ) : (
              <>
                <h2 id="tiep" className="next-title">
                  Chưa có bài nào đang mở
                </h2>
                <p className="muted">Quay lại sau nhé.</p>
              </>
            )}
          </section>

          <section className="panel" aria-labelledby="tien-do">
            <h2 id="tien-do" className="h-panel">
              Luyện tập theo chủ đề
            </h2>
            <p className="muted small">
              Chọn trực tiếp lỗ hổng bạn muốn thực hành: Kiểm soát truy cập, SQL injection, XSS,
              CSRF, Xác thực, JWT, OAuth, SSRF, SSTI, Path traversal, GraphQL…
            </p>
            <Link href="/labs" className="link-arrow">
              Mở toàn bộ danh mục 20 chủ đề →
            </Link>
          </section>
        </div>

        <aside className="stack" aria-label="Thông tin thêm">
          <section className="panel" aria-labelledby="nt">
            <h2 id="nt" className="h-panel">
              Nguyên tắc nhanh
            </h2>
            <ul className="checks">
              <li>Chỉ tấn công ứng dụng trong tab lab, không tấn công portal.</li>
              <li>Mỗi người có flag riêng. Dùng flag của người khác không có tác dụng.</li>
              <li>Bế tắc thì mở thang gợi ý. Viết ra bạn đã thử gì sẽ mở mức L3.</li>
              <li>Lời giải đầy đủ (L4) mở tự động ngay sau khi bạn nộp đúng flag.</li>
            </ul>
            <p className="welcome-note">
              <Link href="/welcome" className="link-arrow">
                Xem lại hướng dẫn mở đầu →
              </Link>
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
