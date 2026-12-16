'use client';
import { useState } from 'react';
import Markdown from '../../../../components/Markdown';
import { EmptyState, PageSkeleton, useToast } from '../../../../components/ui';
import { fmtDateTime } from '../../../../lib';
import { ApiError, api } from '../../../../lib/api';
import type { Announcement } from '../../../../lib/types';
import { useApi } from '../../../../lib/use-api';

export default function AnnouncementsPage() {
  const toast = useToast();
  const { data, loading, reload } = useApi<Announcement[]>('/announcements');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);

  async function post(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { await api('/staff/announcements', { method: 'POST', body: { title, body } }); toast('Đã đăng thông báo', 'ok'); setTitle(''); setBody(''); void reload(); }
    catch (err) { toast((err as ApiError).message, 'err'); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    try { await fetch(`/api/staff/announcements/${id}`, { method: 'DELETE', headers: { 'x-requested-with': 'fetch' } }); toast('Đã xoá', 'ok'); setConfirm(null); void reload(); }
    catch { toast('Không xoá được', 'err'); }
  }

  return (
    <>
      <section className="panel" aria-labelledby="dang">
        <h2 id="dang" className="h-panel">Đăng thông báo cho cả lớp</h2>
        <form onSubmit={post} className="stack-form">
          <div className="field"><label htmlFor="t">Tiêu đề</label><input id="t" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required /></div>
          <div className="field"><label htmlFor="b">Nội dung (hỗ trợ <code>`mã`</code> và <strong>**đậm**</strong>)</label><textarea id="b" className="input" rows={4} value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} required /></div>
          <div><button className="btn btn-primary" disabled={busy || !title.trim() || !body.trim()}>{busy ? 'Đang đăng…' : 'Đăng thông báo'}</button></div>
        </form>
        <p className="small muted">Thông báo hiện trên trang chủ của mọi người (tối đa 3 mục mới nhất).</p>
      </section>
      <section className="chap" aria-labelledby="gan">
        <h2 id="gan" className="h-chap">Đã đăng</h2>
        {loading ? <PageSkeleton rows={1} /> : (data ?? []).length === 0 ? <EmptyState title="Chưa có thông báo nào" /> : data!.map((a) => (
          <article key={a.id} className="news-item">
            <div className="row between"><h3>{a.title}</h3>
              {confirm === a.id ? <span><button className="btn btn-danger btn-sm" onClick={() => remove(a.id)}>Xác nhận xoá</button> <button className="link" onClick={() => setConfirm(null)}>Huỷ</button></span>
                : <button className="btn btn-ghost btn-sm" onClick={() => setConfirm(a.id)}>Xoá</button>}</div>
            <Markdown text={a.body} /><p className="small muted">{a.createdBy} · {fmtDateTime(a.createdAt)}</p>
          </article>
        ))}
      </section>
    </>
  );
}
