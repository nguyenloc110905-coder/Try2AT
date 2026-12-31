'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useRef, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import InlineError from '@/components/InlineError';
import Skeleton from '@/components/Skeleton';
import { ApiError, startExamAttempt } from '@/lib/api';
import type { BillingPlansResponse, ExamOverviewResponse, ExamTierOverview } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { useExamCountdown } from '@/lib/use-exam-countdown';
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
  const overview = useApi<ExamOverviewResponse>('/exams', true);
  const needsVouchers = overview.data?.tiers.some(
    (tier) => tier.access?.blockedBy === 'voucher_required',
  );
  const voucherSales = useApi<BillingPlansResponse>(needsVouchers ? '/billing/plans' : null);
  const [confirmTier, setConfirmTier] = useState<ExamTierOverview | null>(null);
  const [starting, setStarting] = useState(false);
  const startRequest = useRef<{ tier: string; id: string } | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  const active = overview.data?.activeAttempt ?? null;

  const remainingSec = useExamCountdown(
    active?.status === 'in_progress' ? active : null,
    overview.reload,
  );

  async function handleConfirmStart() {
    if (!confirmTier || starting) return;
    if (startRequest.current?.tier !== confirmTier.id) {
      startRequest.current = { tier: confirmTier.id, id: crypto.randomUUID() };
    }
    setStarting(true);
    setStartError(null);
    try {
      const attempt = await startExamAttempt(confirmTier.id, startRequest.current.id);
      setConfirmTier(null);
      window.location.assign(`/exam/${encodeURIComponent(attempt.id)}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setStartError(err.message);
      } else {
        setStartError('Could not launch the practical certification exam. Please try again.');
      }
      setConfirmTier(null);
      setStarting(false);
      void overview.reload();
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
      {/* Compact Hero Header so all 3 Certification Tiers sit above the fold */}
      <section className={styles.hero} aria-labelledby="exam-hall-title">
        <span className={styles.eyebrow}>Practical Certification Exam Hall</span>
        <PageTitle
          id="exam-hall-title"
          className={styles.heroTitle}
          text="Practical Web Security Certifications"
        />
        <p className={styles.heroSubtitle}>
          Exploit randomized, tenant-isolated applications in a timed zero-hint practical exam to
          earn a verifiable PDF credential.
        </p>
        <div className={styles.specStrip} aria-label="Exam guarantees">
          <span className={styles.specChip}>Timed Live Targets</span>
          <span className={styles.specChip}>Strict Zero-Hint Guard</span>
          <span className={styles.specChip}>Instant Auto-Grading</span>
          <span className={styles.specChip}>Verifiable PDF Certs</span>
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
            const voucherCount = tier.access?.voucherCount;
            const accessBlock = tier.access?.blockedBy;
            const voucherOnSale =
              voucherSales.data?.checkoutOpen &&
              voucherSales.data.voucherSkus.some((sku) => sku.tierId === tier.id);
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
                  ) : !blockedByOtherActive && accessBlock === 'voucher_required' ? (
                    <>
                      <p className="muted small" role="status">
                        A {tier.code} voucher is required to start. You have {voucherCount ?? 0}.
                        {voucherSales.loading && ' Checking voucher sales…'}
                        {voucherSales.error && ' Voucher sales status is unavailable.'}
                        {voucherSales.data &&
                          !voucherSales.error &&
                          !voucherOnSale &&
                          ' This voucher is currently unavailable for purchase.'}
                      </p>
                      {voucherOnSale && !voucherSales.error && (
                        <Link href="/billing#exam-vouchers" className="btn btn-primary">
                          View exam vouchers
                        </Link>
                      )}
                      {voucherSales.error && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={voucherSales.reload}
                        >
                          Retry voucher sales check
                        </button>
                      )}
                    </>
                  ) : !blockedByOtherActive && accessBlock === 'retake_cooldown' ? (
                    <>
                      <p className="muted small">
                        The waiting period before your next attempt is still active.
                      </p>
                      <button type="button" className="btn btn-ghost" onClick={overview.reload}>
                        Check exam availability
                      </button>
                    </>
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
              Complete history of your timed zero-hint practical exam attempts and earned verifiable
              credentials.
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
                ...(confirmTier.access?.voucherCount != null
                  ? [`Starting uses one ${confirmTier.code} voucher.`]
                  : []),
                `Pass requirement: ${confirmTier.stageCount}/${confirmTier.stageCount} flags verified (${confirmTier.passThresholdPct}%).`,
                'Zero-Hint Exam Guard: hints, vulnerability tags, and writeups are blocked server-side for assigned targets while active.',
                'You may use the built-in Split-Screen HTTP Forge workspace or launch targets in new tabs.',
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
