'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import MissionsCard from '@/components/MissionsCard';
import Skeleton from '@/components/Skeleton';
import { formatDays, formatDifficulty } from '@/lib/format';
import { getTopicForLab } from '@/lib/topics';
import type { AnalyticsResponse, Home } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { isWelcomeBannerVisible, markWelcomeDismissed } from '@/lib/welcome';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function HomePage() {
  const { data, error, loading, reload } = useApi<Home>('/home');
  const analytics = useApi<AnalyticsResponse>('/me/analytics');
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);

  useEffect(() => {
    setShowWelcomeBanner(isWelcomeBannerVisible());
  }, []);

  function dismissWelcomeBanner() {
    markWelcomeDismissed();
    setShowWelcomeBanner(false);
  }

  if (loading)
    return (
      <div role="status" aria-label="Loading dashboard">
        <Skeleton lines={9} />
      </div>
    );
  if (error || !data)
    return (
      <div className="notice err" role="alert">
        {error?.message}{' '}
        <button className="link" onClick={reload}>
          Retry
        </button>
      </div>
    );

  const { user, stats, next, allSolved } = data;
  const nextMeta = next ? getTopicForLab(next) : null;
  const a = analytics.data;

  // Pick the most relevant active learning path: first started & incomplete, or first incomplete, or first path
  const paths = a?.learningPaths ?? [];
  const activePath =
    paths.find((p) => !p.completed && p.solvedCount > 0) ??
    paths.find((p) => !p.completed) ??
    paths[0] ??
    null;

  return (
    <>
      <header className="home-head">
        <p className="eyebrow">
          {greeting()} · {a?.rankTier ?? 'Apprentice'}
        </p>
        <PageTitle className="h-page" text={user.name} />
        <p className="muted">
          {stats.solved === 0
            ? 'Ready to begin — launch your first isolated lab workspace below.'
            : `${stats.solved} of ${stats.total} live labs solved · ${a?.league ?? 'Bronze'} League.`}
        </p>
      </header>

      {showWelcomeBanner && (
        <section className="panel welcome-banner" aria-labelledby="welcome-banner-title">
          <div>
            <p className="eyebrow">Getting started</p>
            <h2 id="welcome-banner-title" className="h-panel">
              How Try2AT works in one minute
            </h2>
            <p className="muted small">
              Isolated lab targets, per-user dynamic flags, progressive hints, and authorized
              testing scope.
            </p>
          </div>
          <div className="row">
            <Link href="/welcome" className="btn btn-primary btn-sm">
              Open quick guide
            </Link>
            <button type="button" className="btn btn-ghost btn-sm" onClick={dismissWelcomeBanner}>
              Dismiss
            </button>
          </div>
        </section>
      )}

      {/* Slim inline 4-stat bar */}
      <dl className="home-stat-bar" aria-label="Account summary">
        <div className="home-stat-cell">
          <dt>Solved</dt>
          <dd>
            <span>
              {stats.solved}
              <span className="of">/{stats.total}</span>
            </span>
          </dd>
        </div>
        <div className="home-stat-cell">
          <dt>XP &amp; League</dt>
          <dd>
            <span>{(a?.totalPoints ?? 0).toLocaleString()} XP</span>
            <span className="pill">{a?.league ?? 'Bronze'}</span>
          </dd>
        </div>
        <div className="home-stat-cell">
          <dt>Streak</dt>
          <dd>{formatDays(a?.currentStreak ?? 0)}</dd>
        </div>
        <div className="home-stat-cell">
          <dt>Global Rank</dt>
          <dd>{a?.rankPosition ? `#${a.rankPosition}` : '—'}</dd>
        </div>
      </dl>

      <div className="home-grid">
        <div className="stack">
          <section className="panel next" aria-labelledby="next-lab">
            {next && nextMeta ? (
              <>
                <p className="eyebrow">
                  {next.inProgress ? 'Continue' : 'Recommended Next Lab'} · {nextMeta.topic.title}
                </p>
                <h2 id="next-lab" className="next-title">
                  {nextMeta.titleEn ?? next.title}
                </h2>
                <p className="muted next-d">
                  {nextMeta.summary ??
                    'A live target with an intentional security flaw. Inspect traffic, exploit the issue, and capture your personal flag.'}
                </p>
                <div className="row" style={{ alignItems: 'center', gap: 14 }}>
                  <Link href={`/labs/${next.id}/workspace`} className="btn btn-primary">
                    Launch Workspace
                  </Link>
                  <Link href={`/labs/${next.id}`} className="link-arrow">
                    Read lab brief →
                  </Link>
                </div>
              </>
            ) : allSolved ? (
              <>
                <p className="eyebrow">All live labs solved</p>
                <h2 id="next-lab" className="next-title">
                  Every live lab completed
                </h2>
                <p className="muted next-d">
                  Review official writeups, download earned certificates, or test your skills under
                  timed exam conditions.
                </p>
                <div className="row" style={{ alignItems: 'center', gap: 14 }}>
                  <Link href="/exam" className="btn btn-primary">
                    Open Certification Exams
                  </Link>
                  <Link href="/progress" className="link-arrow">
                    View credentials →
                  </Link>
                </div>
              </>
            ) : (data.proLockedRemaining ?? 0) > 0 ? (
              <>
                <p className="eyebrow">All accessible Free labs completed</p>
                <h2 id="next-lab" className="next-title">
                  Ready for Practitioner &amp; Expert labs?
                </h2>
                <p className="muted next-d">
                  You have solved all accessible Free Apprentice labs. Upgrade to Try2AT Pro to
                  unlock Practitioner &amp; Expert interactive labs, Intruder-Lite Range Runner, and
                  verifiable Learning Path certificates.
                </p>
                <div className="row" style={{ alignItems: 'center', gap: 14 }}>
                  <Link href="/billing" className="btn btn-primary">
                    Upgrade to Pro →
                  </Link>
                  <Link href="/labs" className="link-arrow">
                    Browse all labs →
                  </Link>
                </div>
              </>
            ) : (
              <>
                <h2 id="next-lab" className="next-title">
                  No labs available right now
                </h2>
                <p className="muted">Check back soon or explore learning topics.</p>
              </>
            )}
          </section>

          <MissionsCard compact onClaimed={() => void analytics.reload()} />
        </div>

        <aside className="stack" aria-label="Daily focus and active path">
          {a?.dailyFeaturedLab && (
            <section className="panel" aria-labelledby="daily-lab">
              <p className="eyebrow" style={{ marginBottom: '0.45rem' }}>
                Daily Featured · {formatDifficulty(a.dailyFeaturedLab.difficulty)}
              </p>
              <h2 id="daily-lab" className="h-panel">
                {a.dailyFeaturedLab.title}
              </h2>
              <p className="muted small">
                {a.dailyFeaturedLab.topic}. Rotates every 24 hours across live playable labs.
              </p>
              <Link href={`/labs/${a.dailyFeaturedLab.id}`} className="link-arrow">
                Open featured lab →
              </Link>
            </section>
          )}

          <section className="panel" aria-labelledby="active-path">
            <p className="eyebrow" style={{ marginBottom: '0.45rem' }}>
              Active Learning Path
            </p>
            {activePath ? (
              <>
                <h2 id="active-path" className="h-panel">
                  {activePath.title}
                </h2>
                <p className="muted small">{activePath.subtitle}</p>
                <div className="chap-row" style={{ marginTop: 12 }}>
                  <span className="muted small">
                    {activePath.solvedCount}/{activePath.totalCount} live labs solved
                  </span>
                  <strong className="small mono">{activePath.percent}%</strong>
                </div>
                <div className="bar" style={{ marginBottom: 14 }}>
                  <span style={{ width: `${activePath.percent}%` }} />
                </div>
                <div className="row between" style={{ marginTop: 0 }}>
                  <Link href={`/paths/${activePath.id}`} className="link-arrow">
                    Continue path →
                  </Link>
                  <Link href="/progress" className="muted small">
                    All paths &amp; skills
                  </Link>
                </div>
              </>
            ) : (
              <>
                <h2 id="active-path" className="h-panel">
                  Structured Curriculum
                </h2>
                <p className="muted small">
                  Follow curated vulnerability tracks across OWASP Top 10, API Security, and AI/LLM
                  defenses.
                </p>
                <div className="row" style={{ gap: 16 }}>
                  <Link href="/topics" className="link-arrow">
                    Browse topics →
                  </Link>
                  <Link href="/labs" className="link-arrow">
                    Playable labs →
                  </Link>
                </div>
              </>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
