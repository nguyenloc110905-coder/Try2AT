'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import InlineError from '../../../components/InlineError';
import MissionsCard from '../../../components/MissionsCard';
import Skeleton from '../../../components/Skeleton';
import { buildActivityPath, updateWeeklyGoal } from '../../../lib/api';
import type {
  ActivityFilterType,
  ActivityTimelineResponse,
  AnalyticsResponse,
  SkillRadarAxis,
  WeeklyVelocityPoint,
} from '../../../lib/types';
import { useApi } from '../../../lib/use-api';
import styles from './progress.module.css';

function formatDuration(mins: number): string {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function formatShortTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86_400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 7 * 86_400) return `${Math.floor(diffSec / 86_400)}d ago`;
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function HexSkillRadar({ axes }: { axes: SkillRadarAxis[] }) {
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const count = axes.length || 6;
  const cx = 170;
  const cy = 152;
  const maxR = 104;
  const rings = [25, 50, 75, 100];

  const pointAt = (index: number, pct: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const ringPoints = (pct: number) =>
    Array.from({ length: count }, (_, i) => {
      const p = pointAt(i, pct);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');

  const dataPolygon = axes
    .map((axis, i) => {
      const p = pointAt(i, Math.max(6, axis.score));
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const activeAxis = axes[activeIdx] ?? axes[0];

  return (
    <div className={styles.radarWrap}>
      <svg
        viewBox="0 0 340 310"
        className={styles.radarSvg}
        role="img"
        aria-label="6-domain security skill radar chart"
      >
        {rings.map((pct) => (
          <polygon
            key={pct}
            points={ringPoints(pct)}
            fill="none"
            stroke="rgba(163, 172, 189, 0.18)"
            strokeWidth={pct === 100 ? '1.3' : '0.9'}
          />
        ))}

        {axes.map((axis, i) => {
          const outer = pointAt(i, 100);
          const labelPos = pointAt(i, 124);
          const isSelected = i === activeIdx;
          return (
            <g key={axis.key}>
              <line
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke={isSelected ? 'rgba(94, 234, 212, 0.5)' : 'rgba(163, 172, 189, 0.18)'}
                strokeWidth={isSelected ? '1.4' : '1'}
              />
              <text
                x={labelPos.x}
                y={labelPos.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={isSelected ? '#5eead4' : '#a3acbd'}
                fontSize="11"
                fontWeight={isSelected ? '700' : '600'}
                style={{ cursor: 'pointer' }}
                onClick={() => setActiveIdx(i)}
              >
                {axis.shortLabel}
              </text>
            </g>
          );
        })}

        <polygon
          points={dataPolygon}
          fill="rgba(94, 234, 212, 0.22)"
          stroke="#5eead4"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {axes.map((axis, i) => {
          const p = pointAt(i, Math.max(6, axis.score));
          const isSelected = i === activeIdx;
          return (
            <circle
              key={`pt-${axis.key}`}
              cx={p.x}
              cy={p.y}
              r={isSelected ? 6 : 4.2}
              fill={isSelected ? '#fbbf24' : '#5eead4'}
              stroke="#0a0c10"
              strokeWidth="1.5"
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setActiveIdx(i)}
              onClick={() => setActiveIdx(i)}
            >
              <title>
                {axis.label}: {axis.score}% ({axis.solved}/{axis.total} labs)
              </title>
            </circle>
          );
        })}
      </svg>

      {activeAxis && (
        <div className={styles.radarReadout}>
          <div>
            <strong>{activeAxis.label}</strong>
            <span className="muted">
              {' '}
              · {activeAxis.solved}/{activeAxis.total} live labs solved
            </span>
          </div>
          <div style={{ color: 'var(--accent)', fontWeight: 700 }}>
            {activeAxis.score}% mastery · {activeAxis.points.toLocaleString()} XP
          </div>
        </div>
      )}
    </div>
  );
}

function WeeklyVelocityChart({ weeks }: { weeks: WeeklyVelocityPoint[] }) {
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, weeks.length - 1));
  const maxSolves = Math.max(1, ...weeks.map((w) => w.solves));
  const totalSolves = weeks.reduce((sum, w) => sum + w.solves, 0);
  const totalXp = weeks.reduce((sum, w) => sum + w.xpEarned, 0);
  const activeWeek = weeks[selectedIdx] ?? weeks[weeks.length - 1];

  return (
    <div>
      <div className={styles.velocityChart} role="img" aria-label="8-week learning velocity chart">
        {weeks.map((w, idx) => {
          const heightPct =
            w.solves > 0 ? Math.max(12, Math.round((w.solves / maxSolves) * 100)) : 4;
          const shortWeek = w.weekLabel.split(' ')[0] ?? w.weekLabel;
          return (
            <div
              key={w.weekStart}
              className={styles.velCol}
              title={`${w.weekLabel}: ${w.solves} solves · ${w.xpEarned} XP · ${w.activeMinutes}m`}
              onMouseEnter={() => setSelectedIdx(idx)}
              onClick={() => setSelectedIdx(idx)}
            >
              <span className={styles.velCount}>{w.solves}</span>
              <div className={styles.velBarTrack}>
                <div
                  className={`${styles.velBar} ${w.solves === 0 ? styles.velBarZero : ''}`}
                  style={{ height: `${heightPct}%` }}
                />
              </div>
              <span className={styles.velLabel}>{shortWeek}</span>
            </div>
          );
        })}
      </div>

      {activeWeek && (
        <div className={styles.velFooter}>
          <div>
            <strong>{activeWeek.weekLabel}</strong>
            <span className="muted">
              {' '}
              · {activeWeek.solves} solve{activeWeek.solves === 1 ? '' : 's'} ·{' '}
              {activeWeek.xpEarned.toLocaleString()} XP · {activeWeek.activeMinutes}m active
            </span>
          </div>
          <span className="muted">
            8-wk total: <strong style={{ color: 'var(--accent)' }}>{totalSolves} solves</strong> (
            {totalXp.toLocaleString()} XP)
          </span>
        </div>
      )}
    </div>
  );
}

export default function ProgressPage() {
  const { data, loading, error, reload } = useApi<AnalyticsResponse>('/me/analytics');
  const [activityFilter, setActivityFilter] = useState<ActivityFilterType>('all');
  const { data: activityData, loading: activityLoading } = useApi<ActivityTimelineResponse>(
    buildActivityPath({ type: activityFilter, limit: 30 }),
  );

  const [goalInput, setGoalInput] = useState<string>('3');
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalSavedMsg, setGoalSavedMsg] = useState<string | null>(null);
  const [copiedCertId, setCopiedCertId] = useState<string | null>(null);

  useEffect(() => {
    if (data?.studyPlan?.weeklyGoalLabs) {
      setGoalInput(String(data.studyPlan.weeklyGoalLabs));
    }
  }, [data?.studyPlan?.weeklyGoalLabs]);

  if (loading && !data) return <Skeleton lines={10} />;
  if (error) return <InlineError message={error.message} />;
  if (!data) return null;

  const pct = (s: number, t: number) => (t > 0 ? Math.round((s / t) * 100) : 0);

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(goalInput, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 100) return;
    setSavingGoal(true);
    setGoalSavedMsg(null);
    try {
      await updateWeeklyGoal(parsed);
      await reload();
      setGoalSavedMsg('Saved');
      setTimeout(() => setGoalSavedMsg(null), 2000);
    } catch {
      setGoalSavedMsg('Failed');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleCopyVerifyLink = async (certId: string) => {
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      await navigator.clipboard.writeText(`${origin}/verify/${encodeURIComponent(certId)}`);
      setCopiedCertId(certId);
      setTimeout(() => setCopiedCertId(null), 2000);
    } catch {
      setCopiedCertId(null);
    }
  };

  const goalRadius = 46;
  const goalCirc = 2 * Math.PI * goalRadius;
  const goalDashOffset =
    goalCirc * (1 - Math.min(100, Math.max(0, data.studyPlan.goalPercent)) / 100);

  return (
    <section aria-labelledby="prog-title">
      <div className={styles.header}>
        <div>
          <h1 id="prog-title" className="h-page">
            Processing &amp; Skill Analytics
          </h1>
          <p className="muted" style={{ margin: '0.4rem 0 0' }}>
            Real-time efficiency telemetry, 6-domain skill radar, adaptive study plan, learning
            paths, and verifiable credentials.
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

      {/* Primary KPI Row */}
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

      {/* Efficiency Telemetry Strip */}
      <div className={styles.telemetryStrip} aria-label="Efficiency telemetry">
        <div className={styles.telemetryTile}>
          <div className={styles.kpiLabel}>Median Time-to-Solve</div>
          <div className={styles.telemetryValue}>
            {data.efficiency.medianSolveMinutes !== null
              ? `${data.efficiency.medianSolveMinutes}m`
              : '—'}
          </div>
          <div className={styles.telemetrySub}>
            {data.efficiency.averageSolveMinutes !== null
              ? `Avg ${data.efficiency.averageSolveMinutes}m per lab`
              : 'Solve a lab to track TTS'}
          </div>
        </div>
        <div className={styles.telemetryTile}>
          <div className={styles.kpiLabel}>First-Try Accuracy</div>
          <div className={styles.telemetryValue} style={{ color: '#4ade80' }}>
            {data.efficiency.firstTryAccuracyPct}%
          </div>
          <div className={styles.telemetrySub}>
            {data.efficiency.totalAttempts} total flag attempts
          </div>
        </div>
        <div className={styles.telemetryTile}>
          <div className={styles.kpiLabel}>Total Active Time</div>
          <div className={styles.telemetryValue}>
            {formatDuration(data.efficiency.totalActiveMinutes)}
          </div>
          <div className={styles.telemetrySub}>Hands-on lab container time</div>
        </div>
        <div className={styles.telemetryTile}>
          <div className={styles.kpiLabel}>Fastest Solve</div>
          <div className={styles.telemetryValue}>
            {data.efficiency.fastestSolve ? `${data.efficiency.fastestSolve.minutes}m` : '—'}
          </div>
          <div className={styles.telemetrySub} title={data.efficiency.fastestSolve?.title ?? ''}>
            {data.efficiency.fastestSolve ? (
              <Link href={`/labs/${data.efficiency.fastestSolve.labId}`}>
                {data.efficiency.fastestSolve.title}
              </Link>
            ) : (
              'No solves yet'
            )}
          </div>
        </div>
        <div className={styles.telemetryTile}>
          <div className={styles.kpiLabel}>ELO &amp; League</div>
          <div className={styles.telemetryValue} style={{ color: 'var(--warn)' }}>
            {data.eloRating} · {data.league}
          </div>
          <div className={styles.telemetrySub}>
            {data.eloTier} · {data.firstBloods} First Blood{data.firstBloods === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Daily & Weekly Missions */}
      <div style={{ marginBottom: '1.5rem' }}>
        <MissionsCard onClaimed={() => void reload()} />
      </div>

      {/* Weekly Goal Ring & Adaptive Study Plan */}
      <section className={styles.section} aria-labelledby="study-plan-title">
        <div style={{ marginBottom: '1rem' }}>
          <h2 id="study-plan-title" className={styles.sectionTitle}>
            Weekly Goal &amp; Adaptive Study Plan
          </h2>
          <p className="muted small" style={{ margin: 0 }}>
            Personalized next-lab queue targeting your weakest security domains and active paths.
          </p>
        </div>

        <div className={styles.studyGrid}>
          <div className={styles.goalPanel}>
            <div className={styles.kpiLabel}>This Week&apos;s Target</div>
            <svg
              width="116"
              height="116"
              viewBox="0 0 116 116"
              role="img"
              aria-label={`Weekly goal progress ${data.studyPlan.solvesThisWeek} of ${data.studyPlan.weeklyGoalLabs} labs`}
            >
              <circle
                cx="58"
                cy="58"
                r={goalRadius}
                fill="none"
                stroke="#1b2230"
                strokeWidth="10"
              />
              <circle
                cx="58"
                cy="58"
                r={goalRadius}
                fill="none"
                stroke={data.studyPlan.goalMet ? '#4ade80' : '#5eead4'}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={goalCirc}
                strokeDashoffset={goalDashOffset}
                transform="rotate(-90 58 58)"
              />
              <text x="58" y="55" textAnchor="middle" fill="#e8eaf0" fontSize="22" fontWeight="700">
                {data.studyPlan.solvesThisWeek}/{data.studyPlan.weeklyGoalLabs}
              </text>
              <text x="58" y="72" textAnchor="middle" fill="#a3acbd" fontSize="10">
                {data.studyPlan.goalMet ? 'GOAL MET!' : 'LABS / WK'}
              </text>
            </svg>

            <form className={styles.goalForm} onSubmit={handleSaveGoal}>
              <label htmlFor="weekly-goal-input" className="small muted">
                Target:
              </label>
              <input
                id="weekly-goal-input"
                type="number"
                min={1}
                max={100}
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                className={styles.goalInput}
              />
              <button type="submit" className="btn btn-ghost" disabled={savingGoal}>
                {savingGoal ? '...' : 'Save'}
              </button>
            </form>
            {goalSavedMsg && (
              <span className="small" style={{ color: 'var(--accent)' }}>
                {goalSavedMsg}
              </span>
            )}
            {data.studyPlan.weakestDomain && (
              <div className="small muted">
                Focus domain:{' '}
                <strong style={{ color: 'var(--fg)' }}>{data.studyPlan.weakestDomain.label}</strong>{' '}
                ({data.studyPlan.weakestDomain.score}%)
              </div>
            )}
          </div>

          <div className={styles.recList}>
            {data.studyPlan.recommendations.length === 0 ? (
              <div className={styles.recCard}>
                <div>
                  <strong>All live catalog labs completed!</strong>
                  <div className="muted small">
                    Outstanding mastery — review completed paths or download your verified
                    certificates below.
                  </div>
                </div>
              </div>
            ) : (
              data.studyPlan.recommendations.map((rec) => (
                <article key={rec.labId} className={styles.recCard}>
                  <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                    <span
                      className={`${styles.reasonTag} ${rec.inProgress ? styles.reasonWarn : ''}`}
                    >
                      {rec.reasonTag}
                    </span>
                    <div style={{ fontWeight: 700, fontSize: '1rem' }}>{rec.title}</div>
                    <div className="muted small" style={{ marginTop: '0.2rem' }}>
                      {rec.topic} · {rec.difficulty.toUpperCase()} · ~{rec.estimatedMinutes}m · +
                      {rec.xpValue} XP
                    </div>
                  </div>
                  <Link href={`/labs/${rec.labId}`} className="btn btn-primary">
                    {rec.inProgress ? 'Resume Lab →' : 'Launch Lab →'}
                  </Link>
                </article>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Skill Radar + 8-Week Learning Velocity */}
      <div className={styles.twoCol}>
        <section
          className={styles.section}
          style={{ marginBottom: 0 }}
          aria-labelledby="radar-title"
        >
          <h2 id="radar-title" className={styles.sectionTitle}>
            6-Domain Skill Radar
          </h2>
          <p className="muted small" style={{ margin: 0 }}>
            Normalized mastery across core commercial web, API, and AI security domains. Click or
            hover any vertex to inspect.
          </p>
          <HexSkillRadar axes={data.skillRadar} />
        </section>

        <section
          className={styles.section}
          style={{ marginBottom: 0 }}
          aria-labelledby="velocity-title"
        >
          <h2 id="velocity-title" className={styles.sectionTitle}>
            8-Week Learning Velocity
          </h2>
          <p className="muted small" style={{ margin: 0 }}>
            Weekly labs solved and XP earned across the last 8 ISO weeks.
          </p>
          <WeeklyVelocityChart weeks={data.weeklyVelocity} />
        </section>
      </div>

      {/* Structured Learning Paths */}
      <section className={styles.section} aria-labelledby="paths-title">
        <h2 id="paths-title" className={styles.sectionTitle}>
          Structured Learning Paths
        </h2>
        <p className="muted small">
          Open any path to view its step-by-step curriculum roadmap. Complete 100% of live labs in a
          path to unlock a downloadable PDF certificate.
        </p>
        <div className={styles.pathGrid}>
          {data.learningPaths.map((p) => (
            <article
              key={p.id}
              className={`${styles.pathCard} ${p.completed ? styles.pathComplete : ''}`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                <Link href={`/paths/${p.id}`} style={{ fontWeight: 700 }}>
                  {p.title}
                </Link>
                <span className="muted small">{p.percent}%</span>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                {p.subtitle}
              </p>
              <div className={styles.barTrack}>
                <div className={styles.barFill} style={{ width: `${p.percent}%` }} />
              </div>
              <div className={`small muted ${styles.pathActions}`}>
                <span>
                  {p.solvedCount} / {p.totalCount} labs solved
                </span>
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                  {p.certificateId && <strong style={{ color: 'var(--accent)' }}>Certified</strong>}
                  <Link href={`/paths/${p.id}`} style={{ color: 'var(--accent)', fontWeight: 600 }}>
                    View Roadmap →
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Earned Certificates */}
      {data.certificates.length > 0 && (
        <section className={styles.section} aria-labelledby="certs-title">
          <h2 id="certs-title" className={styles.sectionTitle}>
            Earned Certificates &amp; Public Verification
          </h2>
          <div style={{ display: 'grid', gap: '0.9rem', marginTop: '0.9rem' }}>
            {data.certificates.map((c) => (
              <div key={c.id} className={styles.certCard}>
                <div>
                  <div className={styles.kpiLabel} style={{ color: 'var(--warn)' }}>
                    Try2AT Verified Credential
                  </div>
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
                <div className={styles.certButtons}>
                  <a
                    href={`/api/certificates/${encodeURIComponent(c.id)}/pdf`}
                    className="btn btn-primary"
                    download
                  >
                    Download PDF
                  </a>
                  <Link href={`/verify/${encodeURIComponent(c.id)}`} className="btn btn-ghost">
                    Verify Public Link
                  </Link>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => handleCopyVerifyLink(c.id)}
                  >
                    {copiedCertId === c.id ? 'Copied ✓' : 'Copy URL'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 84-Day Heatmap + Difficulty Mastery */}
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

      {/* Filterable Activity Timeline */}
      <section className={styles.section} aria-labelledby="activity-title">
        <div className={styles.filterRow}>
          <div>
            <h2
              id="activity-title"
              className={styles.sectionTitle}
              style={{ marginBottom: '0.15rem' }}
            >
              Training Activity Timeline
            </h2>
            <p className="muted small" style={{ margin: 0 }}>
              Chronological audit log of your lab solves, container launches, and academy sessions.
            </p>
          </div>
          <div className={styles.filterTabs} role="tablist" aria-label="Filter activity by type">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'solve', label: 'Solves' },
                { id: 'launch', label: 'Launches' },
                { id: 'login', label: 'Logins' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activityFilter === tab.id}
                className={`${styles.filterTab} ${
                  activityFilter === tab.id ? styles.filterTabActive : ''
                }`}
                onClick={() => setActivityFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activityLoading && !activityData ? (
          <Skeleton lines={4} />
        ) : !activityData || activityData.items.length === 0 ? (
          <p className="muted small" style={{ margin: '0.5rem 0 0' }}>
            No {activityFilter === 'all' ? '' : `${activityFilter} `}events recorded yet. Launch a
            lab to start building your timeline!
          </p>
        ) : (
          <ul className={styles.activityList}>
            {activityData.items.map((item) => (
              <li key={item.id} className={styles.activityItem}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <span
                    className={`${styles.activityTypeBadge} ${
                      item.type === 'solve'
                        ? styles.typeSolve
                        : item.type === 'launch'
                          ? styles.typeLaunch
                          : styles.typeLogin
                    }`}
                  >
                    {item.type}
                  </span>
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      {item.labId ? (
                        <Link href={`/labs/${item.labId}`}>{item.summary}</Link>
                      ) : (
                        item.summary
                      )}
                    </div>
                    <div className="muted small">
                      {item.topic
                        ? `${item.topic}`
                        : item.provider
                          ? `Provider: ${item.provider}`
                          : 'Academy session'}
                      {item.difficulty ? ` · ${item.difficulty.toUpperCase()}` : ''}
                      {item.xpAwarded ? ` · +${item.xpAwarded} XP` : ''}
                    </div>
                  </div>
                </div>
                <time className="small muted" dateTime={item.isoTime} title={item.isoTime}>
                  {formatShortTime(item.ts)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Achievement Badges */}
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

      {/* Topic Skill Matrix */}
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
