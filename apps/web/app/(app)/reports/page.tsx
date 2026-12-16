'use client';
import { useState } from 'react';
import { ApiError, api } from '../../../lib/api';
import { REPORT_STATUS, fmtDateTime } from '../../../lib';
import type { ReportRow } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';
import { EmptyState, PageSkeleton, useToast } from '../../../components/ui';

export default function ReportsPage() {
  const toast = useToast();
  const { data, loading, reload } = useApi<ReportRow[]>('/reports');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { await api('/reports', { method: 'POST', body: { title, body } }); toast('Đã gửi. Cảm ơn bạn!', 'ok'); setTitle(''); setBody(''); void reload(); }
    catch (err) { toast((err as ApiError).message, 'err'); } finally { setBusy(false); }
  }

  return (
    <>
      <div className="page-head"><h1 className="h-page">Báo lỗi portal</h1></div>
      <p className="muted lead-sm">Portal nằm ngoài phạm vi tấn công của các bài lab, nhưng nếu bạn tình cờ thấy lỗi (giao diện hỏng, hành vi lạ, thậm chí lỗ hổng), hãy báo tại đây. Người đứng lớp sẽ ghi nhận công của bạn. Lỗi của <em>bài lab</em> thì báo trực tiếp cho người đứng lớp.</p>

      <section className="panel" aria-labelledby="gui">
        <h2 id="gui" className="h-panel">Gửi báo cáo</h2>
        <form onSubmit={send} className="stack-form">
          <div className="field"><label htmlFor="t">Tiêu đề</label><input id="t" className="input" value={title} onChange={(e) => setTitle(e.target.value)} minLength={3} maxLength={100} required placeholder="Ví dụ: Nút Nộp bị mờ sau khi giải xong" /></div>
          <div className="field"><label htmlFor="b">Mô tả (cách tái hiện, bạn thấy gì)</label><textarea id="b" className="input" rows={5} value={body} onChange={(e) => setBody(e.target.value)} minLength={10} maxLength={2000} required /></div>
          <div><button className="btn btn-primary" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi báo cáo'}</button></div>
        </form>
      </section>

      <section className="chap" aria-labelledby="cua">
        <h2 id="cua" className="h-chap">Báo cáo của bạn</h2>
        {loading ? <PageSkeleton rows={1} /> : (data ?? []).length === 0 ? <EmptyState title="Bạn chưa gửi báo cáo nào" /> : (
          <ul className="reports">{data!.map((r) => (
            <li key={r.id} className="report"><div className="row between"><strong>{r.title}</strong><span className={`pill ${r.status === 'fixed' || r.status === 'accepted' ? 'on' : r.status === 'rejected' ? 'bad' : ''}`}>{REPORT_STATUS[r.status]}</span></div>
              <p className="muted small">{r.body}</p>
              {r.note && <p className="report-note"><strong>Phản hồi:</strong> {r.note}</p>}
              <p className="small muted">{fmtDateTime(r.createdAt)}</p></li>
          ))}</ul>
        )}
      </section>
    </>
  );
}
