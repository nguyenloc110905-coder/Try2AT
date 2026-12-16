'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getTopicForLab } from '@/lib/topics';
import type { Home } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { isWelcomeBannerVisible, markWelcomeDismissed } from '@/lib/welcome';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}
const fmtMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);

export default function HomePage() {
  const { data, error, loading, reload } = useApi<Home>('/home');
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

  return (
    <>
      <header className="home-head">
        <p className="eyebrow">{greeting()}</p>
        <h1 className="h-page">{user.name}</h1>
        <p className="muted">
          {stats.solved === 0
            ? 'No labs solved yet. Pick a topic or jump straight into your first lab.'
            : `Solved ${stats.solved}/${stats.total} live labs.`}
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
          <dt>Active time</dt>
          <dd>{fmtMinutes(stats.activeMinutes)}</dd>
        </div>
        <div>
          <dt>Wrong submissions</dt>
          <dd>{stats.wrongSubmits}</dd>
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
                  Revisit any solution writeup or try Mystery Lab mode for unguided recon practice.
                </p>
                <Link href="/labs" className="btn btn-ghost">
                  Browse all 31 topics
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

          <section className="panel" aria-labelledby="topics-panel">
            <h2 id="topics-panel" className="h-panel">
              Practice by security topic
            </h2>
            <p className="muted small">
              Explore 31 vulnerability classes across OWASP Top 10, WSTG, API Security, and AI/LLM
              &amp; MCP security — plus Mystery Lab challenges.
            </p>
            <Link href="/labs" className="link-arrow">
              Open all 31 security topics →
            </Link>
          </section>
        </div>

        <aside className="stack" aria-label="Quick reference">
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
