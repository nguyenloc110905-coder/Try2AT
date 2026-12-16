'use client';
import { useState } from 'react';
import { ApiError, api } from '../../../../lib/api';
import { REPORT_STATUS, fmtDateTime } from '../../../../lib';
import type { ReportRow, ReportStatus } from '../../../../lib/types';
import { useApi } from '../../../../lib/use-api';
import { EmptyState, PageSkeleton, useToast } from '../../../../components/ui';

export default function StaffReportsPage() {
  const toast = useToast();
  const { data, loading, reload } = useApi<ReportRow[]>('/staff/reports');
  const [note, setNote] = useState<Record<string, string>>({});

  async function set(id: string, status: ReportStatus) {
    try { await api(`/staff/reports/${id}`, { method: 'POST', body: { status, ...(note[id]?.trim() ? { note: note[id] } : {}) } }); toast('Đã cập nhật', 'ok'); void reload(); }
    catch (e) { toast((e as ApiError).message, 'err'); }
  }
  if (loading) return <PageSkeleton rows={2} />;
  const rows = data ?? [];
  return (
    <>
      <p className="muted lead-sm">Báo lỗi portal từ học viên. Ghi nhận và cảm ơn người báo là cách biến việc họ "chọc" portal từ rủi ro thành đóng góp.</p>
      {rows.length === 0 ? <EmptyState title="Chưa có báo cáo nào" /> : (
        <ul className="reports">{rows.map((r) => (
          <li key={r.id} className="report">
            <div className="row between"><strong>{r.title}</strong><span className={`pill ${r.status === 'fixed' || r.status === 'accepted' ? 'on' : r.status === 'rejected' ? 'bad' : ''}`}>{REPORT_STATUS[r.status]}</span></div>
            <p className="small muted">{r.reporter} · {fmtDateTime(r.createdAt)}</p>
            <p className="report-body">{r.body}</p>
            <div className="field"><label htmlFor={`n-${r.id}`} className="sr-only">Phản hồi cho người báo</label>
              <input id={`n-${r.id}`} className="input" placeholder={r.note ? `Phản hồi hiện tại: ${r.note}` : 'Phản hồi cho người báo (tuỳ chọn)'} value={note[r.id] ?? ''} onChange={(e) => setNote({ ...note, [r.id]: e.target.value })} maxLength={500} /></div>
            <div className="row">{(['accepted', 'fixed', 'rejected'] as ReportStatus[]).map((s) => <button key={s} className="btn btn-ghost btn-sm" disabled={r.status === s} onClick={() => set(r.id, s)}>{REPORT_STATUS[s]}</button>)}</div>
          </li>
        ))}</ul>
      )}
    </>
  );
}
