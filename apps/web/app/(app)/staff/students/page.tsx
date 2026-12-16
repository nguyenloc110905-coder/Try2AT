'use client';
import { useMemo, useState } from 'react';
import type { Students } from '../../../../lib/types';
import { useApi } from '../../../../lib/use-api';
import { EmptyState, PageSkeleton } from '../../../../components/ui';

const ago = (ts: number | null) => {
  if (!ts) return 'chưa từng';
  const m = Math.floor((Date.now() - ts) / 60000);
  return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.floor(m / 60)} giờ trước` : `${Math.floor(m / 1440)} ngày trước`;
};

function toCsv(d: Students, rows: Students['students']) {
  const esc = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const head = ['Tên', 'Đăng nhập cuối', ...d.labs.flatMap((l) => [`${l.title} - trạng thái`, `${l.title} - phút`, `${l.title} - nộp sai`])];
  const lines = rows.map((s) => [s.name, s.lastLoginAt ? new Date(s.lastLoginAt).toISOString() : '', ...d.labs.flatMap((l) => {
    const p = s.progress[l.id];
    return p ? [p.solved ? 'Đã giải' : 'Đang làm', p.activeMinutes, p.wrongSubmits] : ['Chưa mở', 0, 0];
  })]);
  return '\uFEFF' + [head, ...lines].map((r) => r.map(esc).join(',')).join('\n');   // BOM để Excel đọc đúng tiếng Việt
}

export default function StudentsPage() {
  const { data, error, loading } = useApi<Students>('/staff/students');
  const [q, setQ] = useState('');
  const rows = useMemo(() => (data?.students ?? []).filter((s) => s.role === 'student' && s.name.toLowerCase().includes(q.toLowerCase())), [data, q]);

  if (loading) return <PageSkeleton rows={2} />;
  if (error || !data) return <div className="notice err" role="alert">{error?.message}</div>;

  return (
    <>
      <div className="row between toolbar">
        <p className="muted small">{rows.length} học viên. <span className="pill warn-pill">Cần chú ý</span> = nộp sai từ 5 lần mà chưa giải.</p>
        <label className="sr-only" htmlFor="q">Tìm học viên</label>
        <div className="row">
          <input id="q" className="input search" placeholder="Tìm theo tên…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn btn-ghost btn-sm" onClick={() => { const url = URL.createObjectURL(new Blob([toCsv(data, rows)], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = `hoc-vien-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(url); }}>Xuất CSV</button>
        </div>
      </div>
      {rows.length === 0 ? <EmptyState title="Chưa có học viên nào">Tạo lời mời ở tab "Lời mời" rồi gửi mã cho học viên.</EmptyState> : (
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th scope="col">Học viên</th>{data.labs.map((l) => <th key={l.id} scope="col" title={l.title}>{l.title}</th>)}<th scope="col">Hoạt động cuối</th></tr></thead>
          <tbody>{rows.map((s) => (
            <tr key={s.id} className={s.disabled ? 'dim-row' : ''}>
              <td><strong>{s.name}</strong>{s.disabled && <span className="pill bad"> Đã khoá</span>}</td>
              {data.labs.map((l) => {
                const p = s.progress[l.id];
                if (!p) return <td key={l.id} className="muted">Chưa mở</td>;
                if (p.solved) return <td key={l.id}><span className="pill on">Đã giải</span></td>;
                const stuck = p.wrongSubmits >= 5;
                return <td key={l.id}><span className={stuck ? 'pill warn-pill' : 'pill'}>{stuck ? 'Cần chú ý' : 'Đang làm'}</span><div className="small muted">{p.activeMinutes} phút · {p.wrongSubmits} sai</div></td>;
              })}
              <td className="small muted">{ago(s.lastLoginAt)}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
