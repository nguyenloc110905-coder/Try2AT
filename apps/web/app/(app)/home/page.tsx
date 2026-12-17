'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import MissionsCard from '@/components/MissionsCard';
import { getTopicForLab } from '@/lib/topics';
import type { AnalyticsResponse, Home } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { isWelcomeBannerVisible, markWelcomeDismissed } from '@/lib/welcome';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}
const fmtMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);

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
      <p className="muted" role="status">
        Loading dashboard…
      </p>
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

  return (
    <>
      <header className="home-head">
        <p className="eyebrow">
          {greeting()} · {a?.rankTier ?? 'Apprentice'}
        </p>
        <h1 className="h-page">{user.name}</h1>
        <p className="muted">
          {stats.solved === 0
            ? 'No labs solved yet. Pick a topic or jump straight into your first live lab.'
            : `Solved ${stats.solved}/${stats.total} live labs · ${a?.totalPoints ?? 0} points earned.`}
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
              Quick overview of isolated lab targets, per-user flags, progressive hints, and testing
              scope.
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

      <dl className="stats home-stats">
        <div>
          <dt>Solved</dt>
          <dd>
            {stats.solved}
            <span className="of">/{stats.total}</span>
          </dd>
        </div>
        <div>
          <dt>Points</dt>
          <dd>{(a?.totalPoints ?? 0).toLocaleString()}</dd>
        </div>
        <div>
          <dt>Global Rank</dt>
          <dd>{a?.rankPosition ? `#${a.rankPosition}` : '—'}</dd>
        </div>
        <div>
          <dt>Active Streak</dt>
          <dd>{a?.currentStreak ?? 0}d</dd>
        </div>
        <div>
          <dt>Active Time</dt>
          <dd>{fmtMinutes(stats.activeMinutes)}</dd>
        </div>
      </dl>

      <div className="home-grid">
        <div className="stack">
          <section className="panel next" aria-labelledby="next-lab">
            {next && nextMeta ? (
              <>
                <p className="eyebrow">
                  {next.inProgress ? 'Continue' : 'Recommended next'} · {nextMeta.topic.title}
                </p>
                <h2 id="next-lab" className="next-title">
                  Lab: {nextMeta.titleEn ?? next.title}
                </h2>
                <p className="muted next-d">
                  {nextMeta.summary ??
                    'A live target with a deliberate security flaw. Identify the issue, exploit it, and submit your flag.'}
                </p>
                <Link href={`/labs/${next.id}`} className="btn btn-primary">
                  {next.inProgress ? 'Continue lab' : 'Open lab'}
                </Link>
              </>
            ) : allSolved ? (
              <>
                <p className="eyebrow">All live labs solved</p>
                <h2 id="next-lab" className="next-title">
                  You have solved every live lab
                </h2>
                <p className="muted next-d">
                  Revisit any solution writeup, inspect your earned certificates, or try Mystery Lab
                  mode for unguided recon practice.
                </p>
                <Link href="/progress" className="btn btn-primary">
                  View certificates &amp; badges
                </Link>
              </>
            ) : (
              <>
                <h2 id="next-lab" className="next-title">
                  No labs available right now
                </h2>
                <p className="muted">Check back soon.</p>
              </>
            )}
          </section>

          {a?.dailyFeaturedLab && (
            <section className="panel" aria-labelledby="daily-lab">
              <p className="eyebrow">Daily Featured Lab · {a.dailyFeaturedLab.difficulty}</p>
              <h2 id="daily-lab" className="h-panel">
                {a.dailyFeaturedLab.title}
              </h2>
              <p className="muted small">
                Topic: {a.dailyFeaturedLab.topic}. Rotates every 24 hours across all live runnable
                labs.
              </p>
              <Link href={`/labs/${a.dailyFeaturedLab.id}`} className="link-arrow">
                Launch today&apos;s featured lab →
              </Link>
            </section>
          )}

          <MissionsCard onClaimed={() => void analytics.reload()} />

          <section className="panel" aria-labelledby="topics-panel">
            <h2 id="topics-panel" className="h-panel">
              Practice by security topic
            </h2>
            <p className="muted small">
              Explore 31 vulnerability classes across OWASP Top 10, WSTG, API Security, and AI/LLM
              &amp; MCP security — plus structured Learning Paths and Mystery Lab challenges.
            </p>
            <div className="row" style={{ gap: '1.25rem' }}>
              <Link href="/labs" className="link-arrow">
                Open all 31 security topics →
              </Link>
              <Link href="/progress" className="link-arrow">
                Skill Matrix &amp; Paths →
              </Link>
            </div>
          </section>
        </div>

        <aside className="stack" aria-label="Quick reference">
          <section className="panel" aria-labelledby="rank-quick">
            <h2 id="rank-quick" className="h-panel">
              Hall of Fame &amp; Badges
            </h2>
            <p className="muted small">
              Current tier: <strong>{a?.rankTier ?? 'Apprentice'}</strong>
              {a?.nextTier ? ` · ${a.pointsToNext} pts to ${a.nextTier}` : ''}
            </p>
            <p className="muted small">
              Unlocked{' '}
              <strong>
                {a ? a.badges.filter((b) => b.unlocked).length : 0}/{a?.badges.length ?? 8}
              </strong>{' '}
              badges · <strong>{a?.certificates.length ?? 0}</strong> certificates.
            </p>
            <Link href="/leaderboard" className="link-arrow">
              View Hall of Fame →
            </Link>
          </section>

          <section className="panel" aria-labelledby="rules-quick">
            <h2 id="rules-quick" className="h-panel">
              Quick rules
            </h2>
            <ul className="checks">
              <li>Only attack the isolated lab tab, never the portal.</li>
              <li>Flags are unique per account and derived dynamically.</li>
              <li>Use the progressive hint ladder (L0–L3) whenever you get stuck.</li>
              <li>Full solution writeups (L4) unlock automatically after you solve the lab.</li>
            </ul>
            <p className="welcome-note">
              <Link href="/welcome" className="link-arrow">
                Read the 1-minute guide →
              </Link>
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
