'use client';
import Link from 'next/link';
import type { Home } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { UI_LABELS, UI_MESSAGES } from '@/lib/ux-copy';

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
  if (loading) {
    return (
      <p className="muted" role="status" aria-live="polite" aria-busy="true">
        {UI_MESSAGES.loadingOverview}
      </p>
    );
  }
  if (error || !data) {
    return (
      <div className="notice err" role="alert">
        {error?.message || UI_MESSAGES.errorOverviewFallback}{' '}
        <button type="button" className="link" onClick={reload}>
          {UI_LABELS.reloadOverview}
        </button>
      </div>
    );
  }
  const { user, stats, chapters, next, allSolved, pendingReviews } = data;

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

      <dl className="stats home-stats" aria-label={UI_LABELS.homeStats}>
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
                  {next.inProgress ? 'Đang làm dở' : 'Lab tiếp theo'} · Chương {next.chapter}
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
                    ? 'Bạn đang làm dở lab này. Mở lại để làm tiếp từ chỗ đã dừng.'
                    : 'Một ứng dụng thật với lỗ hổng được gài sẵn. Tìm ra lỗ hổng, khai thác, rồi nộp flag.'}
                </p>
                <Link href={`/labs/${next.id}`} className="btn btn-primary">
                  {next.inProgress ? UI_LABELS.resumeLab : UI_LABELS.openLabCta}
                </Link>
              </>
            ) : allSolved ? (
              <>
                <p className="eyebrow">Hoàn thành</p>
                <h2 id="tiep" className="next-title">
                  Bạn đã giải hết các lab đang mở
                </h2>
                <p className="muted next-d">
                  Chương mới chỉ mở sau khi dạy thử và có người ngoài giải được bài cuối. Hãy hỏi
                  giảng viên về lịch mở chương tiếp theo.
                </p>
                <Link href="/labs" className="btn btn-ghost">
                  {UI_LABELS.viewLabsList}
                </Link>
              </>
            ) : (
              <>
                <h2 id="tiep" className="next-title">
                  {UI_MESSAGES.emptyLabsTitle}
                </h2>
                <p className="muted">{UI_MESSAGES.emptyLabsDescription}</p>
                <Link href="/labs" className="btn btn-ghost">
                  {UI_LABELS.viewLabsList}
                </Link>
              </>
            )}
          </section>

          <section className="panel" aria-labelledby="tien-do">
            <h2 id="tien-do" className="h-panel">
              Tiến độ theo chương
            </h2>
            {chapters.length === 0 ? (
              <p className="muted">{UI_MESSAGES.emptyChaptersDescription}</p>
            ) : (
              <ul className="chap-list">
                {chapters.map((c) => (
                  <li key={c.chapter}>
                    <div className="chap-row">
                      <span>Chương {c.chapter}</span>
                      <span className="muted">
                        {c.solved}/{c.total} lab
                      </span>
                    </div>
                    <div
                      className="bar"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={c.total}
                      aria-valuenow={c.solved}
                      aria-label={`Tiến độ Chương ${c.chapter}: ${c.solved} trên ${c.total} lab`}
                    >
                      <span style={{ width: `${c.total ? (c.solved / c.total) * 100 : 0}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/labs" className="link-arrow">
              Xem tất cả lab →
            </Link>
          </section>
        </div>

        <aside className="stack" aria-label="Thông tin thêm">
          {pendingReviews !== null && (
            <section className="panel staff-card" aria-labelledby="staff-summary">
              <h2 id="staff-summary" className="h-panel">
                Dành cho người đứng lớp
              </h2>
              <p className="big-n">{pendingReviews}</p>
              <p className="muted small">mục đang chờ xem xét (flag của người khác bị nộp lên).</p>
              <Link href="/staff" className="link-arrow">
                Mở hàng chờ xem xét →
              </Link>
            </section>
          )}
          <section className="panel" aria-labelledby="nt">
            <h2 id="nt" className="h-panel">
              Nguyên tắc nhanh
            </h2>
            <ul className="checks">
              <li>Chỉ tấn công ứng dụng trong tab lab, không tấn công portal.</li>
              <li>Mỗi người có flag riêng. Đưa nhau flag không có tác dụng.</li>
              <li>Bế tắc thì mở thang gợi ý. Viết ra bạn đã thử gì sẽ mở mức L3.</li>
              <li>Thấy lỗi ở portal? Hãy báo cho người đứng lớp, bạn sẽ được ghi nhận.</li>
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
