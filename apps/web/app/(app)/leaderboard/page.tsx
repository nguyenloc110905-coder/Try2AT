'use client';
import Link from 'next/link';
import { useState } from 'react';
import InlineError from '../../../components/InlineError';
import Skeleton from '../../../components/Skeleton';
import type { LeaderboardResponse } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';
import styles from './leaderboard.module.css';

export default function LeaderboardPage() {
  const [windowMode, setWindowMode] = useState<'all' | '7d'>('all');
  const { data, loading, error } = useApi<LeaderboardResponse>(`/leaderboard?window=${windowMode}`);

  if (loading && !data) return <Skeleton lines={7} />;
  if (error) return <InlineError message={error.message} />;

  const entries = data?.entries ?? [];
  const top3 = entries.slice(0, 3);
  const me = data?.me ?? null;

  return (
    <section aria-labelledby="lb-title">
      <div className={styles.header}>
        <div>
          <h1 id="lb-title" className="h-page">
            Hall of Fame
          </h1>
          <p className="muted" style={{ margin: '0.4rem 0 0' }}>
            Earn 100 pts per Apprentice lab, 250 pts per Practitioner lab, and 500 pts per Expert
            lab.
          </p>
        </div>
        <div className={styles.controls}>
          <div className={styles.tabs} role="tablist" aria-label="Time window">
            <button
              type="button"
              role="tab"
              aria-selected={windowMode === 'all'}
              className={`${styles.tab} ${windowMode === 'all' ? styles.tabActive : ''}`}
              onClick={() => setWindowMode('all')}
            >
              All-time
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={windowMode === '7d'}
              className={`${styles.tab} ${windowMode === '7d' ? styles.tabActive : ''}`}
              onClick={() => setWindowMode('7d')}
            >
              Last 7 days
            </button>
          </div>
          <Link href="/profile" className="btn btn-ghost">
            Privacy &amp; Handle
          </Link>
        </div>
      </div>

      <div className={styles.standing}>
        <div>
          <div className={styles.metricLabel}>Your standing</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: '0.2rem' }}>
            {me ? (
              <>
                {me.name} {me.handle ? <span className="muted">@{me.handle}</span> : null} ·{' '}
                <span className={styles.tierPill}>{me.rankTier}</span>
              </>
            ) : (
              'Hidden from public ranking'
            )}
          </div>
        </div>
        <div className={styles.standingMetrics}>
          <div>
            <div className={styles.metricValue}>{me ? `#${me.rank}` : '—'}</div>
            <div className={styles.metricLabel}>Rank / {data?.totalRanked ?? 0}</div>
          </div>
          <div>
            <div className={styles.metricValue}>{me?.points ?? 0}</div>
            <div className={styles.metricLabel}>Points</div>
          </div>
          <div>
            <div className={styles.metricValue}>{me?.solvedCount ?? 0}</div>
            <div className={styles.metricLabel}>Labs solved</div>
          </div>
          <div>
            <div className={styles.metricValue}>{me?.streak ?? 0}d</div>
            <div className={styles.metricLabel}>Active streak</div>
          </div>
        </div>
      </div>

      {top3.length > 0 && (
        <div className={styles.podium}>
          {top3.map((e) => (
            <article
              key={e.uid}
              className={`${styles.podiumCard} ${e.rank === 1 ? styles.podiumFirst : ''}`}
            >
              <div className={styles.podiumRank}>
                {e.rank === 1 ? '1st Place' : e.rank === 2 ? '2nd Place' : '3rd Place'} ·{' '}
                {e.tierBadge}
              </div>
              <div className={styles.podiumName}>
                {e.name}{' '}
                {e.isMe && (
                  <span className={styles.tierPill} style={{ marginLeft: '0.35rem' }}>
                    You
                  </span>
                )}
              </div>
              {e.handle && <div className="muted small">@{e.handle}</div>}
              <div className={styles.podiumPoints}>{e.points.toLocaleString()} pts</div>
              <div className="muted small">
                {e.solvedCount} labs solved · {e.streak}d streak
              </div>
            </article>
          ))}
        </div>
      )}

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Researcher</th>
              <th>Tier</th>
              <th>Points</th>
              <th>Solved</th>
              <th>Breakdown (A / P / E)</th>
              <th>Streak</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted" style={{ textAlign: 'center', padding: '2rem' }}>
                  No ranked learners yet for this window. Solve a live lab to claim #1.
                </td>
              </tr>
            ) : (
              entries.map((e) => (
                <tr key={e.uid} className={e.isMe ? styles.rowMe : undefined}>
                  <td>
                    <strong>#{e.rank}</strong>
                  </td>
                  <td>
                    <strong>{e.name}</strong>{' '}
                    {e.handle && <span className="muted small">@{e.handle}</span>}{' '}
                    {e.isMe && <span className={styles.tierPill}>You</span>}
                  </td>
                  <td>
                    <span className={styles.tierPill}>{e.rankTier}</span>
                  </td>
                  <td>
                    <strong>{e.points.toLocaleString()}</strong>
                  </td>
                  <td>{e.solvedCount}</td>
                  <td>
                    <span className={styles.diffPills}>
                      <span className={styles.diffA}>{e.apprenticeSolved}A</span>
                      <span className="muted">/</span>
                      <span className={styles.diffP}>{e.practitionerSolved}P</span>
                      <span className="muted">/</span>
                      <span className={styles.diffE}>{e.expertSolved}E</span>
                    </span>
                  </td>
                  <td>{e.streak} days</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
