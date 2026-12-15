'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import Markdown from '@/components/Markdown';
import { ApiError, api } from '@/lib/api';
import type { Hints, LabDetail } from '@/lib/types';
import { useApi } from '@/lib/use-api';

type Msg = { kind: 'ok' | 'err' | 'info'; text: string } | null;

export default function LabPage() {
  const { id } = useParams<{ id: string }>();
  const lab = useApi<LabDetail>(`/labs/${id}`);
  const isCapstone = lab.data?.mode === 'capstone';
  const hints = useApi<Hints>(lab.data && !isCapstone ? `/labs/${id}/hints` : null);
  const steps = useApi<{ count: number }>(lab.data && isCapstone ? `/labs/${id}/steps` : null);
  const solved = lab.data?.solved;

  // PAG-045 / CAP-024: Cập nhật đồng hồ bước capstone tự động mỗi 5 giây mà không tải lại trang.
  useEffect(() => {
    if (!isCapstone || solved) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void steps.reload();
    }, 5_000);
    return () => clearInterval(t);
  }, [isCapstone, solved, steps]);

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
            <dt>Bước đã đạt</dt>
            <dd>{steps.data?.count ?? 0}</dd>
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
          <LabExtras id={d.id} solved={d.solved} />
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

function LabExtras({ id, solved }: { id: string; solved: boolean }) {
  const [wu, setWu] = useState('');
  const [fb, setFb] = useState('');
  const [msg, setMsg] = useState<Msg>(null);

  async function sendWriteup(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api(`/labs/${id}/writeup`, { method: 'POST', body: { content: wu } });
      setWu('');
      setMsg({ kind: 'ok', text: 'Đã gửi writeup của bạn vào hàng chờ duyệt.' });
    } catch (ex) {
      setMsg({ kind: 'err', text: (ex as ApiError).message });
    }
  }

  async function sendFeedback(kind: 'feedback' | 'broken') {
    if (!fb.trim()) return;
    try {
      await api(`/labs/${id}/feedback`, { method: 'POST', body: { kind, message: fb } });
      setFb('');
      setMsg({ kind: 'ok', text: 'Đã ghi nhận phản hồi.' });
    } catch (ex) {
      setMsg({ kind: 'err', text: (ex as ApiError).message });
    }
  }

  return (
    <section className="panel" aria-labelledby="extra-h">
      <h2 id="extra-h" className="h-panel">
        Phản hồi &amp; Writeup
      </h2>
      {solved && (
        <form onSubmit={sendWriteup} className="stack">
          <label htmlFor="my-wu">Chia sẻ writeup của bạn (sau khi giải):</label>
          <textarea
            id="my-wu"
            className="input"
            rows={4}
            value={wu}
            onChange={(e) => setWu(e.target.value)}
            placeholder="Cách tôi tìm ra lỗ hổng và khai thác…"
          />
          <button className="btn btn-ghost" disabled={wu.trim().length < 20}>
            Gửi writeup
          </button>
        </form>
      )}
      <div className="row" style={{ marginTop: '12px' }}>
        <label htmlFor="lab-fb" className="sr-only">
          Góp ý hoặc báo hỏng
        </label>
        <input
          id="lab-fb"
          className="input"
          value={fb}
          onChange={(e) => setFb(e.target.value)}
          placeholder="Góp ý hoặc báo lab gặp sự cố…"
        />
        <button type="button" className="btn btn-ghost" onClick={() => sendFeedback('feedback')}>
          Gửi góp ý
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => sendFeedback('broken')}>
          Báo lab hỏng
        </button>
      </div>
      {msg && <p className={msg.kind === 'ok' ? 'form-ok' : 'form-err'}>{msg.text}</p>}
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
                <span className="lock" aria-label="đang khoá">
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
            <button className="btn btn-ghost" disabled={busy || !note.trim()}>
              Lưu ghi chú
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
