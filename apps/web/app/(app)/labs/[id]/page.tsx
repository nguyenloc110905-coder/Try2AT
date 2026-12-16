'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import Markdown from '../../../../components/Markdown';
import { ApiError, api } from '../../../../lib/api';
import { DIFFICULTY } from '../../../../lib';
import type { Hints, LabDetail } from '../../../../lib/types';
import { PageSkeleton, useToast } from '../../../../components/ui';
import { useApi } from '../../../../lib/use-api';

type Msg = { kind: 'ok' | 'err' | 'info'; text: string } | null;

export default function LabPage() {
  const { id } = useParams<{ id: string }>();
  const lab = useApi<LabDetail>(`/labs/${id}`);
  const hints = useApi<Hints>(`/labs/${id}/hints`);
  const solved = lab.data?.solved;

  // Báo hoạt động để tính thời gian làm bài (mở L2). Chỉ khi tab đang hiển thị.
  useEffect(() => {
    if (solved || !lab.data) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') void api(`/labs/${id}/heartbeat`, { method: 'POST', body: {} }).catch(() => {}); }, 60_000);
    return () => clearInterval(t);
  }, [id, solved, lab.data]);

  if (lab.loading) return <PageSkeleton />;
  if (lab.error || !lab.data) return (
    <div className="notice err" role="alert">{lab.error?.status === 404 ? 'Không có bài này, hoặc bài đang tạm ẩn.' : lab.error?.message}{' '}
      <Link href="/labs">Về danh sách</Link></div>
  );
  const d = lab.data;
  const refresh = () => { void lab.reload(); void hints.reload(); };

  return (
    <>
      <p className="crumb"><Link href="/labs">Bài thực hành</Link> / Chương {d.chapter}</p>
      <div className="page-head">
        <h1 className="h-page">{d.title}</h1>
        <span className={d.solved ? 'pill on' : 'pill'}>{d.solved ? 'Đã giải' : d.locked ? 'Đang khoá' : 'Chưa giải'}</span>
      </div>
      <div className="tags meta-tags">
        {d.difficulty && <span className={`tag d-${d.difficulty}`}>{DIFFICULTY[d.difficulty]}</span>}
        {d.minutes && <span className="tag">~{d.minutes} phút</span>}
        {d.tags.map((t) => <span className="tag" key={t}>{t}</span>)}
      </div>
      {d.locked && <div className="notice" role="status">🔒 Bài này đang khoá. Hãy giải trước: <strong>{d.requires.map((r) => r.title).join(', ')}</strong>.</div>}
      <dl className="stats">
        <div><dt>Thời gian hoạt động</dt><dd>{d.progress.activeMinutes} phút</dd></div>
        <div><dt>Lần nộp sai</dt><dd>{d.progress.wrongSubmits}</dd></div>
        <div><dt>Mức gợi ý đang mở</dt><dd>{d.mode === 'capstone' ? 'Không có' : hints.data ? `L${hints.data.level}` : '…'}</dd></div>
      </dl>

      <div className="lab-grid">
        <div className="stack">
          <section className="panel" aria-labelledby="de">
            <h2 id="de" className="h-panel">Đề bài</h2>
            {d.locked ? <p className="muted">Đề bài sẽ hiện khi bạn mở khoá bài này.</p> : d.brief ? <Markdown text={d.brief} /> : <p className="muted">Bài tổng hợp: không có đề. Hãy tự khám phá.</p>}
          </section>
          {d.objectives.length > 0 && (
            <section className="panel" aria-labelledby="mt">
              <h2 id="mt" className="h-panel">Bạn sẽ học được</h2>
              <ul className="checks">{d.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
            </section>
          )}
          <Launch id={d.id} enabled={d.launchable} onLaunched={refresh} />
          <Submit id={d.id} solved={d.solved} onDone={refresh} />
          {d.solved && <FeedbackCard id={d.id} />}
        </div>
        <div className="stack">
          <HintsPanel id={d.id} data={hints.data} error={hints.error?.message} onChange={refresh} />
        </div>
      </div>
    </>
  );
}

function Launch({ id, enabled, onLaunched }: { id: string; enabled: boolean; onLaunched: () => void }) {
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState('');
  async function go() {
    setBusy(true); setErr('');
    try {
      const r = await api<{ url: string }>(`/labs/${id}/launch`, { method: 'POST', body: {} });
      setUrl(r.url); window.open(r.url, '_blank', 'noopener'); onLaunched();
    } catch (e) { setErr((e as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <section className="panel" aria-labelledby="mo">
      <h2 id="mo" className="h-panel">Môi trường lab</h2>
      {enabled ? (
        <>
          <p className="muted">Lab mở ở một tab riêng. Chỉ tấn công ứng dụng trong tab đó, không tấn công portal.</p>
          <button className="btn btn-primary" onClick={go} disabled={busy}>{busy ? 'Đang mở…' : 'Mở lab'}</button>
          {url && <p className="small muted">Tab không tự mở? <a href={url} target="_blank" rel="noopener noreferrer">Bấm vào đây</a> (liên kết dùng được trong 2 phút).</p>}
          <p className="small muted">Làm hỏng dữ liệu? Trong lab có nút “Làm lại từ đầu”.</p>
        </>
      ) : <p className="muted">Loại lab này chưa được hỗ trợ.</p>}
      {err && <p className="form-err" role="alert">{err}</p>}
    </section>
  );
}

function Submit({ id, solved, onDone }: { id: string; solved: boolean; onDone: () => void }) {
  const [flag, setFlag] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const r = await api<{ correct: boolean }>(`/labs/${id}/submit`, { method: 'POST', body: { flag } });
      setMsg(r.correct ? { kind: 'ok', text: 'Chính xác! Bài này đã giải xong. Lời giải (L4) đã mở.' } : { kind: 'err', text: 'Chưa đúng. Kiểm tra lại chuỗi bạn lấy được.' });
      if (r.correct) setFlag('');
      onDone();
    } catch (e) { setMsg({ kind: 'err', text: (e as ApiError).message }); } finally { setBusy(false); }
  }
  return (
    <section className="panel" aria-labelledby="nop">
      <h2 id="nop" className="h-panel">Nộp flag</h2>
      <form onSubmit={submit} className="row">
        <label htmlFor="flag" className="sr-only">Flag</label>
        <input id="flag" className="input mono" value={flag} onChange={(e) => setFlag(e.target.value)} placeholder="FLAG{…}" autoComplete="off" spellCheck={false} required maxLength={200} />
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Đang kiểm tra…' : 'Nộp'}</button>
      </form>
      <p className="small muted">{solved ? 'Bạn đã giải bài này. Vẫn có thể nộp lại.' : 'Tối đa 10 lần mỗi 5 phút. Mỗi người có flag riêng.'}</p>
      <div aria-live="polite">{msg && <p className={msg.kind === 'ok' ? 'form-ok' : 'form-err'}>{msg.text}</p>}</div>
    </section>
  );
}

function HintsPanel({ id, data, error, onChange }: { id: string; data: Hints | null; error?: string; onChange: () => void }) {
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  if (error) return <section className="panel"><p className="form-err">{error}</p></section>;
  if (!data) return <section className="panel"><p className="muted">Đang tải gợi ý…</p></section>;
  if (data.capstone) return (
    <section className="panel"><h2 className="h-panel">Gợi ý</h2>
      <p className="muted">Bài tổng hợp không có gợi ý nội dung. Hãy dựa vào những gì bạn đã học ở các bài trước.</p></section>
  );

  const lines = note.split('\n').filter((l) => l.trim().length > 3).length;
  async function saveNote(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const r = await api<{ valid: boolean }>(`/labs/${id}/notes`, { method: 'POST', body: { text: note } });
      setMsg(r.valid ? { kind: 'ok', text: 'Đã lưu. Nếu đủ điều kiện, mức tiếp theo đã mở.' } : { kind: 'info', text: 'Đã lưu, nhưng chưa đủ 3 dòng có nội dung nên chưa tính để mở gợi ý.' });
      setNote(''); onChange();
    } catch (e) { setMsg({ kind: 'err', text: (e as ApiError).message }); } finally { setBusy(false); }
  }

  return (
    <section className="panel" aria-labelledby="gy">
      <h2 id="gy" className="h-panel">Thang gợi ý</h2>
      <ol className="hints">
        {data.levels.map((h) => (
          <li key={h.level} className={h.unlocked ? 'hint open' : 'hint locked'}>
            <div className="hint-head"><span className="lv">L{h.level}</span><strong>{h.title}</strong>{!h.unlocked && <span className="lock" aria-label="đang khoá">🔒</span>}</div>
            {h.unlocked ? <Markdown text={h.text ?? ''} /> : (
              <p className="small muted">Mở khi: {h.condition?.need}.{h.condition?.have ? <> Hiện tại: {h.condition.have}.</> : null}</p>
            )}
          </li>
        ))}
      </ol>
      {data.level >= 2 && data.level < 3 && (
        <form onSubmit={saveNote} className="note">
          <label htmlFor="note"><strong>Để mở L3:</strong> viết ít nhất 3 dòng về những gì bạn đã thử và kết quả.</label>
          <textarea id="note" className="input" rows={5} value={note} onChange={(e) => setNote(e.target.value)} maxLength={4000} placeholder={'Đã thử …\nKết quả …\nTôi nghĩ vì …'} />
          <div className="row between"><span className="small muted">{lines}/3 dòng</span><button className="btn btn-ghost" disabled={busy || !note.trim()}>Lưu ghi chú</button></div>
        </form>
      )}
      <div aria-live="polite">{msg && <p className={msg.kind === 'ok' ? 'form-ok' : msg.kind === 'err' ? 'form-err' : 'muted small'}>{msg.text}</p>}</div>
    </section>
  );
}

const SCALE = ['Rất dễ', 'Dễ', 'Vừa', 'Khó', 'Rất khó'];

function FeedbackCard({ id }: { id: string }) {
  const toast = useToast();
  const mine = useApi<{ difficulty: number; comment?: string } | null>(`/labs/${id}/feedback`);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const saved = mine.data;
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!rating) return; setBusy(true);
    try { await api(`/labs/${id}/feedback`, { method: 'POST', body: { difficulty: rating, ...(comment.trim() ? { comment } : {}) } }); toast('Cảm ơn bạn đã đánh giá!', 'ok'); void mine.reload(); }
    catch (e) { toast((e as ApiError).message, 'err'); } finally { setBusy(false); }
  }
  if (mine.loading) return null;
  if (saved) return <section className="panel"><h2 className="h-panel">Đánh giá của bạn</h2><p className="muted small">Bạn đã đánh giá bài này là <strong>{SCALE[saved.difficulty - 1]}</strong>. Cảm ơn bạn, ý kiến giúp chỉnh độ khó cho đúng.</p></section>;
  return (
    <section className="panel" aria-labelledby="dg">
      <h2 id="dg" className="h-panel">Bài này khó cỡ nào với bạn?</h2>
      <form onSubmit={save}>
        <div className="scale" role="radiogroup" aria-labelledby="dg">
          {SCALE.map((label, i) => <button type="button" key={label} role="radio" aria-checked={rating === i + 1} className={rating === i + 1 ? 'chip on' : 'chip'} onClick={() => setRating(i + 1)}>{label}</button>)}
        </div>
        <label htmlFor="cm" className="sr-only">Nhận xét</label>
        <textarea id="cm" className="input" rows={3} maxLength={1000} placeholder="Chỗ nào làm bạn vướng, đề có chỗ nào chưa rõ? (tuỳ chọn)" value={comment} onChange={(e) => setComment(e.target.value)} />
        <div className="row between"><span className="small muted">Người đứng lớp đọc được, dùng để chỉnh độ khó.</span><button className="btn btn-ghost" disabled={busy || !rating}>Gửi đánh giá</button></div>
      </form>
    </section>
  );
}
