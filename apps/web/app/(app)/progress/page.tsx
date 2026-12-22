'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import InlineError from '../../../components/InlineError';
import Skeleton from '../../../components/Skeleton';
import { buildActivityPath, updateWeeklyGoal } from '../../../lib/api';
import { formatDays } from '../../../lib/format';
import type {
  ActivityFilterType,
  ActivityTimelineResponse,
  AnalyticsResponse,
  SkillRadarAxis,
  WeeklyVelocityPoint,
} from '../../../lib/types';
import { useApi } from '../../../lib/use-api';
import styles from './progress.module.css';

type ProgressTab = 'overview' | 'skills' | 'credentials';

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
            stroke="var(--line)"
            strokeOpacity={pct === 100 ? '0.9' : '0.6'}
            strokeWidth={pct === 100 ? '1.2' : '0.9'}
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
                stroke={isSelected ? 'var(--accent)' : 'var(--line)'}
                strokeOpacity={isSelected ? '0.7' : '0.7'}
                strokeWidth={isSelected ? '1.4' : '1'}
              />
              <text
                x={labelPos.x}
                y={labelPos.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={isSelected ? 'var(--accent)' : 'var(--muted)'}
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
          fill="var(--accent)"
          fillOpacity="0.18"
          stroke="var(--accent)"
          strokeWidth="2.2"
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
              r={isSelected ? 5.8 : 4}
              fill={isSelected ? 'var(--warn)' : 'var(--accent)'}
              stroke="var(--card)"
              strokeWidth="1.6"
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
  const [activeTab, setActiveTab] = useState<ProgressTab>('overview');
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
  const topRecommendations = data.studyPlan.recommendations.slice(0, 3);
  const unlockedBadgesCount = data.badges.filter((b) => b.unlocked).length;

  return (
    <section aria-labelledby="prog-title">
      <div className={styles.header}>
        <div>
          <PageTitle id="prog-title" className="h-page" text="Progress &amp; Skill Analytics" />
          <p className="muted small" style={{ margin: '0.35rem 0 0' }}>
            Track solved labs, security domain mastery, learning paths, and verifiable credentials.
          </p>
        </div>
        <div className="row">
          <Link href="/labs" className="btn btn-primary btn-sm">
            Continue Training
          </Link>
          <Link href="/leaderboard" className="btn btn-ghost btn-sm">
            Leaderboard
          </Link>
        </div>
      </div>

      {/* 3 Calm Top-Level Tabs */}
      <div className={styles.pageTabs} role="tablist" aria-label="Progress sections">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'skills', label: 'Skills & Paths' },
            {
              id: 'credentials',
              label: `Credentials & Log (${data.certificates.length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`${styles.pageTab} ${activeTab === tab.id ? styles.pageTabActive : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ===== TAB 1: OVERVIEW ===== */}
      {activeTab === 'overview' && (
        <div role="tabpanel" aria-label="Overview">
          <div className={styles.kpiGrid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiLabel}>Solved</div>
              <div className={styles.kpiValue}>
                {data.solvedCount} / {data.totalLiveLabs}
              </div>
              <div className={styles.kpiSub}>
                {pct(data.solvedCount, data.totalLiveLabs)}% of playable catalog
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiLabel}>XP &amp; League</div>
              <div className={styles.kpiValue} style={{ color: 'var(--accent)' }}>
                {data.totalPoints.toLocaleString()} XP
              </div>
              <div className={styles.kpiSub}>
                {data.league} League · ELO {data.eloRating}
                {data.rankPosition ? ` · #${data.rankPosition}` : ''}
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiLabel}>Active Streak</div>
              <div className={styles.kpiValue}>{formatDays(data.currentStreak)}</div>
              <div className={styles.kpiSub}>
                Longest: {formatDays(data.longestStreak)} ·{' '}
                {formatDuration(data.efficiency.totalActiveMinutes)} active
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiLabel}>First-Try Accuracy</div>
              <div className={styles.kpiValue} style={{ color: 'var(--success)' }}>
                {data.efficiency.firstTryAccuracyPct}%
              </div>
              <div className={styles.kpiSub}>
                {data.efficiency.medianSolveMinutes !== null
                  ? `Median solve ${data.efficiency.medianSolveMinutes}m`
                  : `${data.efficiency.totalAttempts} flag attempts`}
              </div>
            </div>
          </div>

          <section className={styles.section} aria-labelledby="study-plan-title">
            <div style={{ marginBottom: '1rem' }}>
              <h2 id="study-plan-title" className={styles.sectionTitle}>
                Weekly Goal &amp; Adaptive Study Plan
              </h2>
              <p className="muted small" style={{ margin: 0 }}>
                Top recommended next labs targeting your weakest security domains and active paths.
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
                    stroke="var(--line)"
                    strokeWidth="10"
                  />
                  <circle
                    cx="58"
                    cy="58"
                    r={goalRadius}
                    fill="none"
                    stroke={data.studyPlan.goalMet ? 'var(--success)' : 'var(--accent)'}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={goalCirc}
                    strokeDashoffset={goalDashOffset}
                    transform="rotate(-90 58 58)"
                  />
                  <text
                    x="58"
                    y="55"
                    textAnchor="middle"
                    fill="var(--fg)"
                    fontSize="22"
                    fontWeight="700"
                  >
                    {data.studyPlan.solvesThisWeek}/{data.studyPlan.weeklyGoalLabs}
                  </text>
                  <text x="58" y="72" textAnchor="middle" fill="var(--muted)" fontSize="10">
                    {data.studyPlan.goalMet ? 'GOAL MET' : 'LABS / WK'}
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
                  <button type="submit" className="btn btn-ghost btn-sm" disabled={savingGoal}>
                    {savingGoal ? '…' : 'Save'}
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
                    <strong style={{ color: 'var(--fg)' }}>
                      {data.studyPlan.weakestDomain.label}
                    </strong>{' '}
                    ({data.studyPlan.weakestDomain.score}%)
                  </div>
                )}
              </div>

              <div className={styles.recList}>
                {topRecommendations.length === 0 ? (
                  (data.studyPlan.proLockedRemaining ?? 0) > 0 &&
                  data.solvedCount < data.totalLiveLabs ? (
                    <div className={styles.recCard}>
                      <div style={{ minWidth: 0, flex: '1 1 240px' }}>
                        <span className="pill-pro" style={{ marginBottom: 6 }}>
                          PRO
                        </span>
                        <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>
                          All accessible Free labs completed
                        </div>
                        <div className="muted small" style={{ marginTop: '0.2rem' }}>
                          Upgrade to Try2AT Pro to unlock Practitioner &amp; Expert interactive
                          labs, Intruder-Lite Range Runner, and verifiable Learning Path
                          certificates.
                        </div>
                      </div>
                      <Link href="/billing" className="btn btn-primary btn-sm">
                        Upgrade to Pro →
                      </Link>
                    </div>
                  ) : (
                    <div className={styles.recCard}>
                      <div>
                        <strong>All live catalog labs completed</strong>
                        <div className="muted small">
                          Review your earned certificates or switch to Skills &amp; Paths to explore
                          domain breakdowns.
                        </div>
                      </div>
                    </div>
                  )
                ) : (
                  topRecommendations.map((rec) => (
                    <article key={rec.labId} className={styles.recCard}>
                      <div style={{ minWidth: 0, flex: '1 1 240px' }}>
                        <span
                          className={`${styles.reasonTag} ${rec.inProgress ? styles.reasonWarn : ''}`}
                        >
                          {rec.reasonTag}
                        </span>
                        <div style={{ fontWeight: 600, fontSize: '0.96rem' }}>{rec.title}</div>
                        <div className="muted small" style={{ marginTop: '0.2rem' }}>
                          {rec.topic} · {rec.difficulty.toUpperCase()} · ~{rec.estimatedMinutes}m ·
                          +{rec.xpValue} XP
                        </div>
                      </div>
                      <Link href={`/labs/${rec.labId}`} className="btn btn-primary btn-sm">
                        {rec.inProgress ? 'Resume →' : 'Open Lab →'}
                      </Link>
                    </article>
                  ))
                )}
              </div>
            </div>
          </section>

          <section className={styles.section} aria-labelledby="heatmap-title">
            <h2 id="heatmap-title" className={styles.sectionTitle}>
              84-Day Activity Heatmap
            </h2>
            <p className="muted small" style={{ margin: '0 0 0.5rem' }}>
              Every lab launch, flag submission, and solve contributes to your daily research
              streak.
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
              <span className={`${styles.legendBox} ${styles.heatEmpty}`} />
              <span className={`${styles.legendBox} ${styles.heatL1}`} />
              <span className={`${styles.legendBox} ${styles.heatL2}`} />
              <span className={`${styles.legendBox} ${styles.heatL3}`} />
              <span className={`${styles.legendBox} ${styles.heatL4}`} />
              <span>More</span>
            </div>
          </section>
        </div>
      )}

      {/* ===== TAB 2: SKILLS & PATHS ===== */}
      {activeTab === 'skills' && (
        <div role="tabpanel" aria-label="Skills and Learning Paths">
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
                Normalized mastery across web, API, and AI security domains. Click or hover any
                vertex to inspect.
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

          <section className={styles.section} aria-labelledby="paths-title">
            <h2 id="paths-title" className={styles.sectionTitle}>
              Structured Learning Paths
            </h2>
            <p className="muted small">
              Complete 100% of live labs in a path to unlock a verifiable PDF certificate.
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
                    <span className="muted small mono">{p.percent}%</span>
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
                      {p.certificateId && (
                        <strong style={{ color: 'var(--accent)' }}>Certified</strong>
                      )}
                      <Link href={`/paths/${p.id}`} className="link-arrow">
                        View Roadmap →
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className={styles.section} aria-labelledby="topics-title">
            <h2 id="topics-title" className={styles.sectionTitle}>
              Topic Mastery &amp; Difficulty Breakdown
            </h2>
            <div className={styles.tierGrid}>
              <div className={styles.tierRow}>
                <div className={styles.tierHead}>
                  <strong>Apprentice</strong>
                  <span className="muted mono">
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
                  <strong>Practitioner</strong>
                  <span className="muted mono">
                    {data.tierBreakdown.practitioner.solved} /{' '}
                    {data.tierBreakdown.practitioner.total}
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
                  <strong>Expert</strong>
                  <span className="muted mono">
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
            </div>

            {data.topicProgress.length > 0 && (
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
                      <strong style={{ fontSize: '0.9rem' }}>{t.title}</strong>
                      <span className="small muted mono">
                        {t.solved}/{t.total}
                      </span>
                    </div>
                    <div className={styles.barTrack}>
                      <div
                        className={styles.barFill}
                        style={{ width: `${pct(t.solved, t.total)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===== TAB 3: CREDENTIALS & LOG ===== */}
      {activeTab === 'credentials' && (
        <div role="tabpanel" aria-label="Credentials and Activity Log">
          <section className={styles.section} aria-labelledby="certs-title">
            <h2 id="certs-title" className={styles.sectionTitle}>
              Earned Certificates &amp; Public Verification
            </h2>
            {data.certificates.length === 0 ? (
              <p className="muted small" style={{ margin: '0.5rem 0 0' }}>
                No certificates earned yet. Complete all live labs in a Learning Path or pass a
                Practical Certification Exam in{' '}
                <Link href="/exam" className="link">
                  Exams
                </Link>{' '}
                to unlock verifiable PDF credentials.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: '0.9rem', marginTop: '0.9rem' }}>
                {data.certificates.map((c) => (
                  <div key={c.id} className={styles.certCard}>
                    <div>
                      <div className={styles.kpiLabel} style={{ color: 'var(--warn)' }}>
                        Try2AT Verified Credential
                      </div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: '0.2rem' }}>
                        {c.pathTitle}
                      </div>
                      <div className="muted small">
                        Credential ID: <code className="mono">{c.id}</code> · Issued{' '}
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
                        className="btn btn-primary btn-sm"
                        download
                      >
                        Download PDF
                      </a>
                      <Link
                        href={`/verify/${encodeURIComponent(c.id)}`}
                        className="btn btn-ghost btn-sm"
                      >
                        Verify Link
                      </Link>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleCopyVerifyLink(c.id)}
                      >
                        {copiedCertId === c.id ? 'Copied ✓' : 'Copy URL'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className={styles.section} aria-labelledby="badges-title">
            <h2 id="badges-title" className={styles.sectionTitle}>
              Achievement Badges ({unlockedBadgesCount}/{data.badges.length})
            </h2>
            <div className={styles.badgeGrid}>
              {data.badges.map((b) => (
                <article
                  key={b.id}
                  className={`${styles.badgeCard} ${b.unlocked ? styles.badgeUnlocked : ''}`}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      marginBottom: '0.3rem',
                      gap: '0.5rem',
                    }}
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
                  Chronological log of your lab solves, launches, and sessions.
                </p>
              </div>
              <div
                className={styles.filterTabs}
                role="tablist"
                aria-label="Filter activity by type"
              >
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
                No {activityFilter === 'all' ? '' : `${activityFilter} `}events recorded yet. Launch
                a lab to start building your timeline.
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
        </div>
      )}
    </section>
  );
}
