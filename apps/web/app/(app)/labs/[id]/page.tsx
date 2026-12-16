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
import { DIFFICULTY_LABEL, type Difficulty, getTopicForLab } from '@/lib/topics';
import type { Hints, LabDetail } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import styles from './lab-detail.module.css';

type Msg = { kind: 'ok' | 'err' | 'info'; text: string } | null;

const DIFF_CLASS: Record<Difficulty, string> = {
  beginner: styles.diffBeginner,
  intermediate: styles.diffIntermediate,
  advanced: styles.diffAdvanced,
};

export default function LabPage() {
  const { id } = useParams<{ id: string }>();
  const lab = useApi<LabDetail>(`/labs/${id}`);
  const isCapstone = lab.data?.mode === 'capstone';
  const hints = useApi<Hints>(lab.data && !isCapstone ? `/labs/${id}/hints` : null);
  const solved = lab.data?.solved;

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
        Đang tải thông tin lab…
      </p>
    );
  if (lab.error || !lab.data)
    return (
      <div className="notice err" role="alert">
        {lab.error?.status === 404
          ? 'Không tìm thấy lab này, hoặc lab đang tạm ẩn.'
          : lab.error?.message}{' '}
        <Link href="/labs">Về danh sách chủ đề</Link>
      </div>
    );

  const d = lab.data;
  const { topic, difficulty } = getTopicForLab(d);
  const refresh = () => {
    void lab.reload();
    if (!isCapstone) void hints.reload();
  };

  const l0 = hints.data?.levels.find((h) => h.level === 0) ?? null;
  const ladderHints = hints.data?.levels.filter((h) => h.level >= 1 && h.level <= 3) ?? [];
  const solution = hints.data?.levels.find((h) => h.level === 4) ?? null;

  return (
    <div className={styles.container}>
      <p className="crumb">
        <Link href="/labs">Tất cả bài lab</Link> /{' '}
        <Link href={`/labs#${topic.slug}`}>{topic.titleVi}</Link>
      </p>

      <div className={styles.headerRow}>
        <span className={`${styles.diffPill} ${DIFF_CLASS[difficulty]}`}>
          {DIFFICULTY_LABEL[difficulty]}
        </span>
        <span className={d.solved ? 'pill on' : 'pill'}>{d.solved ? 'Đã giải' : 'Chưa giải'}</span>
      </div>

      <h1 className="h-page">Lab: {d.title}</h1>

      <section className={styles.briefBox} aria-labelledby="de">
        <h2 id="de" className="sr-only">
          Mô tả lab
        </h2>
        {d.brief ? (
          <Markdown text={d.brief} />
        ) : (
          <p className="muted">Bài thi cuối chương: tự khám phá ứng dụng và tìm flag.</p>
        )}
      </section>

      <LaunchAndSubmit
        id={d.id}
        enabled={d.launchable}
        solved={d.solved}
        solvedAt={d.progress.solvedAt}
        onChange={refresh}
      />

      <ul className={styles.metaStrip} aria-label="Thông tin phiên làm bài">
        <li>Chủ đề: {topic.titleEn}</li>
        <li>Thời gian hoạt động: {d.progress.activeMinutes} phút</li>
        <li>Lần nộp sai: {d.progress.wrongSubmits}</li>
        {!isCapstone && hints.data && <li>Gợi ý đang mở: L{hints.data.level}</li>}
      </ul>

      {!isCapstone && (
        <div className={styles.accordionStack}>
          {l0 && (
            <details className={styles.accordion}>
              <summary className={styles.accordionSummary}>
                <span className={styles.accordionTitle}>▸ Tài liệu nguyên lý (L0)</span>
                <span className={styles.accordionMeta}>Mở sẵn · Không tiết lộ lời giải</span>
              </summary>
              <div className={styles.accordionBody}>
                <Markdown text={l0.text ?? ''} />
              </div>
            </details>
          )}

          <HintsAccordion
            id={d.id}
            data={hints.data}
            levels={ladderHints}
            error={hints.error?.message}
            onChange={refresh}
          />

          <details className={styles.accordion} open={d.solved}>
            <summary className={styles.accordionSummary}>
              <span className={styles.accordionTitle}>▸ Lời giải (Solution · L4)</span>
              <span className={styles.accordionMeta}>
                {d.solved ? 'Đã mở sau khi hoàn thành' : 'Khoá cho đến khi nộp đúng flag'}
              </span>
            </summary>
            <div className={styles.accordionBody}>
              {d.solved && solution?.unlocked && solution.text ? (
                <Markdown text={solution.text} />
              ) : (
                <div className={styles.lockedSolution}>
                  Lời giải mở tự động ngay sau khi bạn nộp đúng flag để tránh tiết lộ trước khi thử.
                  Nếu đang bế tắc, mở mục <strong>Thang gợi ý (L1 – L3)</strong> ở trên.
                </div>
              )}
            </div>
          </details>
        </div>
      )}
    </div>
  );
}

function LaunchAndSubmit({
  id,
  enabled,
  solved,
  solvedAt,
  onChange,
}: {
  id: string;
  enabled: boolean;
  solved: boolean;
  solvedAt: number | null;
  onChange: () => void;
}) {
  const [busyLaunch, setBusyLaunch] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [launchErr, setLaunchErr] = useState('');

  const [flag, setFlag] = useState('');
  const [busyFlag, setBusyFlag] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  async function launch() {
    setBusyLaunch(true);
    setLaunchErr('');
    try {
      const r = await api<{ url: string }>(`/labs/${id}/launch`, { method: 'POST', body: {} });
      setUrl(r.url);
      window.open(r.url, '_blank', 'noopener');
      onChange();
    } catch (e) {
      setLaunchErr((e as ApiError).message);
    } finally {
      setBusyLaunch(false);
    }
  }

  async function submitFlag(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = flag.trim();
    if (!cleaned) {
      setMsg({ kind: 'err', text: 'Hãy nhập chuỗi flag trước khi nộp.' });
      return;
    }
    setFlag(cleaned);
    setBusyFlag(true);
    setMsg(null);
    try {
      const r = await api<{ correct: boolean }>(`/labs/${id}/submit`, {
        method: 'POST',
        body: { flag: cleaned },
      });
      setMsg(
        r.correct
          ? { kind: 'ok', text: 'Chính xác. Lab này đã hoàn thành và mục Lời giải (L4) đã mở.' }
          : { kind: 'err', text: 'Chưa đúng. Kiểm tra lại chuỗi flag bạn lấy được trong lab.' },
      );
      if (r.correct) setFlag('');
      onChange();
    } catch (e) {
      setMsg({ kind: 'err', text: (e as ApiError).message });
    } finally {
      setBusyFlag(false);
    }
  }

  return (
    <section className={styles.actionCard} aria-label="Mở lab và nộp flag">
      <div className={styles.launchRow}>
        {enabled ? (
          <button
            type="button"
            className={`btn btn-primary ${styles.launchBtn}`}
            onClick={launch}
            disabled={busyLaunch}
          >
            {busyLaunch ? 'Đang khởi tạo môi trường…' : 'Mở lab'}
          </button>
        ) : (
          <span className="muted">Loại lab này chưa sẵn sàng trên môi trường hiện tại.</span>
        )}
        <span className="small muted">
          Mở ở tab riêng · Trong lab có nút “Làm lại từ đầu” nếu muốn đặt lại dữ liệu.
        </span>
      </div>

      {url && (
        <p className="small muted" style={{ margin: 0 }}>
          Tab không tự mở?{' '}
          <a href={url} target="_blank" rel="noopener noreferrer">
            Bấm để mở môi trường lab
          </a>{' '}
          (liên kết hiệu lực 2 phút).
        </p>
      )}
      {launchErr && (
        <p className="form-err" role="alert" style={{ margin: 0 }}>
          {launchErr}
        </p>
      )}

      {solved ? (
        <div className="notice ok" role="status">
          <strong>Đã hoàn thành lab</strong>
          {solvedAt ? ` · Giải lúc ${new Date(solvedAt).toLocaleString('vi-VN')}` : ''}
        </div>
      ) : (
        <form onSubmit={submitFlag} className={styles.flagForm}>
          <label htmlFor="flag" className="sr-only">
            Nộp flag
          </label>
          <input
            id="flag"
            className={`input mono ${styles.flagInput}`}
            value={flag}
            onChange={(e) => setFlag(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text');
              if (pasted) {
                e.preventDefault();
                setFlag(pasted.trim());
              }
            }}
            placeholder="Dán chuỗi FLAG{…} để hoàn thành lab"
            autoComplete="off"
            spellCheck={false}
            required
            maxLength={200}
          />
          <button type="submit" className="btn btn-primary" disabled={busyFlag}>
            {busyFlag ? 'Đang kiểm tra…' : 'Nộp flag'}
          </button>
        </form>
      )}

      <div aria-live="polite">
        {msg && (
          <p className={msg.kind === 'ok' ? 'form-ok' : 'form-err'} style={{ margin: 0 }}>
            {msg.text}
          </p>
        )}
      </div>
    </section>
  );
}

type ConfirmTarget = {
  level: ConfirmableHintLevel;
  submitNoteForL3: boolean;
} | null;

function HintsAccordion({
  id,
  data,
  levels,
  error,
  onChange,
}: {
  id: string;
  data: Hints | null;
  levels: Hints['levels'];
  error?: string;
  onChange: () => void;
}) {
  const draftKey = `try2at:note:${id}`;
  const revealKey = `try2at:hints-revealed:${id}`;
  const [note, setNote] = useState(() =>
    typeof window !== 'undefined' ? (localStorage.getItem(draftKey) ?? '') : '',
  );
  const [revealed, setRevealed] = useState<number[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.sessionStorage.getItem(revealKey);
      return raw ? (JSON.parse(raw) as number[]) : [];
    } catch {
      return [];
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
    <details className={styles.accordion}>
      <summary className={styles.accordionSummary}>
        <span className={styles.accordionTitle}>▸ Thang gợi ý (L1 – L3)</span>
        <span className={styles.accordionMeta}>
          {data ? `Đang mở tới L${Math.min(data.level, 3)}` : 'Đang tải…'}
        </span>
      </summary>
      <div className={styles.accordionBody}>
        {error ? (
          <p className="form-err">{error}</p>
        ) : !data ? (
          <p className="muted">Đang tải gợi ý…</p>
        ) : (
          <>
            <p className="small muted">
              Mở gợi ý là một phần bình thường của quá trình học. Chọn từng mức khi bạn cần thêm
              hướng đi.
            </p>
            <ol className="hints">
              {levels.map((h) => {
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
                  <strong>Để mở L3:</strong> viết ít nhất ba dòng về những gì bạn đã thử và kết quả.
                </label>
                <textarea
                  id="note"
                  className="input"
                  rows={4}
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
          </>
        )}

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
      </div>
    </details>
  );
}
