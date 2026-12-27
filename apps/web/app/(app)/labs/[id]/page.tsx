'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import Button from '@/components/Button';
import ConfirmDialog from '@/components/ConfirmDialog';
import Countdown from '@/components/Countdown';
import HintConfirmModal from '@/components/HintConfirmModal';
import InlineError from '@/components/InlineError';
import Markdown from '@/components/Markdown';
import Skeleton from '@/components/Skeleton';
import SpotlightTour from '@/components/SpotlightTour';
import {
  type ConfirmableHintLevel,
  countValidNoteLines,
  hasEnoughNoteLinesForL3,
  isConfirmableHintLevel,
} from '@/components/hint-confirm';
import {
  ApiError,
  api,
  fetchCapstoneSteps,
  fetchInstanceStatus,
  fetchLabNotes,
  resetLab,
} from '@/lib/api';
import {
  type ActionableError,
  formatActionableError,
  formatWrongFlagMessage,
} from '@/lib/error-messages';
import { LAB_LINK_TOUR, LAB_TOUR } from '@/lib/lab-tour';
import { DIFFICULTY_LABEL, type Difficulty, getTopicForLab } from '@/lib/topics';
import type {
  AnalyticsResponse,
  CapstoneStepsResponse,
  Hints,
  InstanceStatusResponse,
  LabDetail,
  LabNoteItem,
} from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { useSolvedWatch } from '@/lib/use-solved-watch';
import { useTour } from '@/lib/use-tour';
import styles from './lab-detail.module.css';

type Msg =
  | { kind: 'ok'; text: string }
  | { kind: 'info'; text: string }
  | { kind: 'err'; text: string; actionable?: ActionableError }
  | null;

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
  const lab = useApi<LabDetail>(`/labs/${id}`);
  const isMystery = searchParams.get('mystery') === '1' || Boolean(lab.data?.mysteryMode);
  const isCapstone = lab.data?.mode === 'capstone';
  const hints = useApi<Hints>(lab.data && !isCapstone ? `/labs/${id}/hints` : null);
  const analytics = useApi<AnalyticsResponse>('/me/analytics');
  const solved = lab.data?.solved;
  useSolvedWatch(id, Boolean(lab.data?.launchable) && !solved, () => {
    void lab.reload();
    void analytics.reload();
    void hints.reload();
  });

  // Heartbeat every 60s while active & unsolved
  useEffect(() => {
    if (solved || !lab.data) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible')
        void api(`/labs/${id}/heartbeat`, { method: 'POST', body: {} }).catch(() => {});
    }, 60_000);
    return () => clearInterval(t);
  }, [id, solved, lab.data]);

  // PAG-044 / PAG-045 / PAG-046: Numeric-only capstone step meter polled every 5s
  const [steps, setSteps] = useState<CapstoneStepsResponse | null>(null);
  useEffect(() => {
    if (!isCapstone || !lab.data) return;
    let active = true;
    const poll = () => {
      void fetchCapstoneSteps(id)
        .then((res) => {
          if (active) setSteps(res);
        })
        .catch(() => {});
    };
    poll();
    if (solved)
      return () => {
        active = false;
      };
    const interval = setInterval(poll, 5_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [id, isCapstone, lab.data, solved]);

  if (lab.loading) {
    return (
      <div className={styles.container} aria-busy="true" aria-label="Loading lab details">
        <Skeleton lines={3} />
        <div style={{ marginTop: 20 }}>
          <Skeleton lines={6} />
        </div>
      </div>
    );
  }

  if (lab.error || !lab.data) {
    const actionable = formatActionableError({
      status: lab.error?.status ?? 404,
      code: lab.error?.code,
      message: lab.error?.message,
      traceId: lab.error?.traceId,
    });
    return (
      <div className={styles.container}>
        <InlineError
          message={actionable.what}
          actionable={actionable}
          onRetry={lab.reload}
          retryLabel="Retry loading lab"
        />
        <p style={{ marginTop: 16 }}>
          <Link href="/labs" className="link-arrow">
            ← Back to all labs
          </Link>
        </p>
      </div>
    );
  }

  const d = lab.data;
  const { topic, difficulty: mappedDifficulty, titleEn } = getTopicForLab(d);
  const difficulty = d.difficulty ?? mappedDifficulty;
  const hideSpoilers = isCapstone || (isMystery && !d.solved);
  const displayTitle =
    isMystery && !d.solved
      ? 'Mystery lab challenge'
      : isCapstone
        ? `Capstone: ${titleEn ?? d.title}`
        : `Lab: ${titleEn ?? d.title}`;
  const briefText =
    isMystery && !d.solved
      ? 'This is a **Mystery Lab**. The vulnerability class, title, and difficulty are hidden until you solve it.\n\nLaunch the target, map its attack surface, locate your personal `FLAG{...}`, and submit it below.'
      : (ENGLISH_BRIEF_OVERRIDES[d.id] ?? d.brief);

  const nextRecommendation =
    analytics.data?.studyPlan?.recommendations?.find((r) => r.labId !== d.id) ?? null;

  const refresh = () => {
    void lab.reload();
    void analytics.reload();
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
          <span>{isCapstone ? 'Capstone assessment' : 'Mystery challenge'}</span>
        ) : (
          <Link href={`/labs#${topic.slug}`}>{topic.title}</Link>
        )}
      </p>

      <div className={styles.headerRow}>
        {isCapstone ? (
          <>
            <span className={`${styles.diffPill} ${DIFF_CLASS[difficulty]}`}>
              {DIFFICULTY_LABEL[difficulty]}
            </span>
            <span className="pill">Capstone</span>
          </>
        ) : hideSpoilers ? (
          <span className={`${styles.diffPill} ${styles.diffIntermediate}`}>Mystery</span>
        ) : (
          <span className={`${styles.diffPill} ${DIFF_CLASS[difficulty]}`}>
            {DIFFICULTY_LABEL[difficulty]}
          </span>
        )}
        <span className={d.solved ? 'pill on' : 'pill'}>{d.solved ? 'Solved' : 'Not solved'}</span>
        {!isCapstone && !hideSpoilers && d.class && <span className="pill">Class {d.class}</span>}
      </div>

      <PageTitle className="h-page" text={displayTitle} />

      <section className={styles.briefBox} aria-labelledby="de" data-tour="brief">
        <h2 id="de" className="sr-only">
          Lab description
        </h2>
        {briefText ? (
          <Markdown text={briefText} />
        ) : (
          <p className="muted">Capstone challenge: explore the target and capture the flag.</p>
        )}
      </section>

      {/* PAG-044 / PAG-045 / PAG-046: Capstone numeric step meter ONLY (never step names) */}
      {isCapstone && steps && steps.totalSteps > 0 && (
        <section className="step-meter" aria-label="Capstone progress">
          <div>
            <strong>Milestones reached</strong>
            <p className="muted small" style={{ margin: '2px 0 0' }}>
              Updates automatically as you progress through the assessment.
            </p>
          </div>
          <span className="pill on" role="status" aria-live="polite">
            {steps.completedCount} / {steps.totalSteps}
          </span>
        </section>
      )}

      <LaunchAndSubmit
        id={d.id}
        enabled={d.launchable}
        solved={d.solved}
        solvedAt={d.progress.solvedAt}
        isCapstone={isCapstone}
        nextLab={
          nextRecommendation
            ? { id: nextRecommendation.labId, title: nextRecommendation.title }
            : null
        }
        onChange={refresh}
      />

      <ul className={styles.metaStrip} aria-label="Session stats">
        {!hideSpoilers && <li>Topic: {topic.title}</li>}
        <li>Active time: {d.progress.activeMinutes} min</li>
        <li>Attempts: {d.progress.wrongSubmits}</li>
        {!isCapstone && !hideSpoilers && hints.data && <li>Hints unlocked: L{hints.data.level}</li>}
      </ul>

      {/* PAG-041 / PAG-043: Entire hints section is strictly omitted from DOM for capstones */}
      {!isCapstone && (
        <div className={styles.accordionStack}>
          {l0 && !hideSpoilers && (
            <details className={styles.accordion} data-tour="theory">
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

          <details
            className={styles.accordion}
            open={d.solved || Boolean(solution?.unlocked)}
            data-tour="solution"
          >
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

      {/* PAG-074 / UXP-028: In-lab feedback & broken-lab report outlet */}
      <LabFeedbackBox labId={d.id} />
    </div>
  );
}

function LaunchAndSubmit({
  id,
  enabled,
  solved,
  solvedAt,
  isCapstone,
  nextLab,
  onChange,
}: {
  id: string;
  enabled: boolean;
  solved: boolean;
  solvedAt: number | null;
  isCapstone: boolean;
  nextLab: { id: string; title: string } | null;
  onChange: () => void;
}) {
  const [busyLaunch, setBusyLaunch] = useState(false);
  const [instance, setInstance] = useState<InstanceStatusResponse | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [launchErr, setLaunchErr] = useState<ActionableError | null>(null);

  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [busyReset, setBusyReset] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const [flag, setFlag] = useState('');
  const [busyFlag, setBusyFlag] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [rateLimitLeft, setRateLimitLeft] = useState(0);

  const tour = useTour('lab', enabled);
  // The link and its buttons only exist after the first launch, so they get their own short guide.
  const linkTour = useTour('lab-link', Boolean(url && expiresAt) && tour.seen && !tour.open);

  const pollInstance = useCallback(async () => {
    try {
      const st = await fetchInstanceStatus(id);
      setInstance(st);
      if (st.url) setUrl(st.url);
      if (st.expiresAt) setExpiresAt(st.expiresAt);
      return st;
    } catch {
      return null;
    }
  }, [id]);

  // Initial instance check + poll when queued/starting (PAG-019 / PAG-020 / UXP-012)
  useEffect(() => {
    void pollInstance();
  }, [pollInstance]);

  useEffect(() => {
    if (instance?.status !== 'queued' && instance?.status !== 'starting') return;
    const t = setInterval(() => {
      void pollInstance();
    }, 3_000);
    return () => clearInterval(t);
  }, [instance?.status, pollInstance]);

  // Live ticking countdown for 429 rate-limit feedback (PAG-031 / UXP-018)
  useEffect(() => {
    if (rateLimitLeft <= 0) return;
    const t = setInterval(() => {
      setRateLimitLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [rateLimitLeft]);

  async function launch(isRenew = false) {
    setBusyLaunch(true);
    setLaunchErr(null);
    setResetNotice(null);
    try {
      const r = await api<{ url: string; ttlMinutes?: number; extended?: boolean }>(
        `/labs/${id}/launch`,
        { method: 'POST', body: isRenew ? { extend: true } : {} },
      );
      setUrl(r.url);
      const minutes = r.ttlMinutes ?? 60;
      if (isRenew && !r.extended) {
        setLaunchErr({
          what: 'The session was not extended.',
          why: 'The lab server did not answer in time.',
          nextStep: 'Wait a minute and try again, or open the lab link again.',
        });
        return;
      }
      setExpiresAt(Date.now() + minutes * 60_000);
      if (isRenew) setResetNotice(`Session extended. You have ${minutes} minutes from now.`);
      if (!isRenew) {
        window.open(r.url, '_blank', 'noopener');
      }
      void pollInstance();
      onChange();
    } catch (e) {
      const err = e as ApiError;
      setLaunchErr(
        formatActionableError({
          status: err.status,
          code: err.code,
          message: err.message,
          retryAfterSec: err.retryAfterSec,
          traceId: err.traceId,
        }),
      );
    } finally {
      setBusyLaunch(false);
    }
  }

  async function handleConfirmReset() {
    setBusyReset(true);
    setResetNotice(null);
    setLaunchErr(null);
    try {
      const done = await resetLab(id);
      setResetConfirmOpen(false);
      if (done.runtimeReset) {
        setResetNotice('The lab is back to its starting state. Reload any lab tab you have open.');
      } else {
        setLaunchErr({
          what: 'The lab was not reset.',
          why: 'The lab server did not answer in time.',
          nextStep: 'Wait a minute, then press Reset again.',
        });
      }
      onChange();
    } catch (e) {
      const err = e as ApiError;
      setResetConfirmOpen(false);
      setLaunchErr(
        formatActionableError({
          status: err.status,
          code: err.code,
          message: err.message,
          retryAfterSec: err.retryAfterSec,
          traceId: err.traceId,
        }),
      );
    } finally {
      setBusyReset(false);
    }
  }

  async function copyUrl() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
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
      if (r.correct) {
        setMsg({
          kind: 'ok',
          text: isCapstone
            ? 'Correct. Capstone completed.'
            : 'Correct. Lab solved and Solution (L4) is now unlocked.',
        });
        setFlag('');
      } else {
        const wrong = formatWrongFlagMessage();
        setMsg({ kind: 'err', text: wrong.what, actionable: wrong });
      }
      onChange();
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 429) {
        const wait = err.retryAfterSec ?? 60;
        setRateLimitLeft(wait);
      }
      const actionable = formatActionableError({
        status: err.status,
        code: err.code,
        message: err.message,
        retryAfterSec: err.retryAfterSec,
        traceId: err.traceId,
      });
      setMsg({ kind: 'err', text: actionable.what, actionable });
    } finally {
      setBusyFlag(false);
    }
  }

  const isProvisioning = instance?.status === 'queued' || instance?.status === 'starting';

  return (
    <section className={styles.actionCard} aria-label="Access lab and submit flag">
      {tour.open && (
        <SpotlightTour
          steps={LAB_TOUR}
          onClose={() => {
            tour.close();
            if (url && expiresAt) linkTour.markSeen();
          }}
        />
      )}
      {linkTour.open && !tour.open && (
        <SpotlightTour steps={LAB_LINK_TOUR} onClose={linkTour.close} />
      )}
      <div className={styles.launchRow}>
        {enabled ? (
          <>
            <Link
              href={`/labs/${id}/workspace`}
              className={`btn btn-primary ${styles.launchBtn}`}
              data-tour="jump-in"
            >
              Jump in!!
            </Link>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void launch(false)}
              disabled={busyLaunch}
              data-tour="open-tab"
            >
              {busyLaunch
                ? 'Starting target…'
                : isProvisioning
                  ? 'Provisioning instance…'
                  : 'Open in New Tab ↗'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setResetConfirmOpen(true)}
              disabled={busyReset}
              data-tour="reset"
            >
              Reset
            </button>
            <button type="button" className="btn btn-ghost" onClick={tour.start} data-tour="guide">
              Show guide
            </button>
          </>
        ) : (
          <div className="inline-error-3part" role="status">
            <strong>Lab runtime is temporarily unavailable.</strong>
            <p>This lab target cannot be provisioned in the current environment.</p>
            <p>
              <strong>Next step:</strong> Check the{' '}
              <Link href="/maintenance" className="link">
                maintenance status
              </Link>{' '}
              or try another live lab from All labs.
            </p>
          </div>
        )}
      </div>

      {isProvisioning && (
        <div className="notice" role="status" aria-live="polite">
          <strong>
            {instance?.status === 'queued'
              ? `Queued${instance.queuePosition ? ` (#${instance.queuePosition})` : ''}`
              : 'Starting isolated lab instance…'}
          </strong>{' '}
          {instance?.estimatedWaitSeconds
            ? `Estimated wait: ~${instance.estimatedWaitSeconds}s. `
            : ''}
          Checking status automatically — no need to click again.
        </div>
      )}

      {url && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            padding: '10px 12px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--line)',
            background: 'var(--bg2)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="link small mono"
              style={{ wordBreak: 'break-all' }}
              data-tour="lab-link"
            >
              Open lab in new tab ↗
            </a>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '4px 10px' }}
              onClick={copyUrl}
              data-tour="copy-url"
            >
              {copiedUrl ? 'Copied ✓' : 'Copy URL'}
            </button>
          </div>
          <p className="small muted" style={{ margin: 0, flexBasis: '100%', order: 3 }}>
            Works in any browser or proxy, no sign-in needed. The lab is marked solved here by
            itself. Anyone with this link can use your lab, so keep it to yourself.
          </p>
          {expiresAt && (
            <div
              style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
              data-tour="extend"
            >
              <Countdown targetMs={expiresAt} label="Session" warnThresholdSec={300} />
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '4px 10px' }}
                onClick={() => void launch(true)}
                disabled={busyLaunch}
              >
                Extend session
              </button>
            </div>
          )}
        </div>
      )}

      {resetNotice && (
        <p className="form-ok" role="status" aria-live="polite" style={{ margin: 0 }}>
          {resetNotice}
        </p>
      )}

      {launchErr ? (
        <InlineError
          message={launchErr.what}
          actionable={launchErr}
          onRetry={() => void launch(false)}
        />
      ) : null}

      {solved ? (
        <div className="celebration-card" role="status" aria-live="polite">
          <div>
            <strong>Lab solved</strong>
            {solvedAt ? (
              <span className="muted small">
                {' '}
                · Completed on {new Date(solvedAt).toLocaleString('en-US')}
              </span>
            ) : null}
          </div>
          <p className="small muted" style={{ margin: 0 }}>
            {isCapstone
              ? 'Capstone assessment complete.'
              : 'Your solve is recorded and the official Solution (L4) writeup is now unlocked.'}
          </p>
          <div className="row">
            {!isCapstone && (
              <Link href={`/labs/${id}/writeup`} className="btn btn-primary">
                Read official writeup →
              </Link>
            )}
            {nextLab && (
              <Link href={`/labs/${nextLab.id}`} className="btn btn-ghost">
                Next lab: {nextLab.title} →
              </Link>
            )}
            <Link href="/labs" className="btn btn-ghost">
              All labs
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={submitFlag} className={styles.flagForm} data-tour="flag">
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
            placeholder="Paste FLAG{…}"
            autoComplete="off"
            spellCheck={false}
            required
            maxLength={200}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={busyFlag || rateLimitLeft > 0}
          >
            {busyFlag
              ? 'Checking…'
              : rateLimitLeft > 0
                ? `Retry in ${rateLimitLeft}s`
                : 'Submit flag'}
          </button>
        </form>
      )}

      <div aria-live={msg?.kind === 'err' ? 'assertive' : 'polite'}>
        {msg && msg.kind === 'err' && msg.actionable ? (
          <InlineError
            message={msg.text}
            actionable={
              rateLimitLeft > 0
                ? {
                    ...msg.actionable,
                    nextStep: `Rate limit active — retry in ${rateLimitLeft} second${rateLimitLeft === 1 ? '' : 's'}.`,
                  }
                : msg.actionable
            }
          />
        ) : msg ? (
          <p className={msg.kind === 'ok' ? 'form-ok' : 'form-err'} style={{ margin: 0 }}>
            {msg.text}
          </p>
        ) : null}
      </div>

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset this lab?"
        description="Resetting restores a clean starting state for this lab only."
        bullets={[
          'Resets your current session state and attempt counters for this lab.',
          'Keeps your account, all other solved labs, and any saved browser note drafts intact.',
        ]}
        confirmLabel="Reset lab"
        cancelLabel="Keep current state"
        tone="danger"
        busy={busyReset}
        onConfirm={() => void handleConfirmReset()}
        onCancel={() => setResetConfirmOpen(false)}
      />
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
  const [savedNotes, setSavedNotes] = useState<LabNoteItem[]>([]);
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

  const loadSavedNotes = useCallback(() => {
    void fetchLabNotes(id)
      .then((res) => {
        const list = Array.isArray(res) ? res : (res.notes ?? []);
        setSavedNotes(list);
      })
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    loadSavedNotes();
  }, [loadSavedNotes]);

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
  const chars = note.trim().length;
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
        loadSavedNotes();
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
    <details className={styles.accordion} data-tour="hints">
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
          <Skeleton lines={3} />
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
                  <strong>Reflection notes to unlock L3:</strong> write at least 3 distinct lines
                  about what you observed and tested.
                </label>
                <p className="small muted" style={{ margin: '4px 0 8px' }}>
                  Writing down your assumptions often reveals the missing gap in your exploit chain.
                  Your draft is auto-saved locally so reloading or going offline never loses work.
                </p>
                <textarea
                  id="note"
                  className="input"
                  rows={4}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={16384}
                  placeholder={
                    'What I tried: ...\nWhat the server returned: ...\nWhat I suspect next: ...'
                  }
                />
                <div className="row between">
                  <span className="small muted">
                    {lines}/3 lines · {chars} chars{note ? ' · Draft saved locally' : ''}
                  </span>
                  <Button type="submit" variant="ghost" disabled={busy || !readyForL3}>
                    Unlock L3 hint
                  </Button>
                </div>
              </form>
            )}

            {savedNotes.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <p className="small" style={{ fontWeight: 600, marginBottom: 8 }}>
                  Your saved reflection notes ({savedNotes.length})
                </p>
                <ul className="hints">
                  {savedNotes.map((n) => (
                    <li key={n.id} className="hint">
                      <div className="small muted" style={{ marginBottom: 4 }}>
                        Saved {new Date(n.createdAt).toLocaleString('en-US')}
                      </div>
                      <pre
                        style={{
                          margin: 0,
                          whiteSpace: 'pre-wrap',
                          fontFamily: 'var(--sans)',
                          fontSize: '0.9rem',
                        }}
                      >
                        {n.text}
                      </pre>
                    </li>
                  ))}
                </ul>
              </div>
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

/** PAG-074 / UXP-028: Collapsible in-lab feedback & broken-check report box. */
function LabFeedbackBox({ labId }: { labId: string }) {
  const [category, setCategory] = useState<'bug' | 'clarity' | 'difficulty' | 'other'>('bug');
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!comment.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api(`/labs/${labId}/feedback`, {
        method: 'POST',
        body: { category, message: comment.trim() },
      });
      setComment('');
      setSubmitted(true);
    } catch (err) {
      setError((err as ApiError).message || 'Your report was not sent. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className={styles.accordion} style={{ marginTop: 16 }} data-tour="report">
      <summary className={styles.accordionSummary}>
        <span className={styles.accordionTitle}>▸ Report lab issue or send feedback</span>
        <span className={styles.accordionMeta}>Suspect a broken check? Let us know</span>
      </summary>
      <div className={styles.accordionBody}>
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 10 }}>
          <label htmlFor="fb-cat" className="small muted">
            Category
          </label>
          <select
            id="fb-cat"
            className="input"
            value={category}
            onChange={(e) => setCategory(e.target.value as typeof category)}
          >
            <option value="bug">Lab bug / broken health check</option>
            <option value="clarity">Unclear description or scope</option>
            <option value="difficulty">Too hard, too easy, or hints not helpful</option>
            <option value="other">Other</option>
          </select>
          <label htmlFor="fb-text" className="small muted">
            Details (attached to <code>{labId}</code>)
          </label>
          <textarea
            id="fb-text"
            className="input"
            rows={3}
            value={comment}
            onChange={(e) => {
              setComment(e.target.value);
              setSubmitted(false);
            }}
            placeholder="Describe what you observed, expected behavior, and any HTTP status or error message…"
            minLength={5}
            maxLength={2000}
            required
          />
          <div className="row between">
            <span className="small muted">Feedback is tagged with lab ID {labId}.</span>
            <button type="submit" className="btn btn-ghost" disabled={busy}>
              {busy ? 'Sending…' : 'Send feedback'}
            </button>
          </div>
          {submitted && (
            <p className="form-ok" role="status" aria-live="polite" style={{ margin: 0 }}>
              Thank you. Your report for <code>{labId}</code> has been sent.
            </p>
          )}
          {error && (
            <p className="form-err" role="alert" style={{ margin: 0 }}>
              {error}
            </p>
          )}
        </form>
      </div>
    </details>
  );
}
