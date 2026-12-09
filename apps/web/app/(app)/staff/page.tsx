'use client';
import type { Review } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';

export default function StaffPage() {
  const { data, error, loading } = useApi<Review[]>('/staff/reviews');
  if (loading) return <p className="muted" role="status">Đang tải…</p>;
  if (error) return <div className="notice err" role="alert">{error.status === 403 ? 'Trang này chỉ dành cho người đứng lớp.' : error.message}</div>;
  const rows = data ?? [];
  return (
    <>
      <div className="page-head"><h1 className="h-page">Hàng chờ xem xét</h1></div>
      <p className="muted lead-sm">Những lần nộp flag thuộc về người khác. Đây là dấu hiệu chia sẻ khá chắc, nhưng hai người ngồi cạnh nhau mượn máy nhau trông y hệt. Hãy hỏi trước khi kết luận.</p>
      {rows.length === 0 ? <div className="notice">Chưa có mục nào.</div> : (
        <table className="tbl">
          <thead><tr><th scope="col">Thời điểm</th><th scope="col">Bài</th><th scope="col">Người nộp</th><th scope="col">Flag của</th></tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={i}><td>{new Date(r.ts).toLocaleString('vi-VN')}</td><td className="mono">{r.labId}</td><td>{r.submitter}</td><td>{r.owner}</td></tr>
          ))}</tbody>
        </table>
      )}
    </>
  );
}
