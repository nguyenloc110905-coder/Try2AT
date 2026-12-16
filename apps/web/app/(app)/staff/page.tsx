'use client';
import type { EventRow, Review, SubmissionRow } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { UI_LABELS, UI_MESSAGES } from '@/lib/ux-copy';

const when = (ts: number) => new Date(ts).toLocaleString('vi-VN');
const EVT: Record<EventRow['type'], string> = {
  login: 'Đăng nhập',
  launch: 'Mở lab',
  solve: 'Giải xong',
};

export default function StaffPage() {
  const reviews = useApi<Review[]>('/staff/reviews');
  const subs = useApi<SubmissionRow[]>('/staff/submissions');
  const events = useApi<EventRow[]>('/staff/events');

  if (reviews.loading) {
    return (
      <p className="muted" role="status" aria-live="polite" aria-busy="true">
        {UI_MESSAGES.loadingStaffData}
      </p>
    );
  }
  if (reviews.error) {
    return (
      <div className="notice err" role="alert">
        {reviews.error.status === 403
          ? 'Trang này chỉ dành cho người đứng lớp.'
          : reviews.error.message}{' '}
        {reviews.error.status !== 403 && (
          <button type="button" className="link" onClick={reviews.reload}>
            {UI_LABELS.reloadStaffData}
          </button>
        )}
      </div>
    );
  }
  const rows = reviews.data ?? [];

  return (
    <>
      <div className="page-head">
        <h1 className="h-page">Dành cho người đứng lớp</h1>
      </div>

      <section className="chap" aria-labelledby="hc">
        <h2 id="hc" className="h-chap">
          Hàng chờ xem xét
        </h2>
        <p className="muted lead-sm">
          Những lần nộp flag thuộc về người khác. Đây là dấu hiệu chia sẻ khá chắc, nhưng hai người
          ngồi cạnh nhau mượn máy nhau trông y hệt. Hãy hỏi trước khi kết luận.
        </p>
        {rows.length === 0 ? (
          <div className="notice" role="status">
            Hàng chờ xem xét đang trống. Chưa có lần nộp flag chéo nào cần kiểm tra.
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">Thời điểm</th>
                  <th scope="col">Lab</th>
                  <th scope="col">Người nộp</th>
                  <th scope="col">Flag của</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td>{when(r.ts)}</td>
                    <td className="mono">{r.labId}</td>
                    <td>{r.submitter}</td>
                    <td>{r.owner}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="chap" aria-labelledby="ln">
        <h2 id="ln" className="h-chap">
          Lần nộp gần đây
        </h2>
        {subs.loading ? (
          <p className="muted" role="status" aria-live="polite" aria-busy="true">
            {UI_MESSAGES.loadingSubmissions}
          </p>
        ) : subs.error ? (
          <div className="notice err" role="alert">
            {subs.error.message}{' '}
            <button type="button" className="link" onClick={subs.reload}>
              {UI_LABELS.reloadStaffData}
            </button>
          </div>
        ) : (subs.data ?? []).length === 0 ? (
          <div className="notice" role="status">
            Chưa có lần nộp flag nào. Lịch sử sẽ hiện tại đây khi người học bắt đầu nộp flag.
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">Thời điểm</th>
                  <th scope="col">Người học</th>
                  <th scope="col">Lab</th>
                  <th scope="col">Giá trị nộp</th>
                  <th scope="col">Kết quả</th>
                </tr>
              </thead>
              <tbody>
                {subs.data!.map((x, i) => (
                  <tr key={i}>
                    <td>{when(x.ts)}</td>
                    <td>{x.user}</td>
                    <td className="mono">{x.labId}</td>
                    <td className="mono clip">{x.value}</td>
                    <td>
                      <span className={x.correct ? 'pill on' : 'pill'}>
                        {x.correct ? 'Đúng' : 'Sai'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="chap" aria-labelledby="hd">
        <h2 id="hd" className="h-chap">
          Hoạt động gần đây
        </h2>
        {events.loading ? (
          <p className="muted" role="status" aria-live="polite" aria-busy="true">
            {UI_MESSAGES.loadingEvents}
          </p>
        ) : events.error ? (
          <div className="notice err" role="alert">
            {events.error.message}{' '}
            <button type="button" className="link" onClick={events.reload}>
              {UI_LABELS.reloadStaffData}
            </button>
          </div>
        ) : (events.data ?? []).length === 0 ? (
          <div className="notice" role="status">
            Chưa có hoạt động nào được ghi nhận. Hoạt động đăng nhập, mở lab và giải xong sẽ hiện
            tại đây.
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">Thời điểm</th>
                  <th scope="col">Người học</th>
                  <th scope="col">Sự kiện</th>
                  <th scope="col">Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {events.data!.map((e, i) => (
                  <tr key={i}>
                    <td>{when(e.ts)}</td>
                    <td>{e.user}</td>
                    <td>{EVT[e.type]}</td>
                    <td className="mono">{e.labId ?? e.provider ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
