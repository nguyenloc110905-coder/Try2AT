'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import InlineError from '../../../components/InlineError';
import Modal from '../../../components/Modal';
import Skeleton from '../../../components/Skeleton';
import { buildFirstBloodsPath, buildLeaderboardPath } from '../../../lib/api';
import { formatDays, formatDifficulty } from '../../../lib/format';
import type {
  FirstBloodsResponse,
  LeaderboardEntry,
  LeaderboardResponse,
  LeaderboardWindow,
  LeagueName,
  SeasonsResponse,
} from '../../../lib/types';
import { useApi } from '../../../lib/use-api';
import styles from './leaderboard.module.css';

const WINDOW_TABS: { id: LeaderboardWindow; label: string }[] = [
  { id: 'all', label: 'All-Time' },
  { id: 'season', label: 'Season 1' },
  { id: '30d', label: '30 Days' },
  { id: '7d', label: '7 Days' },
];

const LEAGUE_STYLE: Record<LeagueName, { color: string; bg: string; border: string }> = {
  Bronze: { color: '#b45309', bg: 'rgba(180, 83, 9, 0.12)', border: 'rgba(180, 83, 9, 0.35)' },
  Silver: {
    color: '#64748b',
    bg: 'rgba(100, 116, 139, 0.12)',
    border: 'rgba(100, 116, 139, 0.35)',
  },
  Gold: { color: '#d97706', bg: 'rgba(217, 119, 6, 0.14)', border: 'rgba(217, 119, 6, 0.4)' },
  Platinum: {
    color: '#0284c7',
    bg: 'rgba(2, 132, 199, 0.12)',
    border: 'rgba(2, 132, 199, 0.38)',
  },
  Diamond: {
    color: '#7c3aed',
    bg: 'rgba(124, 58, 237, 0.12)',
    border: 'rgba(124, 58, 237, 0.38)',
  },
  Master: {
    color: 'var(--accent)',
    bg: 'var(--bg2)',
    border: 'var(--accent)',
  },
};

function LeagueShield({ league, color }: { league: LeagueName; color: string }) {
  return (
    <svg
      className={styles.shieldSvg}
      viewBox="0 0 48 48"
      fill="none"
      role="img"
      aria-label={`${league} League shield`}
    >
      <path
        d="M24 4L41 11V24.5C41 34.4 33.7 41.9 24 45C14.3 41.9 7 34.4 7 24.5V11L24 4Z"
        fill={color}
        fillOpacity="0.14"
        stroke={color}
        strokeWidth="2.4"
      />
      <path
        d="M24 13L27.2 19.6L34.5 20.6L29.2 25.7L30.5 33L24 29.5L17.5 33L18.8 25.7L13.5 20.6L20.8 19.6L24 13Z"
        fill={color}
      />
    </svg>
  );
}

function LeagueBadge({ league }: { league: LeagueName }) {
  const st = LEAGUE_STYLE[league] ?? LEAGUE_STYLE.Bronze;
  return (
    <span
      className={styles.leaguePill}
      style={{
        // League colours are mid tones: pull the text towards the page text so it reads on both themes.
        color: `color-mix(in srgb, ${st.color} 55%, var(--fg))`,
        background: st.bg,
        borderColor: st.border,
      }}
    >
      <span className={styles.leagueDot} style={{ background: st.color }} />
      {league}
    </span>
  );
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span className={`${styles.rankBadge} ${styles.rankGold}`} aria-label="Rank 1">
        #1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className={`${styles.rankBadge} ${styles.rankSilver}`} aria-label="Rank 2">
        #2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className={`${styles.rankBadge} ${styles.rankBronze}`} aria-label="Rank 3">
        #3
      </span>
    );
  }
  return <span className={styles.rankPlain}>#{rank}</span>;
}

function PlayerIdentity({ entry }: { entry: LeaderboardEntry }) {
  const profileHref = entry.handle ? `/u/${encodeURIComponent(entry.handle)}` : null;
  return (
    <div className={styles.playerCell}>
      {profileHref ? (
        <Link href={profileHref} className={styles.playerLink}>
          {entry.name}
        </Link>
      ) : (
        <strong>{entry.name}</strong>
      )}
      {entry.handle &&
        (profileHref ? (
          <Link href={profileHref} className={styles.handleLink}>
            @{entry.handle}
          </Link>
        ) : (
          <span className={styles.handleLink}>@{entry.handle}</span>
        ))}
      {entry.country && <span className={styles.countryTag}>{entry.country}</span>}
      {entry.isMe && <span className={styles.tierPill}>You</span>}
    </div>
  );
}

function formatShortDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export default function LeaderboardPage() {
  const [windowMode, setWindowMode] = useState<LeaderboardWindow>('all');
  const [topic, setTopic] = useState<string>('');
  const [league, setLeague] = useState<LeagueName | ''>('');
  const [search, setSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [showAroundMe, setShowAroundMe] = useState<boolean>(false);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const aroundMeRef = useRef<HTMLDivElement | null>(null);

  const limit = 25;
  const lbPath = useMemo(
    () =>
      buildLeaderboardPath({
        window: windowMode,
        topic: topic || undefined,
        league: league || undefined,
        q: search.trim() || undefined,
        page,
        limit,
      }),
    [windowMode, topic, league, search, page],
  );

  const fbPath = useMemo(
    () => buildFirstBloodsPath({ limit: 8, topic: topic || undefined }),
    [topic],
  );

  const { data, loading, error } = useApi<LeaderboardResponse>(lbPath);
  const { data: firstBloods } = useApi<FirstBloodsResponse>(fbPath);
  const { data: seasonsData } = useApi<SeasonsResponse>('/leaderboard/seasons');

  if (loading && !data) return <Skeleton lines={9} />;
  if (error) return <InlineError message={error.message} />;

  const items = data?.items ?? data?.entries ?? [];
  const me = data?.myEntry ?? data?.me ?? null;
  const aroundMe = data?.aroundMe ?? [];
  const season = data?.season ?? seasonsData?.active ?? null;
  const leagueSummary = data?.leagueSummary ?? [];
  const availableTopics = data?.availableTopics ?? [];
  const total = data?.total ?? items.length;
  const currentPage = data?.page ?? 1;
  const totalPages = data?.totalPages ?? 1;

  const startIdx = total === 0 ? 0 : (currentPage - 1) * limit + 1;
  const endIdx = Math.min(total, currentPage * limit);

  function handleWindowChange(next: LeaderboardWindow) {
    setWindowMode(next);
    setPage(1);
  }

  function handleTopicChange(next: string) {
    setTopic(next);
    setPage(1);
  }

  function handleLeagueChange(next: LeagueName | '') {
    setLeague(next);
    setPage(1);
  }

  function handleSearchChange(next: string) {
    setSearch(next);
    setPage(1);
  }

  function handleJumpToMyRank() {
    const nextOpen = !showAroundMe;
    setShowAroundMe(nextOpen);
    if (nextOpen) {
      setTimeout(() => {
        aroundMeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 40);
    }
  }

  return (
    <section className={styles.page} aria-labelledby="lb-title">
      {/* ===== Compact Season Header + User Standing ===== */}
      <div className={styles.seasonHero}>
        <div className={styles.seasonTop}>
          <div>
            <div className={styles.seasonEyebrow}>
              <span className={styles.liveDot} aria-hidden="true" />
              <span>Active Season · {season?.shortName ?? 'Season 1'}</span>
            </div>
            <PageTitle
              id="lb-title"
              className={styles.seasonTitle}
              text={season?.name ?? 'Leaderboard — Season 1'}
            />
            <p className={styles.seasonSub}>
              {season?.highlights ??
                'Rank across live OWASP labs by XP, ELO precision, and First Blood solves.'}
            </p>
          </div>

          <div className={styles.seasonMetaRight}>
            {season && (
              <div className={styles.seasonCountdownBox}>
                <div className={styles.countdownBadge}>
                  <span>
                    {season.remainingDays > 0
                      ? `${formatDays(season.remainingDays)} left`
                      : 'Season concluding'}
                  </span>
                  <span className="muted">· {season.progressPercent}%</span>
                </div>
                <div className={styles.progressTrack} aria-label="Season elapsed progress">
                  <div
                    className={styles.progressFill}
                    style={{ width: `${season.progressPercent}%` }}
                  />
                </div>
              </div>
            )}
            <div className={styles.heroActions}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setRulesOpen(true)}
              >
                Scoring rules
              </button>
              <Link href="/profile" className="btn btn-ghost btn-sm">
                Privacy &amp; Handle
              </Link>
            </div>
          </div>
        </div>

        <div className={styles.standingCard}>
          <div className={styles.leagueShieldWrap}>
            <LeagueShield
              league={me?.league ?? 'Bronze'}
              color={me?.leagueColor ?? LEAGUE_STYLE.Bronze.color}
            />
            <div className={styles.standingIdentity}>
              <div className={styles.metricLabel}>Your Standing</div>
              {me ? (
                <>
                  <div className={styles.standingNameRow}>
                    <span>{me.name}</span>
                    <LeagueBadge league={me.league} />
                    {me.zone === 'promotion' ? (
                      <span className={styles.zonePromo}>Promotion Zone</span>
                    ) : (
                      <span className={styles.zoneSafe}>Safe Zone</span>
                    )}
                  </div>
                  <div className="muted small">
                    League #{me.leagueRank} of {me.leagueSize} · {me.eloTier} Tier
                  </div>
                </>
              ) : (
                <div className="muted small">
                  Hidden from public rankings. Opt in from Account Settings.
                </div>
              )}
            </div>
          </div>

          <div className={styles.standingMetrics}>
            <div className={styles.metricItem}>
              <div className={styles.metricValue}>{me ? `#${me.rank}` : '—'}</div>
              <div className={styles.metricLabel}>Global / {data?.totalRanked ?? 0}</div>
            </div>
            <div className={styles.metricItem}>
              <div className={styles.metricValue}>
                {me ? me.eloRating.toLocaleString() : '1,000'}
              </div>
              <div className={styles.metricLabel}>ELO</div>
            </div>
            <div className={styles.metricItem}>
              <div className={styles.metricValue}>{me ? me.points.toLocaleString() : '0'}</div>
              <div className={styles.metricLabel}>Total XP</div>
            </div>
            <div className={styles.metricItem}>
              <div className={styles.metricValue}>{me?.solvedCount ?? 0}</div>
              <div className={styles.metricLabel}>Solved</div>
            </div>
          </div>

          {me && (
            <div className={styles.leagueProgressWrap}>
              <div className={styles.leagueProgressHead}>
                <span>
                  {me.nextLeague ? (
                    <>
                      <strong>{me.pointsToNextLeague.toLocaleString()} XP</strong> to{' '}
                      <strong>{me.nextLeague} League</strong>
                    </>
                  ) : (
                    <strong>Master League Achieved</strong>
                  )}
                </span>
                <span className="muted mono">
                  {me.nextLeaguePoints
                    ? `${me.points.toLocaleString()} / ${me.nextLeaguePoints.toLocaleString()} XP (${me.leagueProgressPercent}%)`
                    : `${me.points.toLocaleString()} XP · 100%`}
                </span>
              </div>
              <div
                className={styles.progressTrack}
                role="progressbar"
                aria-valuenow={me.leagueProgressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progress to next league"
              >
                <div
                  className={styles.progressFill}
                  style={{
                    width: `${me.leagueProgressPercent}%`,
                    background: me.leagueColor,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ===== Window Switcher & Filter Toolbar ===== */}
      <div className={styles.toolbarSection}>
        <div className={styles.toolbarTop}>
          <div className={styles.tabs} role="tablist" aria-label="Leaderboard time window">
            {WINDOW_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={windowMode === t.id}
                className={`${styles.tab} ${windowMode === t.id ? styles.tabActive : ''}`}
                onClick={() => handleWindowChange(t.id)}
              >
                {t.id === 'season' ? (season?.shortName ?? t.label) : t.label}
              </button>
            ))}
          </div>

          <div className={styles.filterRow}>
            <div className={styles.searchWrap}>
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Name or @handle"
                aria-label="Search researcher or handle"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className={styles.searchClear}
                  aria-label="Clear search"
                  onClick={() => handleSearchChange('')}
                >
                  ×
                </button>
              )}
            </div>

            <select
              className={styles.topicSelect}
              aria-label="Filter by OWASP topic"
              value={topic}
              onChange={(e) => handleTopicChange(e.target.value)}
            >
              <option value="">All Topics ({availableTopics.length})</option>
              {availableTopics.map((t) => (
                <option key={t.slug} value={t.slug}>
                  {t.title} ({t.labCount})
                </option>
              ))}
            </select>

            <button
              type="button"
              className={`${styles.jumpBtn} ${showAroundMe ? styles.jumpBtnActive : ''}`}
              onClick={handleJumpToMyRank}
            >
              {showAroundMe ? 'Hide My Rank' : 'My Rank'}
            </button>
          </div>
        </div>

        <div className={styles.leaguePills} role="group" aria-label="Filter by league">
          <button
            type="button"
            className={`${styles.leagueFilterBtn} ${league === '' ? styles.leagueFilterActive : ''}`}
            onClick={() => handleLeagueChange('')}
          >
            All Leagues
            <span className={styles.countChip}>{data?.totalRanked ?? 0}</span>
          </button>
          {[...leagueSummary].reverse().map((ls) => (
            <button
              key={ls.name}
              type="button"
              className={`${styles.leagueFilterBtn} ${
                league === ls.name ? styles.leagueFilterActive : ''
              }`}
              onClick={() => handleLeagueChange(league === ls.name ? '' : ls.name)}
            >
              <span className={styles.leagueDot} style={{ background: ls.color }} />
              <span>{ls.name}</span>
              <span className={styles.countChip}>{ls.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ===== Jump to My Rank Panel ===== */}
      {showAroundMe && (
        <div
          ref={aroundMeRef}
          className={styles.aroundMePanel}
          aria-label="Learners near your rank"
        >
          <div className={styles.aroundMeHead}>
            <div>
              <strong>Your Rank Neighborhood</strong>{' '}
              <span className="muted small">(researchers immediately above and below you)</span>
            </div>
            <button type="button" className={styles.pageBtn} onClick={() => setShowAroundMe(false)}>
              Close
            </button>
          </div>
          {aroundMe.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>
              You are currently opted out of the public leaderboard. Enable public ranking in{' '}
              <Link href="/profile" className="link">
                Account Settings
              </Link>{' '}
              to see your rank neighborhood.
            </p>
          ) : (
            <div className={styles.aroundMeList}>
              {aroundMe.map((row) => (
                <div
                  key={row.uid}
                  className={`${styles.aroundMeRow} ${row.isMe ? styles.aroundMeSelf : ''}`}
                >
                  <RankBadge rank={row.rank} />
                  <PlayerIdentity entry={row} />
                  <LeagueBadge league={row.league} />
                  <span className="mono small">{row.eloRating} ELO</span>
                  <strong className="mono">{row.points.toLocaleString()} XP</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===== Main Grid: Crisp 6-Column Rankings Table + First Blood Sidebar ===== */}
      <div className={styles.mainGrid}>
        <div className={styles.tableCard}>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Researcher</th>
                  <th>League</th>
                  <th>ELO</th>
                  <th>Solved</th>
                  <th>XP</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="muted"
                      style={{ textAlign: 'center', padding: '2.25rem' }}
                    >
                      No researchers matched these filters. Try clearing your search or switching
                      time windows.
                    </td>
                  </tr>
                ) : (
                  items.map((e) => (
                    <tr
                      key={e.uid}
                      className={`${e.isMe ? styles.rowMe : ''} ${
                        e.rank <= 3 ? styles.rowTopThree : ''
                      }`}
                    >
                      <td>
                        <div className={styles.rankCell}>
                          <RankBadge rank={e.rank} />
                          {e.zone === 'promotion' && (
                            <span
                              className={styles.zonePromoArrow}
                              title="Top 20% of League — Promotion Zone"
                            >
                              ↑
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <PlayerIdentity entry={e} />
                      </td>
                      <td>
                        <LeagueBadge league={e.league} />
                      </td>
                      <td>
                        <div className={styles.eloCell}>
                          <span className={styles.eloValue}>{e.eloRating}</span>
                          <span className={styles.eloTier}>{e.eloTier}</span>
                        </div>
                      </td>
                      <td>
                        <div className={styles.solvedCell}>
                          <strong className="mono">{e.solvedCount}</strong>{' '}
                          <div
                            className={styles.diffSummary}
                            title={`Apprentice: ${e.apprenticeSolved}, Practitioner: ${e.practitionerSolved}, Expert: ${e.expertSolved}`}
                          >
                            <span className={styles.diffChip}>{e.apprenticeSolved}A</span>
                            <span className={styles.diffChip}>{e.practitionerSolved}P</span>
                            <span className={styles.diffChip}>{e.expertSolved}E</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className={styles.xpCell}>
                          <strong className="mono">{e.points.toLocaleString()} XP</strong>{' '}
                          {e.firstBloods > 0 ? (
                            <span className={styles.fbTag}>
                              {e.firstBloods} FB
                              {e.bonusPoints > 0 ? ` · +${e.bonusPoints}` : ''}
                            </span>
                          ) : e.bonusPoints > 0 ? (
                            <span className={styles.xpBonus}>+{e.bonusPoints} bonus</span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className={styles.pagination}>
            <span className="muted">
              {total === 0
                ? 'Showing 0 researchers'
                : `Showing ${startIdx}–${endIdx} of ${total} researchers`}
            </span>
            <div className={styles.pageBtns}>
              <button
                type="button"
                className={styles.pageBtn}
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Prev
              </button>
              <span className="mono small">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                className={styles.pageBtn}
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next →
              </button>
            </div>
          </div>
        </div>

        {/* Clean Sidebar: First Bloods + Competitive Seasons */}
        <aside className={styles.sidebar} aria-label="First Blood Hall of Fame">
          <div className={styles.sideCard}>
            <div className={styles.sideHead}>
              <h2 className={styles.sideTitle}>First Bloods</h2>
              <span className={styles.fbBadge}>+75 XP</span>
            </div>
            {!firstBloods || firstBloods.items.length === 0 ? (
              <p className="muted small" style={{ margin: 0 }}>
                No First Bloods claimed yet{topic ? ' in this topic' : ''}. Be the first to solve a
                live lab.
              </p>
            ) : (
              <ul className={styles.fbList}>
                {firstBloods.items.map((fb) => (
                  <li key={fb.labId} className={styles.fbItem}>
                    <Link href={`/labs/${fb.labId}`} className={styles.fbLabLink}>
                      {fb.labTitle}
                    </Link>
                    <div className={styles.fbMetaRow}>
                      <span>
                        {fb.handle ? (
                          <Link
                            href={`/u/${encodeURIComponent(fb.handle)}`}
                            className={styles.handleLink}
                          >
                            @{fb.handle}
                          </Link>
                        ) : (
                          <strong>{fb.name}</strong>
                        )}
                      </span>
                      <span className="mono">
                        {formatDifficulty(fb.difficulty)} · {formatShortDate(fb.solvedAt)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {seasonsData && seasonsData.seasons.length > 0 && (
            <div className={styles.sideCard}>
              <div className={styles.sideHead}>
                <h2 className={styles.sideTitle}>Seasons</h2>
              </div>
              <div className={styles.seasonArchiveList}>
                {seasonsData.seasons.map((s) => (
                  <div key={s.id} className={styles.seasonArchiveRow}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        marginBottom: '0.2rem',
                      }}
                    >
                      <strong>{s.shortName}</strong>
                      <span className={styles.tierPill}>
                        {s.status === 'active' ? 'Live' : 'Archived'}
                      </span>
                    </div>
                    <div className="muted" style={{ fontSize: '0.76rem' }}>
                      {s.theme} · {s.totalSolves ?? 0} solves
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Scoring Rules Modal */}
      <Modal open={rulesOpen} title="XP & ELO Scoring Rules" onClose={() => setRulesOpen(false)}>
        <p className="muted small" style={{ margin: 0 }}>
          Points and ELO ratings reward clean, independent vulnerability exploitation across live
          labs.
        </p>
        <ul className={styles.rulesList}>
          <li>
            <span className="muted">Apprentice Lab</span>
            <strong className="mono">+100 XP</strong>
          </li>
          <li>
            <span className="muted">Practitioner Lab</span>
            <strong className="mono">+250 XP</strong>
          </li>
          <li>
            <span className="muted">Expert Capstone</span>
            <strong className="mono">+500 XP</strong>
          </li>
          <li>
            <span className="muted">First Blood (Earliest Solver)</span>
            <strong className="mono" style={{ color: 'var(--danger)' }}>
              +75 XP
            </strong>
          </li>
          <li>
            <span className="muted">Precision (0 Wrong Submits)</span>
            <strong className="mono" style={{ color: 'var(--success)' }}>
              +25 XP
            </strong>
          </li>
          <li>
            <span className="muted">Speed Solve (≤ 15 min)</span>
            <strong className="mono" style={{ color: 'var(--warn)' }}>
              +20 XP
            </strong>
          </li>
          <li>
            <span className="muted">Promotion Zone</span>
            <strong className="mono">Top 20% of League</strong>
          </li>
        </ul>
      </Modal>
    </section>
  );
}
