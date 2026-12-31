'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import InlineError from '@/components/InlineError';
import Skeleton from '@/components/Skeleton';
import {
  ApiError,
  fetchExamAttempt,
  finishExamAttempt,
  launchExamStage,
  submitExamFlag,
} from '@/lib/api';
import type { ExamAttemptView } from '@/lib/types';
import { useExamCountdown } from '@/lib/use-exam-countdown';
import styles from './exam-room.module.css';

const EXAM_STAGE_DOMAINS: Readonly<Record<string, string>> = {
  'ch90-exam-catalog': 'API Discovery & Schema Audit',
  'ch90-exam-registry': 'MCP & Tool Authorization',
  'ch90-exam-directory': 'Access Control & Directory Scope',
  'ch90-exam-graphql': 'GraphQL Security',
  'ch90-exam-router': 'Service Routing & Egress',
  'ch90-exam-rag': 'AI/RAG Clearance Control',
};

function resolveExamDomainLabel(labId?: string, domainLabel?: string): string {
  if (domainLabel) return domainLabel;
  if (labId && labId in EXAM_STAGE_DOMAINS) return EXAM_STAGE_DOMAINS[labId];
  return 'Practical Assessment Stage';
}

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatElapsed(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '—';
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export default function ExamCommandRoomPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const [attempt, setAttempt] = useState<ExamAttemptView | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [clockAttempt, setClockAttempt] = useState<ExamAttemptView | null>(null);

  // Per-stage launch & flag submission states
  const [launchingStage, setLaunchingStage] = useState<number | null>(null);
  const [launchedUrls, setLaunchedUrls] = useState<Record<number, string>>({});
  const [flagInputs, setFlagInputs] = useState<Record<number, string>>({});
  const [submittingStage, setSubmittingStage] = useState<number | null>(null);
  const [stageFeedback, setStageFeedback] = useState<
    Record<number, { kind: 'ok' | 'err'; text: string }>
  >({});

  // End exam early confirmation dialog
  const [finishOpen, setFinishOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const acceptAttempt = useCallback((data: ExamAttemptView) => {
    setAttempt((previous) =>
      previous?.id === data.id && previous.status !== 'in_progress' && data.status === 'in_progress'
        ? previous
        : data,
    );
    setClockAttempt(data);
  }, []);

  const loadAttempt = useCallback(async () => {
    if (!attemptId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchExamAttempt(attemptId);
      acceptAttempt(data);
    } catch (err) {
      setLoadError(
        err instanceof ApiError ? err.message : 'Unable to load certification exam session.',
      );
    } finally {
      setLoading(false);
    }
  }, [acceptAttempt, attemptId]);

  useEffect(() => {
    void loadAttempt();
  }, [loadAttempt]);

  const syncClock = useCallback(async () => {
    acceptAttempt(await fetchExamAttempt(attemptId));
  }, [acceptAttempt, attemptId]);
  const remainingSec = useExamCountdown(
    attempt?.status === 'in_progress' && clockAttempt?.id === attemptId ? clockAttempt : null,
    syncClock,
  );

  async function handleLaunchStage(stageIndex: number) {
    if (!attempt || attempt.status !== 'in_progress') return;
    setLaunchingStage(stageIndex);
    setActionError(null);
    try {
      const res = await launchExamStage(attempt.id, stageIndex);
      setLaunchedUrls((prev) => ({ ...prev, [stageIndex]: res.url }));
      setAttempt((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          stages: prev.stages.map((s) =>
            s.stageIndex === stageIndex ? { ...s, launched: true } : s,
          ),
        };
      });
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'exam_expired') {
        void loadAttempt();
      }
      setActionError(
        err instanceof ApiError ? err.message : 'Could not launch exam target application.',
      );
    } finally {
      setLaunchingStage(null);
    }
  }

  async function handleSubmitFlag(e: FormEvent, stageIndex: number) {
    e.preventDefault();
    if (!attempt || attempt.status !== 'in_progress') return;
    const rawFlag = (flagInputs[stageIndex] ?? '').trim();
    if (!rawFlag) {
      setStageFeedback((prev) => ({
        ...prev,
        [stageIndex]: { kind: 'err', text: 'Enter the flag retrieved from this target first.' },
      }));
      return;
    }

    setSubmittingStage(stageIndex);
    setActionError(null);
    try {
      const result = await submitExamFlag(attempt.id, { stageIndex, flag: rawFlag });
      acceptAttempt(result.attempt);
      if (result.correct) {
        setFlagInputs((prev) => ({ ...prev, [stageIndex]: '' }));
        setStageFeedback((prev) => ({
          ...prev,
          [stageIndex]: {
            kind: 'ok',
            text: result.newlyPassed
              ? 'Flag verified! All exam stages complete — Official Certificate issued.'
              : 'Flag verified! Stage marked solved.',
          },
        }));
      } else {
        setStageFeedback((prev) => ({
          ...prev,
          [stageIndex]: {
            kind: 'err',
            text: 'Incorrect flag for this target. Verify you captured the unique flag from this stage.',
          },
        }));
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'exam_expired') {
        setStageFeedback((prev) => ({
          ...prev,
          [stageIndex]: {
            kind: 'err',
            text: 'Exam time limit has expired. Flag submissions are closed.',
          },
        }));
        void loadAttempt();
      } else {
        setStageFeedback((prev) => ({
          ...prev,
          [stageIndex]: {
            kind: 'err',
            text: err instanceof ApiError ? err.message : 'Flag verification failed.',
          },
        }));
      }
    } finally {
      setSubmittingStage(null);
    }
  }

  async function handleFinishEarly() {
    if (!attempt || attempt.status !== 'in_progress' || finishing) return;
    setFinishing(true);
    setFinishError(null);
    try {
      const updated = await finishExamAttempt(attempt.id);
      acceptAttempt(updated);
      setFinishOpen(false);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not end the exam attempt.';
      setFinishError(
        `${message} Try ending the exam again or keep working if the attempt is still active.`,
      );
      try {
        const latest = await fetchExamAttempt(attempt.id);
        acceptAttempt(latest);
        if (latest.status !== 'in_progress') setFinishOpen(false);
      } catch {
        // Keep the confirmation open so the learner can retry when the server is available.
      }
    } finally {
      setFinishing(false);
    }
  }

  function scrollToStage(stageIndex: number) {
    const el = document.getElementById(`exam-stage-${stageIndex}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  if (loading) {
    return (
      <div className={styles.room} aria-busy="true" aria-label="Loading Exam Command Room">
        <Skeleton lines={3} />
        <Skeleton lines={6} />
      </div>
    );
  }

  if (loadError || !attempt) {
    return (
      <div className={styles.room}>
        <InlineError
          message={loadError ?? 'Exam session not found.'}
          onRetry={loadAttempt}
          retryLabel="Retry"
        />
        <p>
          <Link href="/exam" className="link-arrow">
            ← Return to Certification Exam Hall
          </Link>
        </p>
      </div>
    );
  }

  const isActive = attempt.status === 'in_progress';
  const isPassed = attempt.status === 'passed';
  const clockClass =
    isActive && remainingSec < 180
      ? `${styles.clockBox} ${styles.clockDanger}`
      : isActive && remainingSec < 600
        ? `${styles.clockBox} ${styles.clockWarn}`
        : styles.clockBox;

  return (
    <div className={styles.room}>
      {/* Sticky Exam Command Bar */}
      <header className={styles.commandBar} aria-label="Timed Zero-Hint Exam Command Bar">
        <div className={styles.cmdLeft}>
          <div className={styles.cmdTopRow}>
            <span className={styles.tierPill}>{attempt.tierCode}</span>
            {isActive && <span className={styles.zeroHintPill}>Zero-Hint Guard Active</span>}
          </div>
          <PageTitle className={styles.cmdTitle} text={attempt.tierTitle} />
        </div>

        <div className={styles.stagePills} role="navigation" aria-label="Exam Stages">
          {attempt.stages.map((st) => {
            const symbol = st.solved ? '✓' : st.launched ? '•' : '○';
            const cls = st.solved
              ? `${styles.stagePill} ${styles.stagePillSolved}`
              : st.launched
                ? `${styles.stagePill} ${styles.stagePillActive}`
                : styles.stagePill;
            return (
              <button
                key={st.stageIndex}
                type="button"
                className={cls}
                onClick={() => scrollToStage(st.stageIndex)}
              >
                Stage {st.stageIndex + 1} {symbol}
              </button>
            );
          })}
        </div>

        <div className={styles.cmdRight}>
          <div
            className={clockClass}
            role="timer"
            aria-live={remainingSec < 180 ? 'assertive' : 'off'}
          >
            <span className={styles.clockLabel}>
              {isActive ? 'Time Remaining' : isPassed ? 'Completed In' : 'Final Time'}
            </span>
            <span className={styles.clockDigits}>
              {isActive ? formatCountdown(remainingSec) : formatElapsed(attempt.durationSeconds)}
            </span>
          </div>

          {isActive ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setFinishError(null);
                setFinishOpen(true);
              }}
            >
              End Exam Early
            </button>
          ) : (
            <Link href="/exam" className="btn btn-ghost">
              ← Exam Hall
            </Link>
          )}
        </div>
      </header>

      {actionError && (
        <InlineError
          message={actionError}
          onRetry={() => setActionError(null)}
          retryLabel="Dismiss"
        />
      )}

      {/* Official Pass Celebration Banner */}
      {isPassed && (
        <section className={styles.passBanner} role="status" aria-live="polite">
          <div className={styles.passLeft}>
            <div className={styles.goldSeal} aria-hidden="true">
              <span className={styles.goldSealCheck}>✓</span>
              <span>CERTIFIED</span>
            </div>
            <div>
              <h2 className={styles.passHeading}>
                Congratulations — {attempt.tierCode} Certification Earned!
              </h2>
              <p className={styles.passSub}>
                You exploited and verified all {attempt.totalStages}/{attempt.totalStages} live
                practical exam targets in <strong>{formatElapsed(attempt.durationSeconds)}</strong>{' '}
                with zero hints. Your official Try2AT credential has been issued and registered for
                public verification.
              </p>
              {attempt.certificateId && (
                <span className={styles.certIdRow}>
                  Credential ID: <strong>{attempt.certificateId}</strong>
                </span>
              )}
            </div>
          </div>

          <div className={styles.passActions}>
            {attempt.pdfUrl && (
              <a
                href={attempt.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
              >
                Download Official PDF Certificate
              </a>
            )}
            {attempt.verifyUrl && (
              <Link href={attempt.verifyUrl} className="btn btn-ghost">
                Public Verification Page ↗
              </Link>
            )}
          </div>
        </section>
      )}

      {/* Expired / Ended Banner */}
      {!isActive && !isPassed && (
        <section className={styles.closedBanner} role="status" aria-live="polite">
          <div>
            <h2 className={styles.closedTitle}>
              {attempt.status === 'expired'
                ? 'Exam Time Limit Expired'
                : 'Exam Attempt Ended Early'}
            </h2>
            <p className={styles.closedSub}>
              Final score:{' '}
              <strong>
                {attempt.solvedCount}/{attempt.totalStages} ({attempt.scorePct}%)
              </strong>{' '}
              in {formatElapsed(attempt.durationSeconds)}. Passing requires 100% (
              {attempt.totalStages}/{attempt.totalStages}). You may start a fresh randomized exam
              attempt from the Certification Exam Hall.
            </p>
          </div>
          <Link href="/exam" className="btn btn-primary">
            Return to Exam Hall →
          </Link>
        </section>
      )}

      {/* Zero-Hint Exam Rules Strip */}
      {isActive && (
        <div className={styles.proctorNote}>
          <span>
            <strong>Exam Protocol:</strong> Targets are strictly anonymized — no vulnerability
            categories, hints, or writeups are available during this session. Capture each stage’s
            unique <span className="mono">FLAG&#123;...&#125;</span> and submit below.
          </span>
          <span className="mono">
            Score: {attempt.solvedCount}/{attempt.totalStages} ({attempt.scorePct}%)
          </span>
        </div>
      )}

      {/* Anonymized Stage Cards */}
      <section className={styles.stageGrid} aria-label="Exam Target Stages">
        {attempt.stages.map((stage) => {
          const feedback = stageFeedback[stage.stageIndex];
          const liveUrl = launchedUrls[stage.stageIndex];
          const isLaunching = launchingStage === stage.stageIndex;
          const isSubmitting = submittingStage === stage.stageIndex;

          return (
            <article
              key={stage.stageIndex}
              id={`exam-stage-${stage.stageIndex}`}
              className={`${styles.stageCard} ${stage.solved ? styles.stageCardSolved : ''}`}
            >
              <div className={styles.stageHeader}>
                <div>
                  <h2 className={styles.stageLabel}>{stage.label}</h2>
                  <p className={styles.stageMeta}>
                    {stage.attempts === 0
                      ? 'No flag submissions yet'
                      : `${stage.attempts} submission${stage.attempts === 1 ? '' : 's'} recorded`}
                  </p>
                </div>

                {stage.solved ? (
                  <span className={`${styles.stageStatus} ${styles.stageStatusSolved}`}>
                    ✓ Solved
                  </span>
                ) : stage.launched ? (
                  <span className={`${styles.stageStatus} ${styles.stageStatusActive}`}>
                    • In Progress
                  </span>
                ) : (
                  <span className={`${styles.stageStatus} ${styles.stageStatusPending}`}>
                    ○ Ready
                  </span>
                )}
              </div>

              <p className={styles.stageDesc}>
                {!isActive && (stage.examOnly || stage.labId?.startsWith('ch90-exam-')) ? (
                  <>
                    Stage {stage.stageIndex + 1} ·{' '}
                    <strong>{resolveExamDomainLabel(stage.labId, stage.domainLabel)}</strong> ·{' '}
                    {stage.solved ? 'Verified ✓' : 'Not Verified'}
                  </>
                ) : !isActive && (stage.labTitle || stage.labId) ? (
                  <>
                    Assigned target: <strong>{stage.labTitle ?? stage.labId}</strong>
                    {stage.labId && (
                      <>
                        {' '}
                        (
                        <Link
                          href={`/labs/${encodeURIComponent(stage.labId)}`}
                          className="link mono"
                        >
                          {stage.labId}
                        </Link>
                        )
                      </>
                    )}
                    .
                  </>
                ) : (
                  'Live tenant-isolated target application. Discover the vulnerability, exploit it to obtain your personal flag, and verify it below. Vulnerability tags and hints are suppressed.'
                )}
              </p>

              {isActive && (
                <div className={styles.launchRow}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={isLaunching}
                    onClick={() => void handleLaunchStage(stage.stageIndex)}
                  >
                    {isLaunching ? 'Launching Target…' : 'Launch Target App ↗'}
                  </button>
                  <Link
                    href={
                      stage.workspaceUrl.includes('examAttempt=')
                        ? stage.workspaceUrl
                        : `${stage.workspaceUrl}${stage.workspaceUrl.includes('?') ? '&' : '?'}examAttempt=${encodeURIComponent(attempt.id)}&stage=${stage.stageIndex}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost"
                  >
                    Open Split-Screen Workspace ↗
                  </Link>
                </div>
              )}

              {isActive && liveUrl && (
                <div className={styles.launchUrlBox}>
                  <span className="muted">Target ready in new tab:</span>
                  <a
                    href={liveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link small mono"
                  >
                    Open Target ↗
                  </a>
                </div>
              )}

              {/* Inline Submit Exam Flag Form */}
              <form
                className={styles.flagForm}
                onSubmit={(e) => void handleSubmitFlag(e, stage.stageIndex)}
              >
                <label htmlFor={`exam-flag-input-${stage.stageIndex}`} className={styles.flagLabel}>
                  Submit Exam Flag — Stage {stage.stageIndex + 1}
                </label>

                {stage.solved ? (
                  <div className={styles.feedbackOk}>
                    ✓ Stage {stage.stageIndex + 1} flag verified and locked in.
                  </div>
                ) : (
                  <>
                    <div className={styles.flagRow}>
                      <input
                        id={`exam-flag-input-${stage.stageIndex}`}
                        type="text"
                        className={styles.flagInput}
                        placeholder="FLAG{...}"
                        autoComplete="off"
                        spellCheck={false}
                        disabled={!isActive || isSubmitting}
                        value={flagInputs[stage.stageIndex] ?? ''}
                        onChange={(e) =>
                          setFlagInputs((prev) => ({
                            ...prev,
                            [stage.stageIndex]: e.target.value,
                          }))
                        }
                      />
                      <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={!isActive || isSubmitting}
                      >
                        {isSubmitting ? 'Verifying…' : 'Submit Flag'}
                      </button>
                    </div>
                    {feedback && (
                      <div
                        className={feedback.kind === 'ok' ? styles.feedbackOk : styles.feedbackErr}
                        role="status"
                        aria-live="polite"
                      >
                        {feedback.text}
                      </div>
                    )}
                  </>
                )}
              </form>
            </article>
          );
        })}
      </section>

      {/* End Exam Early Confirm Dialog */}
      <ConfirmDialog
        open={finishOpen && isActive}
        title="End Practical Exam Early?"
        description={`You have solved ${attempt.solvedCount} of ${attempt.totalStages} stages. Ending an incomplete exam immediately closes the attempt as Failed and cannot be resumed.`}
        bullets={[
          'All remaining countdown time will be forfeited immediately.',
          'Hints and writeups for these labs will be restored once the exam closes.',
          'Ending early does not restore a voucher used for this attempt.',
          'To retake the exam, check the Exam Hall for voucher requirements and any active waiting period.',
        ]}
        confirmLabel={finishError ? 'Retry Ending Exam' : 'End Exam Now'}
        cancelLabel="Keep Working"
        tone="danger"
        busy={finishing}
        errorMessage={finishError}
        onConfirm={() => void handleFinishEarly()}
        onCancel={() => {
          if (!finishing) setFinishOpen(false);
        }}
      />
    </div>
  );
}
