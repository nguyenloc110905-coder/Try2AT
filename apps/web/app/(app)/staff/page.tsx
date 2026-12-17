'use client';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { useState } from 'react';
import { ApiError, api } from '@/lib/api';
import type { EventRow, Me, Review, SubmissionRow } from '@/lib/types';
import { useApi } from '@/lib/use-api';

const when = (ts: number) => new Date(ts).toLocaleString('vi-VN');
const EVT: Record<EventRow['type'], string> = {
  login: 'Đăng nhập',
  launch: 'Mở lab',
  solve: 'Giải xong',
};

const STATUS_LABEL: Record<NonNullable<Review['status']>, string> = {
  pending: 'Cần xác minh',
  reviewed: 'Đã xem xét',
  dismissed: 'Đã bỏ qua (hợp lệ)',
  confirmed: 'Đã xác nhận cần trao đổi',
};

export default function StaffPage() {
  const me = useApi<Me>('/me');
  const isStaff = me.data?.role === 'staff';
  const reviews = useApi<Review[]>(isStaff ? '/staff/reviews' : null);
  const subs = useApi<SubmissionRow[]>(isStaff ? '/staff/submissions' : null);
  const events = useApi<EventRow[]>(isStaff ? '/staff/events' : null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [actionErr, setActionErr] = useState('');

  if (me.loading) {
    return (
      <p className="muted" role="status">
        Đang tải…
      </p>
    );
  }
  if (!isStaff) {
    notFound();
  }

  async function resolveReview(reviewId: string, status: 'reviewed' | 'dismissed' | 'confirmed') {
    setBusyId(reviewId);
    setActionErr('');
    try {
      await api(`/staff/reviews/${encodeURIComponent(reviewId)}/resolve`, {
        method: 'POST',
        body: {
          status,
          resolutionNote: noteById[reviewId]?.trim() || undefined,
        },
      });
      await reviews.reload();
    } catch (e) {
      setActionErr((e as ApiError).message);
    } finally {
      setBusyId(null);
    }
  }

  if (reviews.loading)
    return (
      <p className="muted" role="status">
        Đang tải…
      </p>
    );
  if (reviews.error)
    return (
      <div className="notice err" role="alert">
        {reviews.error.status === 403
          ? 'Trang này chỉ dành cho người đứng lớp.'
          : reviews.error.message}
      </div>
    );
  const rows = reviews.data ?? [];

  return (
    <>
      <div className="page-head">
        <h1 className="h-page">Dành cho người đứng lớp</h1>
        <Link href="/admin/suspicious" className="btn btn-secondary">
          Mở Command Center →
        </Link>
      </div>

      <section className="chap" aria-labelledby="hc">
        <h2 id="hc" className="h-chap">
          Hàng chờ xem xét
        </h2>
        <p className="muted lead-sm">
          Các tín hiệu kỹ thuật cần người đứng lớp xác minh (ví dụ: flag khớp giữa hai tài khoản
          hoặc thời gian giải khác thường). Hệ thống không bao giờ tự động xử phạt — hai người học
          nhóm hoặc mượn máy nhau có thể tạo tín hiệu tương tự. Hãy trao đổi trực tiếp trước khi kết
          luận.
        </p>
        {actionErr && (
          <div className="notice err" role="alert">
            {actionErr}
          </div>
        )}
        {rows.length === 0 ? (
          <div className="notice">Chưa có mục nào cần xem xét.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">Thời điểm</th>
                  <th scope="col">Bài</th>
                  <th scope="col">Người nộp</th>
                  <th scope="col">Tín hiệu</th>
                  <th scope="col">Liên quan</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Xử lý</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const status = r.status ?? 'pending';
                  const rowId = r.id ?? String(i);
                  return (
                    <tr key={rowId}>
                      <td>{when(r.ts)}</td>
                      <td className="mono">{r.labId}</td>
                      <td>{r.submitter}</td>
                      <td>
                        {r.summary ?? 'Flag match across accounts — needs verification'}
                        {r.signals && r.signals.length > 1 ? ` (${r.signals.length} tín hiệu)` : ''}
                      </td>
                      <td>{r.owner || '—'}</td>
                      <td>
                        <span className={status === 'pending' ? 'pill' : 'pill on'}>
                          {STATUS_LABEL[status]}
                        </span>
                        {r.resolutionNote && <div className="small muted">{r.resolutionNote}</div>}
                      </td>
                      <td>
                        {r.id && status === 'pending' ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <input
                              type="text"
                              className="input"
                              placeholder="Ghi chú xác minh (trung lập)…"
                              value={noteById[r.id] ?? ''}
                              onChange={(e) =>
                                setNoteById((prev) => ({ ...prev, [r.id!]: e.target.value }))
                              }
                            />
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                disabled={busyId === r.id}
                                onClick={() => void resolveReview(r.id!, 'reviewed')}
                              >
                                Đã xem
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                disabled={busyId === r.id}
                                onClick={() => void resolveReview(r.id!, 'dismissed')}
                              >
                                Bỏ qua
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={busyId === r.id}
                                onClick={() => void resolveReview(r.id!, 'confirmed')}
                              >
                                Xác nhận
                              </button>
                            </div>
                          </div>
                        ) : (
                          <span className="small muted">
                            {r.resolvedBy ? `Bởi ${r.resolvedBy}` : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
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
          <p className="muted">Đang tải…</p>
        ) : (subs.data ?? []).length === 0 ? (
          <div className="notice">Chưa có lần nộp nào.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">Thời điểm</th>
                  <th scope="col">Người</th>
                  <th scope="col">Bài</th>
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
          <p className="muted">Đang tải…</p>
        ) : (events.data ?? []).length === 0 ? (
          <div className="notice">Chưa có hoạt động nào.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">Thời điểm</th>
                  <th scope="col">Người</th>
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
