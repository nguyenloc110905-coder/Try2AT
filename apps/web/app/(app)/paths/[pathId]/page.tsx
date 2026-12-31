'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import InlineError from '../../../../components/InlineError';
import Skeleton from '../../../../components/Skeleton';
import { formatDifficulty } from '../../../../lib/format';
import type { Difficulty, LearningPathDetail } from '../../../../lib/types';
import { useApi } from '../../../../lib/use-api';
import styles from './path-detail.module.css';

function formatMinutes(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function diffClass(d: Difficulty): string {
  if (d === 'apprentice') return styles.diffApprentice;
  if (d === 'expert') return styles.diffExpert;
  return styles.diffPractitioner;
}

export default function LearningPathDetailPage() {
  const params = useParams<{ pathId: string }>();
  const pathId = typeof params?.pathId === 'string' ? params.pathId : '';
  const { data, loading, error } = useApi<LearningPathDetail>(
    pathId ? `/paths/${encodeURIComponent(pathId)}` : '/paths',
  );

  if (loading && !data) return <Skeleton lines={8} />;
  if (error) return <InlineError message={error.message} />;
  if (!data) return null;

  const titleById = new Map(data.steps.map((s) => [s.labId, s.title]));
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.min(100, Math.max(0, data.percent)) / 100);
  const remainingCount =
    data.certificateRemaining ?? Math.max(0, data.liveSteps - data.solvedSteps);
  const unavailable = data.certificateUnavailable ?? 0;
  const credential = data.certificateId;
  const revoked = data.certificateRevoked;
  const canDownload = Boolean(credential && !revoked);

  return (
    <section aria-labelledby="path-detail-title">
      <Link href="/progress" className={styles.breadcrumb}>
        ← Back to Progress &amp; Analytics
      </Link>

      <header className={styles.hero}>
        <div className={styles.heroLeft}>
          <span className={`${styles.diffBadge} ${diffClass(data.difficulty)}`}>
            {formatDifficulty(data.difficulty)} Path
          </span>
          <PageTitle
            id="path-detail-title"
            className="h-page"
            style={{ marginBottom: '0.45rem' }}
            text={data.title}
          />
          <p className="muted" style={{ margin: 0, maxWidth: '62ch' }}>
            {data.subtitle}
          </p>

          <div className={styles.heroStats}>
            <div>
              <div className={styles.heroStatLabel}>Modules</div>
              <div className={styles.heroStatValue}>
                {data.solvedSteps} / {data.liveSteps} solved
              </div>
            </div>
            <div>
              <div className={styles.heroStatLabel}>Est. Duration</div>
              <div className={styles.heroStatValue}>
                ~{formatMinutes(data.estimatedTotalMinutes)}
              </div>
            </div>
            <div>
              <div className={styles.heroStatLabel}>Path XP</div>
              <div className={styles.heroStatValue}>
                {data.earnedXp.toLocaleString()} / {data.totalXp.toLocaleString()} XP
              </div>
            </div>
            <div>
              <div className={styles.heroStatLabel}>Certificate</div>
              <div
                className={styles.heroStatValue}
                style={{
                  color: revoked ? 'var(--warn)' : canDownload ? 'var(--accent)' : 'var(--muted)',
                }}
              >
                {revoked
                  ? 'Revoked'
                  : canDownload
                    ? 'Earned'
                    : `${remainingCount} lab${remainingCount === 1 ? '' : 's'} left`}
              </div>
            </div>
          </div>
        </div>

        <div className={styles.ringBox}>
          <svg
            width="124"
            height="124"
            viewBox="0 0 124 124"
            role="img"
            aria-label={`${data.percent}% path completion`}
          >
            <circle cx="62" cy="62" r={radius} fill="none" stroke="#1b2230" strokeWidth="10" />
            <circle
              cx="62"
              cy="62"
              r={radius}
              fill="none"
              stroke={data.completed ? '#fbbf24' : '#a6ff3d'}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 62 62)"
            />
            <text x="62" y="58" textAnchor="middle" fill="#e8eaf0" fontSize="24" fontWeight="700">
              {data.percent}%
            </text>
            <text x="62" y="76" textAnchor="middle" fill="#a3acbd" fontSize="11">
              COMPLETE
            </text>
          </svg>
          {data.nextLabId ? (
            <Link href={`/labs/${data.nextLabId}`} className="btn btn-primary">
              Continue Path →
            </Link>
          ) : credential && !revoked ? (
            <a
              href={`/api/certificates/${encodeURIComponent(credential)}/pdf`}
              className="btn btn-primary"
              download
            >
              Download PDF
            </a>
          ) : null}
        </div>
      </header>

      <div className={`${styles.certBanner} ${canDownload ? styles.certBannerEarned : ''}`}>
        <div>
          <div className={styles.certEyebrow}>
            {revoked
              ? 'Credential Revoked'
              : canDownload
                ? 'Verified Academy Credential Unlocked'
                : 'Verifiable Certificate Track'}
          </div>
          {revoked ? (
            <p className="muted small">
              This credential was revoked. View its public record for details.
            </p>
          ) : credential ? (
            <>
              <div style={{ fontWeight: 700, fontSize: '1.08rem', marginTop: '0.2rem' }}>
                Credential ID: <code style={{ color: 'var(--accent)' }}>{credential}</code>
              </div>
              <div className="muted small">
                Issued{' '}
                {data.issuedAt
                  ? new Date(data.issuedAt).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })
                  : 'Today'}{' '}
                · Cryptographically verifiable online and downloadable as a PDF certificate.
              </div>
            </>
          ) : (
            <div className="muted small" style={{ marginTop: '0.2rem' }}>
              Complete the required labs in this roadmap ({remainingCount} remaining) to earn the
              certificate.{' '}
              {unavailable > 0 &&
                `${unavailable} required lab${unavailable === 1 ? ' is' : 's are'} temporarily unavailable.`}
            </div>
          )}
        </div>

        <div className={styles.certActions}>
          {credential ? (
            <>
              {!revoked && (
                <a
                  href={`/api/certificates/${encodeURIComponent(credential)}/pdf`}
                  className="btn btn-primary"
                  download
                >
                  Download Official PDF
                </a>
              )}
              <Link href={`/verify/${encodeURIComponent(credential)}`} className="btn btn-ghost">
                Public Verification Page →
              </Link>
            </>
          ) : data.nextLabId ? (
            <Link href={`/labs/${data.nextLabId}`} className="btn btn-primary">
              Launch Next Lab →
            </Link>
          ) : null}
        </div>
      </div>

      <section className={styles.timelineSection} aria-labelledby="roadmap-heading">
        <div className={styles.timelineHeader}>
          <div>
            <h2 id="roadmap-heading" style={{ fontSize: '1.25rem', marginBottom: '0.25rem' }}>
              Step-by-Step Curriculum Roadmap
            </h2>
            <p className="muted small" style={{ margin: 0 }}>
              Complete modules in recommended order to build layered offensive &amp; defensive
              mastery.
            </p>
          </div>
          <span className="small muted">
            {data.liveSteps} live{data.upcomingSteps > 0 ? ` · ${data.upcomingSteps} upcoming` : ''}
          </span>
        </div>

        <ol className={styles.timelineList}>
          {data.steps.map((step) => {
            const isSolved = step.status === 'solved';
            const isInProgress = step.status === 'in_progress';
            const isUpcoming = step.availability === 'upcoming';
            const prereqTitle =
              step.prerequisites.length > 0
                ? (titleById.get(step.prerequisites[0]) ?? step.prerequisites[0])
                : null;

            return (
              <li key={step.labId} className={styles.stepItem}>
                <div
                  className={`${styles.stepNode} ${
                    isUpcoming
                      ? styles.nodeUpcoming
                      : isSolved
                        ? styles.nodeSolved
                        : isInProgress
                          ? styles.nodeInProgress
                          : ''
                  }`}
                  aria-hidden="true"
                >
                  {isSolved ? '✓' : String(step.order).padStart(2, '0')}
                </div>

                <article
                  className={`${styles.stepCard} ${
                    isUpcoming
                      ? styles.stepCardUpcoming
                      : isSolved
                        ? styles.stepCardSolved
                        : isInProgress
                          ? styles.stepCardInProgress
                          : ''
                  }`}
                >
                  <div style={{ minWidth: 0, flex: '1 1 320px' }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.55rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <strong style={{ fontSize: '1.02rem' }}>{step.title}</strong>
                      <span
                        className={`${styles.pill} ${
                          isUpcoming
                            ? styles.statusUpcoming
                            : isSolved
                              ? styles.statusSolved
                              : isInProgress
                                ? styles.statusInProgress
                                : ''
                        }`}
                      >
                        {isUpcoming
                          ? 'Upcoming'
                          : isSolved
                            ? 'Solved'
                            : isInProgress
                              ? 'In Progress'
                              : 'Not Started'}
                      </span>
                    </div>

                    <div className={styles.stepMeta}>
                      <span className={styles.pill}>{step.topic}</span>
                      <span className={`${styles.pill} ${diffClass(step.difficulty)}`}>
                        {formatDifficulty(step.difficulty).toUpperCase()}
                      </span>
                      <span>~{step.estimatedMinutes} min</span>
                      <span>+{step.xpValue} XP</span>
                      {prereqTitle && <span>Recommended after: {prereqTitle}</span>}
                    </div>

                    {isSolved && step.solvedAt && (
                      <div className="small muted" style={{ marginTop: '0.35rem' }}>
                        Solved on{' '}
                        {new Date(step.solvedAt).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                        {step.activeMinutes > 0 ? ` · ${step.activeMinutes}m active` : ''}
                        {step.wrongSubmits === 0 ? ' · First-try clean solve' : ''}
                      </div>
                    )}
                  </div>

                  <div>
                    {isUpcoming ? (
                      <span className="btn btn-ghost" aria-disabled="true">
                        Coming Soon
                      </span>
                    ) : (
                      <Link
                        href={`/labs/${step.labId}`}
                        className={isSolved ? 'btn btn-ghost' : 'btn btn-primary'}
                      >
                        {isSolved ? 'Review Lab' : isInProgress ? 'Resume Lab →' : 'Launch Lab →'}
                      </Link>
                    )}
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      </section>
    </section>
  );
}
