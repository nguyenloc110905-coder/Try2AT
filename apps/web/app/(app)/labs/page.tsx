'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { PageSkeleton, EmptyState } from '../../../components/ui';
import { DIFFICULTY } from '../../../lib';
import type { LabSummary } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';

type Status = 'all' | 'todo' | 'doing' | 'done';
const STATUS: [Status, string][] = [['all', 'Tất cả'], ['todo', 'Chưa bắt đầu'], ['doing', 'Đang làm'], ['done', 'Đã giải']];
const statusOf = (l: LabSummary): Status => (l.solved ? 'done' : l.started ? 'doing' : 'todo');

export default function LabsPage() {
  const { data, error, loading, reload } = useApi<LabSummary[]>('/labs');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<Status>('all');
  const [tag, setTag] = useState('');
  const labs = data ?? [];
  const tags = useMemo(() => [...new Set(labs.flatMap((l) => l.tags))].sort(), [labs]);
  const shown = labs.filter((l) => (status === 'all' || statusOf(l) === status) && (!tag || l.tags.includes(tag)) && l.title.toLowerCase().includes(q.trim().toLowerCase()));
  const chapters = [...new Set(shown.map((l) => l.chapter))].sort((a, b) => a - b);

  if (loading) return <PageSkeleton />;
  if (error) return <div className="notice err" role="alert">{error.message} <button className="link" onClick={reload}>Thử lại</button></div>;

  return (
    <>
      <div className="page-head">
        <h1 className="h-page">Bài thực hành</h1>
        <p className="muted">Đã giải {labs.filter((l) => l.solved).length}/{labs.length} bài đang mở.</p>
      </div>

      {labs.length > 0 && (
        <div className="filters">
          <label className="sr-only" htmlFor="q">Tìm bài</label>
          <input id="q" className="input search" placeholder="Tìm bài…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="chips" role="group" aria-label="Lọc theo trạng thái">
            {STATUS.map(([k, label]) => <button key={k} className={status === k ? 'chip on' : 'chip'} aria-pressed={status === k} onClick={() => setStatus(k)}>{label}</button>)}
          </div>
          {tags.length > 0 && (
            <div className="chips" role="group" aria-label="Lọc theo chủ đề">
              {tags.map((t) => <button key={t} className={tag === t ? 'chip on' : 'chip'} aria-pressed={tag === t} onClick={() => setTag(tag === t ? '' : t)}>{t}</button>)}
            </div>
          )}
        </div>
      )}

      {labs.length === 0 ? <EmptyState title="Chưa có bài nào đang mở">Quay lại sau nhé.</EmptyState>
        : shown.length === 0 ? <EmptyState title="Không có bài nào khớp bộ lọc" action={<button className="btn btn-ghost btn-sm" onClick={() => { setQ(''); setStatus('all'); setTag(''); }}>Xoá bộ lọc</button>} />
        : chapters.map((c) => (
          <section key={c} aria-labelledby={`ch${c}`} className="chap">
            <h2 id={`ch${c}`} className="h-chap">Chương {c}</h2>
            <ul className="labs">
              {shown.filter((l) => l.chapter === c).map((l) => (
                <li key={l.id}>
                  <Link href={`/labs/${l.id}`} className={l.locked ? 'lab-row locked' : 'lab-row'}>
                    <div>
                      <strong>{l.locked && <span aria-label="đang khoá">🔒 </span>}{l.title}</strong>
                      <div className="tags">
                        {l.difficulty && <span className={`tag d-${l.difficulty}`}>{DIFFICULTY[l.difficulty]}</span>}
                        {l.minutes && <span className="tag">~{l.minutes} phút</span>}
                        {l.mode === 'capstone' ? <span className="tag">Bài tổng hợp</span> : l.tags.map((t) => <span className="tag" key={t}>{t}</span>)}
                      </div>
                      {l.locked && <p className="small muted lock-note">Cần giải trước: {l.requires.map((r) => r.title).join(', ')}</p>}
                    </div>
                    <span className={l.solved ? 'pill on' : 'pill'}>{l.solved ? 'Đã giải' : l.locked ? 'Đang khoá' : l.started ? 'Đang làm' : 'Chưa bắt đầu'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </>
  );
}
