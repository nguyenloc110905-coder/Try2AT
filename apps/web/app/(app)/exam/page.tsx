'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import InlineError from '@/components/InlineError';
import Skeleton from '@/components/Skeleton';
import { ApiError, fetchExamsOverview, startExamAttempt } from '@/lib/api';
import type { ExamOverviewResponse, ExamTierOverview } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import styles from './exam.module.css';

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '—';
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

function formatDate(ts: number | null): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

function toneClass(tone: ExamTierOverview['badgeTone']): string {
  if (tone === 'associate') return styles.toneAssociate;
  if (tone === 'practitioner') return styles.tonePractitioner;
  return styles.toneExpert;
}

export default function ExamHallPage() {
  const router = useRouter();
  const overview = useApi<ExamOverviewResponse>('/exams');
  const [confirmTier, setConfirmTier] = useState<ExamTierOverview | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(0);

  const active = overview.data?.activeAttempt ?? null;

  useEffect(() => {
    if (!active) {
      setRemainingSec(0);
      return;
    }
    const calc = () => Math.max(0, Math.ceil((active.expiresAt - Date.now()) / 1000));
    setRemainingSec(calc());
    const id = window.setInterval(() => {
      const next = calc();
      setRemainingSec(next);
      if (next <= 0) {
        window.clearInterval(id);
        void fetchExamsOverview().then(() => overview.reload());
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [active, overview]);

  async function handleConfirmStart() {
    if (!confirmTier) return;
    setStarting(true);
    setStartError(null);
    try {
      const attempt = await startExamAttempt(confirmTier.id);
      setConfirmTier(null);
      router.push(`/exam/${encodeURIComponent(attempt.id)}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setStartError(err.message);
      } else {
        setStartError('Could not launch the practical certification exam. Please try again.');
      }
      setConfirmTier(null);
      void overview.reload();
    } finally {
      setStarting(false);
    }
  }

  if (overview.loading) {
    return (
      <div className={styles.page} aria-busy="true" aria-label="Loading Certification Exam Hall">
        <Skeleton lines={5} />
        <Skeleton lines={6} />
      </div>
    );
  }

  if (overview.error || !overview.data) {
    return (
      <div className={styles.page}>
        <InlineError
          message={overview.error?.message ?? 'Unable to load certification exams.'}
          onRetry={overview.reload}
          retryLabel="Reload Exam Hall"
        />
      </div>
    );
  }

  const { tiers, history } = overview.data;

  return (
    <div className={styles.page}>
      {/* Hero Banner */}
      <section className={styles.hero} aria-labelledby="exam-hall-title">
        <span className={styles.eyebrow}>Practical Certification Exam Hall</span>
        <h1 id="exam-hall-title" className={styles.heroTitle}>
          Try2AT Practical Web Security Certifications
        </h1>
        <p className={styles.heroSubtitle}>
          Prove real-world offensive web security skills on live, tenant-isolated applications under
          BSCP-style exam conditions. No multiple-choice trivia, zero hints, zero vulnerability
          spoilers — exploit every assigned target before the clock hits zero to earn a verifiable
          PDF 1.4 credential.
        </p>
        <div className={styles.pillars}>
          <div className={styles.pillar}>
            <span className={styles.pillarIcon} aria-hidden="true">
              ⏱
            </span>
            <div>
              <p className={styles.pillarTitle}>Timed Hands-On Targets</p>
              <p className={styles.pillarDesc}>
                Randomized live VPS-less apps with built-in Split-Screen HTTP Repeater access.
              </p>
            </div>
          </div>
          <div className={styles.pillar}>
            <span className={styles.pillarIcon} aria-hidden="true">
              ⊘
            </span>
            <div>
              <p className={styles.pillarTitle}>Strict Zero-Hint Guard</p>
              <p className={styles.pillarDesc}>
                Hints, writeups, and vulnerability tags are cryptographically blocked server-side.
              </p>
            </div>
          </div>
          <div className={styles.pillar}>
            <span className={styles.pillarIcon} aria-hidden="true">
              ⚡
            </span>
            <div>
              <p className={styles.pillarTitle}>Instant Auto-Grading</p>
              <p className={styles.pillarDesc}>
                Timing-safe verification of your unique tenant flags with immediate pass grading.
              </p>
            </div>
          </div>
          <div className={styles.pillar}>
            <span className={styles.pillarIcon} aria-hidden="true">
              ✦
            </span>
            <div>
              <p className={styles.pillarTitle}>Verifiable PDF 1.4 Certs</p>
              <p className={styles.pillarDesc}>
                Download official PDF certificates and share public verification links with
                employers.
              </p>
            </div>
          </div>
        </div>
      </section>

      {startError && (
        <InlineError
          message={startError}
          onRetry={() => setStartError(null)}
          retryLabel="Dismiss"
        />
      )}

      {/* Active Exam Banner */}
      {active && active.status === 'in_progress' && (
        <section className={styles.activeBanner} role="status" aria-live="polite">
          <div className={styles.activeMeta}>
            <span className={styles.livePill}>
              <span className={styles.liveDot} aria-hidden="true" />
              Active Timed Exam In Progress
            </span>
            <h2 className={styles.activeTitle}>{active.tierTitle}</h2>
            <div className={styles.activeStats}>
              <span>
                Progress:{' '}
                <strong>
                  {active.solvedCount}/{active.totalStages} stages solved
                </strong>
              </span>
              <span>
                Time remaining:{' '}
                <span className={styles.activeClock}>{formatClock(remainingSec)}</span>
              </span>
            </div>
          </div>
          <Link href={`/exam/${encodeURIComponent(active.id)}`} className="btn btn-primary">
            Resume Active Exam →
          </Link>
        </section>
      )}

      {/* Certification Tiers */}
      <section aria-labelledby="tiers-heading">
        <div className={styles.sectionHead}>
          <div>
            <h2 id="tiers-heading" className={styles.sectionTitle}>
              Certification Tiers
            </h2>
            <p className={styles.sectionSub}>
              Choose your certification level. Each attempt draws a fresh randomized set of live
              targets.
            </p>
          </div>
        </div>

        <div className={styles.tierGrid}>
          {tiers.map((tier) => {
            const isActiveThisTier = active?.tierId === tier.id;
            const blockedByOtherActive = Boolean(active && active.tierId !== tier.id);
            return (
              <article
                key={tier.id}
                className={`${styles.tierCard} ${tier.id === 'tcwp' ? styles.tierCardFeatured : ''}`}
              >
                <div className={styles.tierTop}>
                  <span className={`${styles.tierCode} ${toneClass(tier.badgeTone)}`}>
                    {tier.code}
                  </span>
                  {tier.earnedCertificateId && (
                    <span className={styles.certifiedBadge}>✓ Certified</span>
                  )}
                </div>

                <div>
                  <h3 className={styles.tierTitle}>{tier.title}</h3>
                  <p className={styles.tierSummary}>{tier.summary}</p>
                </div>

                <div className={styles.specsGrid}>
                  <div className={styles.specItem}>
                    <span className={styles.specLabel}>Time Limit</span>
                    <span className={styles.specVal}>{tier.durationMinutes} Minutes</span>
                  </div>
                  <div className={styles.specItem}>
                    <span className={styles.specLabel}>Live Targets</span>
                    <span className={styles.specVal}>{tier.stageCount} Randomized Labs</span>
                  </div>
                  <div className={styles.specItem}>
                    <span className={styles.specLabel}>Difficulty</span>
                    <span className={styles.specVal}>{tier.difficultyLabel}</span>
                  </div>
                  <div className={styles.specItem}>
                    <span className={styles.specLabel}>Pass Rule</span>
                    <span className={styles.specVal}>
                      {tier.passThresholdPct}% ({tier.stageCount}/{tier.stageCount})
                    </span>
                  </div>
                </div>

                <ul className={styles.rulesList}>
                  {tier.rules.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>

                <div className={styles.tierActions}>
                  {isActiveThisTier && active ? (
                    <Link
                      href={`/exam/${encodeURIComponent(active.id)}`}
                      className="btn btn-primary"
                      style={{ justifyContent: 'center' }}
                    >
                      Resume {tier.code} Exam →
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ justifyContent: 'center' }}
                      disabled={blockedByOtherActive || starting}
                      onClick={() => {
                        setStartError(null);
                        setConfirmTier(tier);
                      }}
                    >
                      {blockedByOtherActive
                        ? 'Finish Active Exam First'
                        : tier.earnedCertificateId
                          ? `Retake ${tier.code} Timed Exam`
                          : `Start ${tier.code} Timed Exam`}
                    </button>
                  )}

                  {tier.earnedCertificateId && tier.pdfUrl && tier.verifyUrl && (
                    <div className={styles.certMiniRow}>
                      <a
                        href={tier.pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost"
                        style={{ flex: 1, justifyContent: 'center', fontSize: '0.82rem' }}
                      >
                        Download PDF Cert
                      </a>
                      <Link
                        href={tier.verifyUrl}
                        className="btn btn-ghost"
                        style={{ flex: 1, justifyContent: 'center', fontSize: '0.82rem' }}
                      >
                        Verify Credential ↗
                      </Link>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Official Exam Transcript & Credentials Table */}
      <section aria-labelledby="transcript-heading">
        <div className={styles.sectionHead}>
          <div>
            <h2 id="transcript-heading" className={styles.sectionTitle}>
              Official Exam Transcript &amp; Credentials
            </h2>
            <p className={styles.sectionSub}>
              Complete history of your proctored practical certification attempts and earned
              verifiable credentials.
            </p>
          </div>
        </div>

        <div className={styles.transcriptCard}>
          {history.length === 0 ? (
            <div className={styles.emptyTranscript}>
              No completed practical exam attempts yet. Select a certification tier above when you
              are ready to begin your first timed assessment.
            </div>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Certification</th>
                    <th>Status</th>
                    <th>Score</th>
                    <th>Duration</th>
                    <th>Completed</th>
                    <th>Credentials &amp; Report</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong className="mono" style={{ marginRight: 8 }}>
                          {item.tierCode}
                        </strong>
                        <span>{item.tierTitle}</span>
                      </td>
                      <td>
                        {item.status === 'passed' ? (
                          <span className={`${styles.statusPill} ${styles.statusPassed}`}>
                            ✓ Passed
                          </span>
                        ) : item.status === 'expired' ? (
                          <span className={`${styles.statusPill} ${styles.statusExpired}`}>
                            ⏱ Expired
                          </span>
                        ) : (
                          <span className={`${styles.statusPill} ${styles.statusFailed}`}>
                            ✕ Ended
                          </span>
                        )}
                      </td>
                      <td className="mono">
                        {item.solvedCount}/{item.totalStages} ({item.scorePct}%)
                      </td>
                      <td className="mono">{formatDuration(item.durationSeconds)}</td>
                      <td className="muted">{formatDate(item.finishedAt ?? item.startedAt)}</td>
                      <td>
                        <div className={styles.credActions}>
                          {item.pdfUrl && (
                            <a
                              href={item.pdfUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-primary"
                              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                            >
                              Download PDF Certificate
                            </a>
                          )}
                          {item.verifyUrl && (
                            <Link
                              href={item.verifyUrl}
                              className="btn btn-ghost"
                              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                            >
                              Verify Link ↗
                            </Link>
                          )}
                          <Link
                            href={`/exam/${encodeURIComponent(item.id)}`}
                            className="btn btn-ghost"
                            style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                          >
                            Summary
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Deliberate Readiness Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(confirmTier)}
        title={confirmTier ? `Begin ${confirmTier.title}?` : 'Begin Timed Exam?'}
        description={
          confirmTier
            ? `You are about to start a ${confirmTier.durationMinutes}-minute live practical certification exam with ${confirmTier.stageCount} randomized targets. Once started, the countdown cannot be paused.`
            : ''
        }
        bullets={
          confirmTier
            ? [
                `Countdown starts immediately: ${confirmTier.durationMinutes} minutes total.`,
                `Pass requirement: ${confirmTier.stageCount}/${confirmTier.stageCount} flags verified (${confirmTier.passThresholdPct}%).`,
                'Zero-Hint Exam Guard: hints, vulnerability tags, and writeups are blocked server-side for assigned targets while active.',
                'You may use the built-in Split-Screen HTTP Repeater workspace or launch targets in new tabs.',
              ]
            : undefined
        }
        confirmLabel={confirmTier ? `Start ${confirmTier.code} Now` : 'Start Exam'}
        cancelLabel="Not Ready Yet"
        tone="primary"
        busy={starting}
        onConfirm={() => void handleConfirmStart()}
        onCancel={() => {
          if (!starting) setConfirmTier(null);
        }}
      />
    </div>
  );
}
