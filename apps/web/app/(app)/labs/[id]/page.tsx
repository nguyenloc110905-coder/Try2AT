'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import Markdown from '@/components/Markdown';
import { ApiError, api } from '@/lib/api';
import type { Hints, LabDetail } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { UI_LABELS, UI_MESSAGES } from '@/lib/ux-copy';

type Msg = { kind: 'ok' | 'err' | 'info'; text: string } | null;

export default function LabPage() {
  const { id } = useParams<{ id: string }>();
  const lab = useApi<LabDetail>(`/labs/${id}`);
  const isCapstone = lab.data?.mode === 'capstone';
  const hints = useApi<Hints>(lab.data && !isCapstone ? `/labs/${id}/hints` : null);
  const solved = lab.data?.solved;

  // Báo hoạt động để tính thời gian làm bài (mở L2). Chỉ khi tab đang hiển thị.
  useEffect(() => {
    if (solved || !lab.data) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible')
        void api(`/labs/${id}/heartbeat`, { method: 'POST', body: {} }).catch(() => {});
    }, 60_000);
    return () => clearInterval(t);
  }, [id, solved, lab.data]);

  if (lab.loading)
    return (
      <p className="muted" role="status" aria-live="polite" aria-busy="true">
        {UI_MESSAGES.loadingLabDetail}
      </p>
    );
  if (lab.error || !lab.data)
    return (
      <div className="notice err" role="alert">
        {lab.error?.status === 404
          ? UI_MESSAGES.errorLabNotFound
          : (lab.error?.message ?? UI_MESSAGES.errorGenericFallback)}{' '}
        <Link href="/labs" className="link">
          {UI_LABELS.viewLabsList}
        </Link>
      </div>
    );
  const d = lab.data;
  const refresh = () => {
    void lab.reload();
    if (!isCapstone) void hints.reload();
  };

  return (
    <>
      <nav aria-label={UI_LABELS.breadcrumbNav} className="crumb">
        <Link href="/labs">Bài thực hành</Link> / Chương {d.chapter}
      </nav>
      <div className="page-head">
        <h1 className="h-page">{d.title}</h1>
        <span className={d.solved ? 'pill on' : 'pill'}>{d.solved ? 'Đã giải' : 'Chưa giải'}</span>
      </div>
      <dl className="stats" aria-label={UI_LABELS.labStats}>
        <div>
          <dt>Thời gian hoạt động</dt>
          <dd>{d.progress.activeMinutes} phút</dd>
        </div>
        <div>
          <dt>Lần nộp sai</dt>
          <dd>{d.progress.wrongSubmits}</dd>
        </div>
        {isCapstone && (
          <div>
            <dt>Chế độ</dt>
            <dd>
              {UI_LABELS.capstoneLabel} · {d.solved ? 'Đã hoàn thành' : 'Đang tự khám phá'}
            </dd>
          </div>
        )}
        {!isCapstone && (
          <div>
            <dt>Mức gợi ý đang mở</dt>
            <dd>{hints.data ? `L${hints.data.level}` : '…'}</dd>
          </div>
        )}
      </dl>

      <div className="lab-grid">
        <div className="stack">
          <section className="panel" aria-labelledby="de">
            <h2 id="de" className="h-panel">
              Đề bài
            </h2>
            {d.brief ? (
              <Markdown text={d.brief} />
            ) : (
              <p className="muted">
                {UI_LABELS.capstoneLabel}: không có đề hướng dẫn. Hãy tự khảo sát và tìm lỗ hổng.
              </p>
            )}
          </section>
          <Launch id={d.id} enabled={d.launchable} onLaunched={refresh} />
          <Submit id={d.id} solved={d.solved} solvedAt={d.progress.solvedAt} onDone={refresh} />
        </div>
        {!isCapstone && (
          <div className="stack">
            <HintsPanel
              id={d.id}
              data={hints.data}
              error={hints.error?.message}
              onChange={refresh}
            />
          </div>
        )}
      </div>
    </>
  );
}

function Launch({
  id,
  enabled,
  onLaunched,
}: {
  id: string;
  enabled: boolean;
  onLaunched: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState('');
  async function go() {
    setBusy(true);
    setErr('');
    try {
      const r = await api<{ url: string }>(`/labs/${id}/launch`, { method: 'POST', body: {} });
      setUrl(r.url);
      window.open(r.url, '_blank', 'noopener');
      onLaunched();
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel" aria-labelledby="mo">
      <h2 id="mo" className="h-panel">
        Môi trường lab
      </h2>
      {enabled ? (
        <>
          <p className="muted">
            Lab mở ở một tab riêng. Chỉ tấn công ứng dụng trong tab đó, không tấn công portal.
          </p>
          <button type="button" className="btn btn-primary" onClick={go} disabled={busy}>
            {busy ? UI_LABELS.openingLab : UI_LABELS.openLab}
          </button>
          {url && (
            <p className="small muted">
              Tab không tự mở?{' '}
              <a href={url} target="_blank" rel="noopener noreferrer" className="link">
                {UI_LABELS.openLabNewTab}
              </a>{' '}
              (liên kết dùng được trong 2 phút).
            </p>
          )}
          <p className="small muted">Làm hỏng dữ liệu? Trong lab có nút “Làm lại từ đầu”.</p>
        </>
      ) : (
        <p className="muted">Loại lab này chưa được hỗ trợ.</p>
      )}
      {err && (
        <p className="form-err" role="alert">
          {err}
        </p>
      )}
    </section>
  );
}

function Submit({
  id,
  solved,
  solvedAt,
  onDone,
}: {
  id: string;
  solved: boolean;
  solvedAt: number | null;
  onDone: () => void;
}) {
  const [flag, setFlag] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = flag.trim();
    if (!cleaned) {
      setMsg({ kind: 'err', text: UI_MESSAGES.flagEmptyError });
      return;
    }
    setFlag(cleaned);
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ correct: boolean }>(`/labs/${id}/submit`, {
        method: 'POST',
        body: { flag: cleaned },
      });
      setMsg(
        r.correct
          ? { kind: 'ok', text: UI_MESSAGES.flagCorrect }
          : { kind: 'err', text: UI_MESSAGES.flagIncorrect },
      );
      if (r.correct) setFlag('');
      onDone();
    } catch (e) {
      setMsg({ kind: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="nop">
      <h2 id="nop" className="h-panel">
        Nộp flag
      </h2>
      {solved ? (
        <div className="notice ok" role="status">
          <strong>Đã hoàn thành</strong>
          {solvedAt ? ` · Giải lúc ${new Date(solvedAt).toLocaleString('vi-VN')}` : ''}
        </div>
      ) : (
        <>
          <form onSubmit={submit} className="row">
            <label htmlFor="flag" className="sr-only">
              Flag
            </label>
            <input
              id="flag"
              className="input mono"
              value={flag}
              onChange={(e) => setFlag(e.target.value)}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text');
                if (pasted) {
                  e.preventDefault();
                  setFlag(pasted.trim());
                }
              }}
              placeholder="FLAG{…}"
              aria-invalid={msg?.kind === 'err' ? true : undefined}
              autoComplete="off"
              spellCheck={false}
              required
              maxLength={200}
            />
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? UI_LABELS.checkingFlag : UI_LABELS.submitFlag}
            </button>
          </form>
          <p className="small muted">Tối đa 10 lần mỗi 5 phút. Mỗi người có flag riêng.</p>
        </>
      )}
      <div aria-live="polite">
        {msg && <p className={msg.kind === 'ok' ? 'form-ok' : 'form-err'}>{msg.text}</p>}
      </div>
    </section>
  );
}

function HintsPanel({
  id,
  data,
  error,
  onChange,
}: {
  id: string;
  data: Hints | null;
  error?: string;
  onChange: () => void;
}) {
  const draftKey = `try2at:note:${id}`;
  const [note, setNote] = useState(() =>
    typeof window !== 'undefined' ? (localStorage.getItem(draftKey) ?? '') : '',
  );
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (note) localStorage.setItem(draftKey, note);
    else localStorage.removeItem(draftKey);
  }, [draftKey, note]);

  if (error)
    return (
      <section className="panel" aria-labelledby="gy-err">
        <h2 id="gy-err" className="h-panel">
          Thang gợi ý
        </h2>
        <p className="form-err" role="alert">
          {error}{' '}
          <button type="button" className="link" onClick={onChange}>
            {UI_LABELS.reloadHints}
          </button>
        </p>
      </section>
    );
  if (!data)
    return (
      <section className="panel" aria-labelledby="gy-loading">
        <h2 id="gy-loading" className="h-panel">
          Thang gợi ý
        </h2>
        <p className="muted" role="status" aria-live="polite" aria-busy="true">
          {UI_MESSAGES.loadingHints}
        </p>
      </section>
    );
  if (data.capstone)
    return (
      <section className="panel" aria-labelledby="gy-cap">
        <h2 id="gy-cap" className="h-panel">
          Gợi ý
        </h2>
        <p className="muted">
          {UI_LABELS.capstoneLabel} không có gợi ý nội dung. Hãy dựa vào những gì bạn đã học ở các
          lab trước.
        </p>
      </section>
    );

  const lines = note.split('\n').filter((l) => l.trim().length > 3).length;
  async function saveNote(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ valid: boolean }>(`/labs/${id}/notes`, {
        method: 'POST',
        body: { text: note },
      });
      setMsg(
        r.valid
          ? { kind: 'ok', text: 'Đã lưu. Nếu đủ điều kiện, mức tiếp theo đã mở.' }
          : {
              kind: 'info',
              text: 'Đã lưu, nhưng chưa đủ 3 dòng có nội dung nên chưa tính để mở gợi ý.',
            },
      );
      setNote('');
      localStorage.removeItem(draftKey);
      onChange();
    } catch (e) {
      setMsg({ kind: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="gy">
      <h2 id="gy" className="h-panel">
        Thang gợi ý
      </h2>
      <ol className="hints">
        {data.levels.map((h) => (
          <li key={h.level} className={h.unlocked ? 'hint open' : 'hint locked'}>
            <div className="hint-head">
              <span className="lv">L{h.level}</span>
              <strong>{h.title}</strong>
              {!h.unlocked && (
                <span className="lock" aria-label="Đang khoá">
                  🔒
                </span>
              )}
            </div>
            {h.unlocked ? (
              <Markdown text={h.text ?? ''} />
            ) : (
              <p className="small muted">
                Mở khi: {h.condition?.need}.
                {h.condition?.have ? <> Hiện tại: {h.condition.have}.</> : null}
              </p>
            )}
          </li>
        ))}
      </ol>
      {data.level >= 2 && data.level < 3 && (
        <form onSubmit={saveNote} className="note">
          <label htmlFor="note">
            <strong>Để mở L3:</strong> viết ít nhất 3 dòng về những gì bạn đã thử và kết quả.
          </label>
          <p className="small muted">{UI_MESSAGES.notePurposeHint}</p>
          <textarea
            id="note"
            className="input"
            rows={5}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={4000}
            placeholder={'Đã thử …\nKết quả …\nTôi nghĩ vì …'}
          />
          <div className="row between">
            <span className="small muted">
              {lines}/3 dòng · {note.length}/4000 ký tự
            </span>
            <button type="submit" className="btn btn-ghost" disabled={busy || !note.trim()}>
              {busy ? UI_LABELS.savingNote : UI_LABELS.saveNote}
            </button>
          </div>
        </form>
      )}
      <div aria-live="polite">
        {msg && (
          <p
            className={
              msg.kind === 'ok' ? 'form-ok' : msg.kind === 'err' ? 'form-err' : 'muted small'
            }
          >
            {msg.text}
          </p>
        )}
      </div>
    </section>
  );
}
