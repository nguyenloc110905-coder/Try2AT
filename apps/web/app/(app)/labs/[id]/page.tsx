'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import Button from '@/components/Button';
import HintConfirmModal from '@/components/HintConfirmModal';
import Markdown from '@/components/Markdown';
import {
  type ConfirmableHintLevel,
  countValidNoteLines,
  hasEnoughNoteLinesForL3,
  isConfirmableHintLevel,
} from '@/components/hint-confirm';
import { ApiError, api } from '@/lib/api';
import type { Hints, LabDetail } from '@/lib/types';
import { useApi } from '@/lib/use-api';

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
      <p className="muted" role="status">
        Đang tải…
      </p>
    );
  if (lab.error || !lab.data)
    return (
      <div className="notice err" role="alert">
        {lab.error?.status === 404 ? 'Không có bài này, hoặc bài đang tạm ẩn.' : lab.error?.message}{' '}
        <Link href="/labs">Về danh sách</Link>
      </div>
    );
  const d = lab.data;
  const refresh = () => {
    void lab.reload();
    if (!isCapstone) void hints.reload();
  };

  return (
    <>
      <p className="crumb">
        <Link href="/labs">Bài thực hành</Link> / Chương {d.chapter}
      </p>
      <div className="page-head">
        <h1 className="h-page">{d.title}</h1>
        <span className={d.solved ? 'pill on' : 'pill'}>{d.solved ? 'Đã giải' : 'Chưa giải'}</span>
      </div>
      <dl className="stats">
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
            <dd>Tổng hợp · {d.solved ? 'Đã hoàn thành' : 'Đang tự khám phá'}</dd>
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
              <p className="muted">Bài tổng hợp: không có đề. Hãy tự khám phá.</p>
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
          <button className="btn btn-primary" onClick={go} disabled={busy}>
            {busy ? 'Đang mở…' : 'Mở lab'}
          </button>
          {url && (
            <p className="small muted">
              Tab không tự mở?{' '}
              <a href={url} target="_blank" rel="noopener noreferrer">
                Bấm vào đây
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
      setMsg({ kind: 'err', text: 'Vui lòng nhập flag.' });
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
          ? { kind: 'ok', text: 'Chính xác! Bài này đã giải xong. Lời giải (L4) đã mở.' }
          : { kind: 'err', text: 'Chưa đúng. Kiểm tra lại chuỗi bạn lấy được.' },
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
              autoComplete="off"
              spellCheck={false}
              required
              maxLength={200}
            />
            <button className="btn btn-primary" disabled={busy}>
              {busy ? 'Đang kiểm tra…' : 'Nộp'}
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

type ConfirmTarget = {
  level: ConfirmableHintLevel;
  submitNoteForL3: boolean;
} | null;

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
  const revealKey = `try2at:hints-revealed:${id}`;
  const [note, setNote] = useState(() =>
    typeof window !== 'undefined' ? (localStorage.getItem(draftKey) ?? '') : '',
  );
  const [revealed, setRevealed] = useState<number[]>(() => {
    if (typeof window === 'undefined') return [0];
    try {
      const raw = window.sessionStorage.getItem(revealKey);
      return raw ? (JSON.parse(raw) as number[]) : [0];
    } catch {
      return [0];
    }
  });
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  function markRevealed(level: number) {
    setRevealed((prev) => {
      const next = prev.includes(level) ? prev : [...prev, level];
      try {
        window.sessionStorage.setItem(revealKey, JSON.stringify(next));
      } catch {
        // Bỏ qua khi sessionStorage bị chặn.
      }
      return next;
    });
  }

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (note) localStorage.setItem(draftKey, note);
    else localStorage.removeItem(draftKey);
  }, [draftKey, note]);

  if (error)
    return (
      <section className="panel">
        <p className="form-err">{error}</p>
      </section>
    );
  if (!data)
    return (
      <section className="panel">
        <p className="muted">Đang tải gợi ý…</p>
      </section>
    );
  if (data.capstone)
    return (
      <section className="panel">
        <h2 className="h-panel">Gợi ý</h2>
        <p className="muted">
          Bài tổng hợp không có gợi ý nội dung. Hãy dựa vào những gì bạn đã học ở các bài trước.
        </p>
      </section>
    );

  const lines = countValidNoteLines(note);
  const readyForL3 = hasEnoughNoteLinesForL3(note);

  function requestUnlockL3(e: React.FormEvent) {
    e.preventDefault();
    if (!readyForL3) {
      setMsg({
        kind: 'info',
        text: 'Cần ít nhất 3 dòng có nội dung trước khi mở gợi ý mức L3.',
      });
      return;
    }
    setMsg(null);
    setConfirmTarget({ level: 3, submitNoteForL3: true });
  }

  async function handleConfirmHint(level: ConfirmableHintLevel) {
    if (confirmTarget?.submitNoteForL3 && level === 3) {
      if (!hasEnoughNoteLinesForL3(note)) return;
      setBusy(true);
      setMsg(null);
      try {
        const r = await api<{ valid: boolean }>(`/labs/${id}/notes`, {
          method: 'POST',
          body: { text: note },
        });
        if (r.valid) {
          markRevealed(3);
          setMsg({ kind: 'ok', text: 'Đã lưu ghi chú và mở gợi ý mức L3.' });
        } else {
          setMsg({
            kind: 'info',
            text: 'Đã lưu, nhưng chưa đủ 3 dòng có nội dung nên chưa mở gợi ý mức L3.',
          });
        }
        setNote('');
        localStorage.removeItem(draftKey);
        setConfirmTarget(null);
        onChange();
      } catch (e) {
        setMsg({ kind: 'err', text: (e as ApiError).message });
        setConfirmTarget(null);
      } finally {
        setBusy(false);
      }
      return;
    }

    markRevealed(level);
    setConfirmTarget(null);
  }

  return (
    <section className="panel" aria-labelledby="gy">
      <h2 id="gy" className="h-panel">
        Thang gợi ý
      </h2>
      <ol className="hints">
        {data.levels.map((h) => {
          const confirmableLevel = isConfirmableHintLevel(h.level) ? h.level : null;
          return (
            <li key={h.level} className={h.unlocked ? 'hint open' : 'hint locked'}>
              <div className="hint-head">
                <span className="lv">L{h.level}</span>
                <strong>{h.title}</strong>
                {!h.unlocked && (
                  <span className="lock" aria-label="đang khoá">
                    🔒
                  </span>
                )}
              </div>
              {h.unlocked ? (
                confirmableLevel !== null && !revealed.includes(confirmableLevel) ? (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      setConfirmTarget({ level: confirmableLevel, submitNoteForL3: false })
                    }
                  >
                    Mở gợi ý mức L{confirmableLevel}
                  </Button>
                ) : (
                  <Markdown text={h.text ?? ''} />
                )
              ) : (
                <p className="small muted">
                  Mở khi: {h.condition?.need}.
                  {h.condition?.have ? <> Hiện tại: {h.condition.have}.</> : null}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {data.level >= 2 && data.level < 3 && (
        <form onSubmit={requestUnlockL3} className="note">
          <label htmlFor="note">
            <strong>Để mở L3:</strong> viết ít nhất 3 dòng về những gì bạn đã thử và kết quả.
          </label>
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
            <span className="small muted">{lines}/3 dòng</span>
            <Button type="submit" variant="ghost" disabled={busy || !readyForL3}>
              Mở gợi ý mức L3
            </Button>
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
      <HintConfirmModal
        level={confirmTarget?.level ?? null}
        note={confirmTarget?.submitNoteForL3 ? note : undefined}
        hasValidSavedNote={confirmTarget ? !confirmTarget.submitNoteForL3 : false}
        busy={busy}
        onConfirm={(level) => {
          void handleConfirmHint(level);
        }}
        onCancel={() => setConfirmTarget(null)}
      />
    </section>
  );
}
