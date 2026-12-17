'use client';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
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
  apprentice: styles.diffBeginner,
  practitioner: styles.diffIntermediate,
  expert: styles.diffAdvanced,
};

const ENGLISH_BRIEF_OVERRIDES: Record<string, string> = {
  'ch01-orders-idor': `This lab runs **MiniMart**, a small e-commerce application with an access control vulnerability in how order details are retrieved.

You have a regular customer account: \`alice\` / \`alice123\`.

To solve the lab, inspect how the application fetches orders, retrieve another customer's order containing your personal \`FLAG{...}\`, and submit it below. Only test inside the assigned MiniMart lab tab.`,
};

export default function LabPage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const isMystery = searchParams.get('mystery') === '1';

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
        Loading lab details…
      </p>
    );
  if (lab.error || !lab.data)
    return (
      <div className="notice err" role="alert">
        {lab.error?.status === 404 ? 'Lab not found or currently unavailable.' : lab.error?.message}{' '}
        <Link href="/labs">Back to all labs</Link>
      </div>
    );

  const d = lab.data;
  const { topic, difficulty, titleEn } = getTopicForLab(d);
  const hideSpoilers = isMystery && !d.solved;
  const displayTitle = hideSpoilers ? 'Mystery lab challenge' : `Lab: ${titleEn ?? d.title}`;
  const briefText = hideSpoilers
    ? 'This is a **Mystery Lab**. The vulnerability class, title, and difficulty are hidden until you solve it.\n\nLaunch the target, map its attack surface, locate your personal `FLAG{...}`, and submit it below.'
    : (ENGLISH_BRIEF_OVERRIDES[d.id] ?? d.brief);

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
        <Link href="/labs">All labs</Link> /{' '}
        {hideSpoilers ? (
          <span>Mystery challenge</span>
        ) : (
          <Link href={`/labs#${topic.slug}`}>{topic.title}</Link>
        )}
      </p>

      <div className={styles.headerRow}>
        {hideSpoilers ? (
          <span className={`${styles.diffPill} ${styles.diffIntermediate}`}>Mystery</span>
        ) : (
          <span className={`${styles.diffPill} ${DIFF_CLASS[difficulty]}`}>
            {DIFFICULTY_LABEL[difficulty]}
          </span>
        )}
        <span className={d.solved ? 'pill on' : 'pill'}>{d.solved ? 'Solved' : 'Not solved'}</span>
      </div>

      <h1 className="h-page">{displayTitle}</h1>

      <section className={styles.briefBox} aria-labelledby="de">
        <h2 id="de" className="sr-only">
          Lab description
        </h2>
        {briefText ? (
          <Markdown text={briefText} />
        ) : (
          <p className="muted">Capstone challenge: explore the target and capture the flag.</p>
        )}
      </section>

      <LaunchAndSubmit
        id={d.id}
        enabled={d.launchable}
        solved={d.solved}
        solvedAt={d.progress.solvedAt}
        onChange={refresh}
      />

      <ul className={styles.metaStrip} aria-label="Session stats">
        {!hideSpoilers && <li>Topic: {topic.title}</li>}
        <li>Active time: {d.progress.activeMinutes} min</li>
        <li>Wrong attempts: {d.progress.wrongSubmits}</li>
        {!isCapstone && !hideSpoilers && hints.data && <li>Hints unlocked: L{hints.data.level}</li>}
      </ul>

      {!isCapstone && (
        <div className={styles.accordionStack}>
          {l0 && !hideSpoilers && (
            <details className={styles.accordion}>
              <summary className={styles.accordionSummary}>
                <span className={styles.accordionTitle}>▸ Background theory (L0)</span>
                <span className={styles.accordionMeta}>Always open · No spoilers</span>
              </summary>
              <div className={styles.accordionBody}>
                <Markdown text={l0.text ?? ''} />
              </div>
            </details>
          )}

          {!hideSpoilers && (
            <HintsAccordion
              id={d.id}
              data={hints.data}
              levels={ladderHints}
              error={hints.error?.message}
              onChange={refresh}
            />
          )}

          <details className={styles.accordion} open={d.solved || Boolean(solution?.unlocked)}>
            <summary className={styles.accordionSummary}>
              <span className={styles.accordionTitle}>▸ Solution (L4)</span>
              <span className={styles.accordionMeta}>
                {solution?.unlocked
                  ? d.solved
                    ? 'Unlocked after solving'
                    : 'Unlocked after 7 days'
                  : 'Locked until you submit the flag (or 7 days)'}
              </span>
            </summary>
            <div className={styles.accordionBody}>
              {solution?.unlocked && solution.text ? (
                <>
                  <Markdown text={solution.text} />
                  <p className="small muted" style={{ marginTop: 12 }}>
                    <Link href={`/labs/${d.id}/writeup`}>Open full writeup reader →</Link>
                  </p>
                </>
              ) : (
                <div className={styles.lockedSolution}>
                  The full solution writeup unlocks automatically once you submit the correct flag
                  (or 7 days after first opening the lab). If you get stuck, use the{' '}
                  <strong>Progressive hints (L1 – L3)</strong> section above.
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
      setMsg({ kind: 'err', text: 'Enter a flag before submitting.' });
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
          ? { kind: 'ok', text: 'Correct. Lab solved and Solution (L4) is now unlocked.' }
          : {
              kind: 'err',
              text: 'Incorrect flag. Double-check the string retrieved from the lab.',
            },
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
    <section className={styles.actionCard} aria-label="Access lab and submit flag">
      <div className={styles.launchRow}>
        {enabled ? (
          <button
            type="button"
            className={`btn btn-primary ${styles.launchBtn}`}
            onClick={launch}
            disabled={busyLaunch}
          >
            {busyLaunch ? 'Starting target…' : 'Access the lab'}
          </button>
        ) : (
          <span className="muted">
            This lab target is not available in the current environment.
          </span>
        )}
        <span className="small muted">
          Opens in a separate isolated tab · Use the in-lab Reset button to restore clean state.
        </span>
      </div>

      {url && (
        <p className="small muted" style={{ margin: 0 }}>
          Popup blocked?{' '}
          <a href={url} target="_blank" rel="noopener noreferrer">
            Open lab URL directly
          </a>{' '}
          (launch token valid for 2 minutes).
        </p>
      )}
      {launchErr && (
        <p className="form-err" role="alert" style={{ margin: 0 }}>
          {launchErr}
        </p>
      )}

      {solved ? (
        <div className="notice ok" role="status">
          <strong>Lab solved</strong>
          {solvedAt ? ` · Completed on ${new Date(solvedAt).toLocaleString('en-US')}` : ''}
        </div>
      ) : (
        <form onSubmit={submitFlag} className={styles.flagForm}>
          <label htmlFor="flag" className="sr-only">
            Submit flag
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
            placeholder="Paste FLAG{…} to solve"
            autoComplete="off"
            spellCheck={false}
            required
            maxLength={200}
          />
          <button type="submit" className="btn btn-primary" disabled={busyFlag}>
            {busyFlag ? 'Checking…' : 'Submit flag'}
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
        // Ignore if sessionStorage is unavailable.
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
        text: 'Write at least 3 non-empty lines describing what you tried to unlock L3.',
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
          setMsg({ kind: 'ok', text: 'Notes saved and L3 hint unlocked.' });
        } else {
          setMsg({
            kind: 'info',
            text: 'Saved, but at least 3 non-empty lines are required to unlock L3.',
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
        <span className={styles.accordionTitle}>▸ Progressive hints (L1 – L3)</span>
        <span className={styles.accordionMeta}>
          {data ? `Unlocked up to L${Math.min(data.level, 3)}` : 'Loading…'}
        </span>
      </summary>
      <div className={styles.accordionBody}>
        {error ? (
          <p className="form-err">{error}</p>
        ) : !data ? (
          <p className="muted">Loading hints…</p>
        ) : (
          <>
            <p className="small muted">
              Using hints is a normal part of learning. Unlock one level at a time when you need a
              nudge.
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
                        <span className="lock" aria-label="locked">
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
                          Reveal L{confirmableLevel} hint
                        </Button>
                      ) : (
                        <Markdown text={h.text ?? ''} />
                      )
                    ) : (
                      <p className="small muted">
                        Unlocks when: {h.condition?.need}.
                        {h.condition?.have ? <> Current: {h.condition.have}.</> : null}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>

            {data.level >= 2 && data.level < 3 && (
              <form onSubmit={requestUnlockL3} className="note">
                <label htmlFor="note">
                  <strong>To unlock L3:</strong> write at least 3 distinct lines (or 120+
                  characters) about what you observed and tested.
                </label>
                <p className="small muted" style={{ margin: '4px 0 8px' }}>
                  Reminder: Instructors may read your reflection notes to understand common blockers
                  and improve lab guidance.
                </p>
                <textarea
                  id="note"
                  className="input"
                  rows={4}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={16384}
                  placeholder={'Observed …\nTested …\nHypothesis …'}
                />
                <div className="row between">
                  <span className="small muted">{lines}/3 lines</span>
                  <Button type="submit" variant="ghost" disabled={busy || !readyForL3}>
                    Unlock L3 hint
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
