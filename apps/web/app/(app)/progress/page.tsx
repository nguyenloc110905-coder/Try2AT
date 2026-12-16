'use client';
import Link from 'next/link';
import InlineError from '../../../components/InlineError';
import Skeleton from '../../../components/Skeleton';
import type { AnalyticsResponse } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';
import styles from './progress.module.css';

export default function ProgressPage() {
  const { data, loading, error } = useApi<AnalyticsResponse>('/me/analytics');

  if (loading && !data) return <Skeleton lines={8} />;
  if (error) return <InlineError message={error.message} />;
  if (!data) return null;

  const pct = (s: number, t: number) => (t > 0 ? Math.round((s / t) * 100) : 0);

  return (
    <section aria-labelledby="prog-title">
      <div className={styles.header}>
        <div>
          <h1 id="prog-title" className="h-page">
            Progress &amp; Skill Matrix
          </h1>
          <p className="muted" style={{ margin: '0.4rem 0 0' }}>
            Track your mastery across OWASP vulnerability domains, structured paths, streaks, and
            earned credentials.
          </p>
        </div>
        <div className="row">
          <Link href="/labs" className="btn btn-primary">
            Continue Training
          </Link>
          <Link href="/leaderboard" className="btn btn-ghost">
            Hall of Fame
          </Link>
        </div>
      </div>

      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Rank Tier</div>
          <div className={styles.kpiValue} style={{ color: 'var(--accent)' }}>
            {data.rankTier}
          </div>
          <div className={styles.kpiSub}>
            {data.nextTier
              ? `${data.pointsToNext} pts to ${data.nextTier}`
              : 'Maximum academy tier reached'}
          </div>
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Total Points</div>
          <div className={styles.kpiValue}>{data.totalPoints.toLocaleString()}</div>
          <div className={styles.kpiSub}>
            {data.rankPosition
              ? `Global Rank #${data.rankPosition} of ${data.totalRankedUsers}`
              : 'Unranked (private)'}
          </div>
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Live Labs Solved</div>
          <div className={styles.kpiValue}>
            {data.solvedCount} / {data.totalLiveLabs}
          </div>
          <div className={styles.kpiSub}>
            {pct(data.solvedCount, data.totalLiveLabs)}% of active lab catalog
          </div>
        </div>
        <div className={styles.kpiCard}>
          <div className={styles.kpiLabel}>Active Streak</div>
          <div className={styles.kpiValue}>{data.currentStreak} days</div>
          <div className={styles.kpiSub}>Longest streak: {data.longestStreak} days</div>
        </div>
      </div>

      <div className={styles.twoCol}>
        <div className={styles.section} style={{ marginBottom: 0 }}>
          <h2 className={styles.sectionTitle}>84-Day Activity Heatmap</h2>
          <p className="muted small">
            Every lab launch, flag submission, and solve contributes to your daily research streak.
          </p>
          <div className={styles.heatmapGrid} role="img" aria-label="84-day activity heatmap">
            {data.heatmap84Days.map((d) => (
              <div
                key={d.date}
                title={`${d.date}: ${d.count} actions`}
                className={`${styles.heatCell} ${
                  d.level === 1
                    ? styles.heatL1
                    : d.level === 2
                      ? styles.heatL2
                      : d.level === 3
                        ? styles.heatL3
                        : d.level === 4
                          ? styles.heatL4
                          : ''
                }`}
              />
            ))}
          </div>
          <div className={styles.legend}>
            <span>Less</span>
            <span className={`${styles.legendBox}`} style={{ background: '#1b2230' }} />
            <span className={`${styles.legendBox} ${styles.heatL1}`} />
            <span className={`${styles.legendBox} ${styles.heatL2}`} />
            <span className={`${styles.legendBox} ${styles.heatL3}`} />
            <span className={`${styles.legendBox} ${styles.heatL4}`} />
            <span>More</span>
          </div>
        </div>

        <div className={styles.section} style={{ marginBottom: 0 }}>
          <h2 className={styles.sectionTitle}>Difficulty Mastery</h2>
          <p className="muted small">Breakdown of solved live labs across all three skill tiers.</p>

          <div className={styles.tierRow} style={{ marginTop: '1.1rem' }}>
            <div className={styles.tierHead}>
              <strong>Apprentice (100 pts)</strong>
              <span className="muted">
                {data.tierBreakdown.apprentice.solved} / {data.tierBreakdown.apprentice.total}
              </span>
            </div>
            <div className={styles.barTrack}>
              <div
                className={`${styles.barFill} ${styles.barApprentice}`}
                style={{
                  width: `${pct(data.tierBreakdown.apprentice.solved, data.tierBreakdown.apprentice.total)}%`,
                }}
              />
            </div>
          </div>

          <div className={styles.tierRow}>
            <div className={styles.tierHead}>
              <strong>Practitioner (250 pts)</strong>
              <span className="muted">
                {data.tierBreakdown.practitioner.solved} / {data.tierBreakdown.practitioner.total}
              </span>
            </div>
            <div className={styles.barTrack}>
              <div
                className={`${styles.barFill} ${styles.barPractitioner}`}
                style={{
                  width: `${pct(data.tierBreakdown.practitioner.solved, data.tierBreakdown.practitioner.total)}%`,
                }}
              />
            </div>
          </div>

          <div className={styles.tierRow}>
            <div className={styles.tierHead}>
              <strong>Expert (500 pts)</strong>
              <span className="muted">
                {data.tierBreakdown.expert.solved} / {data.tierBreakdown.expert.total}
              </span>
            </div>
            <div className={styles.barTrack}>
              <div
                className={`${styles.barFill} ${styles.barExpert}`}
                style={{
                  width: `${pct(data.tierBreakdown.expert.solved, data.tierBreakdown.expert.total)}%`,
                }}
              />
            </div>
          </div>

          {data.dailyFeaturedLab && (
            <div
              style={{
                marginTop: '1.25rem',
                padding: '0.9rem 1rem',
                borderRadius: '10px',
                border: '1px solid var(--line)',
                background: 'var(--bg2)',
              }}
            >
              <div className={styles.kpiLabel}>Daily Featured Lab</div>
              <div style={{ fontWeight: 700, margin: '0.25rem 0' }}>
                {data.dailyFeaturedLab.title}
              </div>
              <div className="muted small" style={{ marginBottom: '0.6rem' }}>
                {data.dailyFeaturedLab.topic} · {data.dailyFeaturedLab.difficulty.toUpperCase()}
              </div>
              <Link href={`/labs/${data.dailyFeaturedLab.id}`} className="btn btn-primary">
                Open Today&apos;s Lab →
              </Link>
            </div>
          )}
        </div>
      </div>

      <section className={styles.section} aria-labelledby="paths-title">
        <h2 id="paths-title" className={styles.sectionTitle}>
          Structured Learning Paths
        </h2>
        <p className="muted small">
          Finish every live lab in a path to automatically receive a verifiable Try2AT completion
          certificate.
        </p>
        <div className={styles.pathGrid}>
          {data.learningPaths.map((p) => (
            <article
              key={p.id}
              className={`${styles.pathCard} ${p.completed ? styles.pathComplete : ''}`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                <strong>{p.title}</strong>
                <span className="muted small">{p.percent}%</span>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                {p.subtitle}
              </p>
              <div className={styles.barTrack}>
                <div className={styles.barFill} style={{ width: `${p.percent}%` }} />
              </div>
              <div
                className="small muted"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <span>
                  {p.solvedCount} / {p.totalCount} labs solved
                </span>
                {p.certificateId ? (
                  <strong style={{ color: 'var(--accent)' }}>Certified · {p.certificateId}</strong>
                ) : p.availableLabIds[0] ? (
                  <Link
                    href={`/labs/${p.availableLabIds.find((id) => !p.solvedLabIds.includes(id)) ?? p.availableLabIds[0]}`}
                  >
                    Start next →
                  </Link>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="badges-title">
        <h2 id="badges-title" className={styles.sectionTitle}>
          Achievement Badges ({data.badges.filter((b) => b.unlocked).length}/{data.badges.length})
        </h2>
        <div className={styles.badgeGrid}>
          {data.badges.map((b) => (
            <article
              key={b.id}
              className={`${styles.badgeCard} ${b.unlocked ? styles.badgeUnlocked : ''}`}
            >
              <div
                style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem' }}
              >
                <strong>{b.title}</strong>
                <span
                  className="small"
                  style={{ color: b.unlocked ? 'var(--accent)' : 'var(--muted)' }}
                >
                  {b.unlocked ? 'Unlocked' : b.progress}
                </span>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                {b.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      {data.certificates.length > 0 && (
        <section className={styles.section} aria-labelledby="certs-title">
          <h2 id="certs-title" className={styles.sectionTitle}>
            Earned Certificates
          </h2>
          <div style={{ display: 'grid', gap: '0.9rem', marginTop: '0.9rem' }}>
            {data.certificates.map((c) => (
              <div key={c.id} className={styles.certCard}>
                <div>
                  <div className={styles.kpiLabel}>Try2AT Verified Credential</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: '0.2rem' }}>
                    {c.pathTitle}
                  </div>
                  <div className="muted small">
                    Credential ID: <code>{c.id}</code> · Issued{' '}
                    {new Date(c.issuedAt).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </div>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                  Print / Save PDF
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {data.topicProgress.length > 0 && (
        <section className={styles.section} aria-labelledby="topics-title">
          <h2 id="topics-title" className={styles.sectionTitle}>
            Topic Skill Matrix
          </h2>
          <div className={styles.topicList}>
            {data.topicProgress.map((t) => (
              <div key={t.slug} className={styles.topicItem}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginBottom: '0.4rem',
                  }}
                >
                  <strong style={{ fontSize: '0.92rem' }}>{t.title}</strong>
                  <span className="small muted">
                    {t.solved}/{t.total}
                  </span>
                </div>
                <div className={styles.barTrack}>
                  <div className={styles.barFill} style={{ width: `${pct(t.solved, t.total)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
