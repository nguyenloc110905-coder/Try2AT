'use client';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import InlineError from '../../../components/InlineError';
import Skeleton from '../../../components/Skeleton';
import { buildFirstBloodsPath, buildLeaderboardPath } from '../../../lib/api';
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
  Bronze: { color: '#cd7f32', bg: 'rgba(205, 127, 50, 0.16)', border: 'rgba(205, 127, 50, 0.4)' },
  Silver: { color: '#cbd5e1', bg: 'rgba(203, 213, 225, 0.16)', border: 'rgba(203, 213, 225, 0.4)' },
  Gold: { color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.16)', border: 'rgba(251, 191, 36, 0.42)' },
  Platinum: {
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.16)',
    border: 'rgba(56, 189, 248, 0.42)',
  },
  Diamond: {
    color: '#a78bfa',
    bg: 'rgba(167, 139, 250, 0.18)',
    border: 'rgba(167, 139, 250, 0.45)',
  },
  Master: { color: '#5eead4', bg: 'rgba(94, 234, 212, 0.18)', border: 'rgba(94, 234, 212, 0.48)' },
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
        fillOpacity="0.18"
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
      style={{ color: st.color, background: st.bg, borderColor: st.border }}
    >
      <span className={styles.leagueDot} style={{ background: st.color }} />
      {league}
    </span>
  );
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

function medalLabel(rank: number): string {
  if (rank === 1) return '🥇 #1';
  if (rank === 2) return '🥈 #2';
  if (rank === 3) return '🥉 #3';
  return `#${rank}`;
}

export default function LeaderboardPage() {
  const [windowMode, setWindowMode] = useState<LeaderboardWindow>('all');
  const [topic, setTopic] = useState<string>('');
  const [league, setLeague] = useState<LeagueName | ''>('');
  const [search, setSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [showAroundMe, setShowAroundMe] = useState<boolean>(false);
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
    () => buildFirstBloodsPath({ limit: 10, topic: topic || undefined }),
    [topic],
  );

  const { data, loading, error } = useApi<LeaderboardResponse>(lbPath);
  const { data: firstBloods } = useApi<FirstBloodsResponse>(fbPath);
  const { data: seasonsData } = useApi<SeasonsResponse>('/leaderboard/seasons');

  if (loading && !data) return <Skeleton lines={9} />;
  if (error) return <InlineError message={error.message} />;

  const items = data?.items ?? data?.entries ?? [];
  const top3 = data?.top3 ?? items.slice(0, 3);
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
      {/* ===== Season Hero Banner ===== */}
      <div className={styles.seasonHero}>
        <div className={styles.seasonTop}>
          <div>
            <div className={styles.seasonEyebrow}>
              <span className={styles.liveDot} aria-hidden="true" />
              <span>Active Competitive Season · {season?.shortName ?? 'Season 1'}</span>
            </div>
            <h1 id="lb-title" className={styles.seasonTitle}>
              {season?.name ?? 'Hall of Fame — Season 1'}
            </h1>
            <p className={styles.seasonSub}>
              {season?.highlights ??
                'Compete across OWASP domains, claim First Blood bounties, climb ELO tiers, and push into the top 20% Promotion Zone.'}
            </p>
          </div>

          {season && (
            <div className={styles.seasonCountdownBox}>
              <div className={styles.countdownBadge}>
                <span>⏱</span>
                <span>
                  {season.remainingDays > 0
                    ? `${season.remainingDays} days remaining`
                    : 'Season concluding'}
                </span>
              </div>
              <div className={styles.seasonTimeline}>
                <div className={styles.seasonTimelineMeta}>
                  <span>{formatShortDate(season.startsAt)}</span>
                  <span>{season.progressPercent}% elapsed</span>
                  <span>{formatShortDate(season.endsAt)}</span>
                </div>
                <div className={styles.progressTrack} aria-label="Season elapsed progress">
                  <div
                    className={styles.progressFill}
                    style={{ width: `${season.progressPercent}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* User's Competitive Standing Card */}
        <div className={styles.standingCard}>
          <div className={styles.leagueShieldWrap}>
            <LeagueShield
              league={me?.league ?? 'Bronze'}
              color={me?.leagueColor ?? LEAGUE_STYLE.Bronze.color}
            />
            <div className={styles.standingIdentity}>
              <div className={styles.metricLabel}>Your Competitive Standing</div>
              {me ? (
                <>
                  <div className={styles.standingNameRow}>
                    <span>{me.name}</span>
                    {me.handle && (
                      <Link
                        href={`/u/${encodeURIComponent(me.handle)}`}
                        className={styles.handleLink}
                      >
                        @{me.handle}
                      </Link>
                    )}
                    <LeagueBadge league={me.league} />
                    {me.zone === 'promotion' ? (
                      <span className={styles.zonePromo}>▲ Promotion Zone</span>
                    ) : (
                      <span className={styles.zoneSafe}>Safe Zone</span>
                    )}
                  </div>
                  <div className="muted small">
                    League rank #{me.leagueRank} of {me.leagueSize} · {me.eloTier} Tier
                  </div>
                </>
              ) : (
                <div className="muted small">
                  You are currently hidden from public rankings. Opt in from your profile settings.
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
              <div className={styles.metricLabel}>ELO Rating</div>
            </div>
            <div className={styles.metricItem}>
              <div className={styles.metricValue}>{me ? me.points.toLocaleString() : '0'}</div>
              <div className={styles.metricLabel}>Total XP</div>
            </div>
            <div className={styles.metricItem}>
              <div className={styles.metricValue}>{me?.firstBloods ?? 0}</div>
              <div className={styles.metricLabel}>First Bloods</div>
            </div>
            <div className={styles.metricItem}>
              <div className={styles.metricValue}>{me?.streak ?? 0}d</div>
              <div className={styles.metricLabel}>Streak</div>
            </div>
          </div>

          <div className={styles.heroActions}>
            <Link href="/profile" className="btn btn-ghost">
              Privacy &amp; Handle
            </Link>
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
                    <strong>Master League Achieved — Top Competitive Division</strong>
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
                {t.label}
              </button>
            ))}
          </div>

          <div className={styles.filterRow}>
            <div className={styles.searchWrap}>
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Search researcher or @handle..."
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
              <option value="">All OWASP Topics ({availableTopics.length})</option>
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
              {showAroundMe ? 'Hide My Rank Slice' : 'Jump to My Rank'}
            </button>
          </div>
        </div>

        {/* League Filter Pills */}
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

      {/* ===== Jump to My Rank (Around Me) Highlighted Panel ===== */}
      {showAroundMe && (
        <div
          ref={aroundMeRef}
          className={styles.aroundMePanel}
          aria-label="Learners near your rank"
        >
          <div className={styles.aroundMeHead}>
            <div>
              <strong>Your Rank Neighborhood</strong>{' '}
              <span className="muted small">
                (2 researchers above and 2 below your current standing)
              </span>
            </div>
            <button type="button" className={styles.pageBtn} onClick={() => setShowAroundMe(false)}>
              Close
            </button>
          </div>
          {aroundMe.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>
              You are currently opted out of the public leaderboard. Enable public ranking in{' '}
              <Link href="/profile" className="link">
                Profile &amp; Privacy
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
                  <strong>#{row.rank}</strong>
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

      {/* ===== Top 3 Champions Podium ===== */}
      {top3.length > 0 && (
        <div className={styles.podium} aria-label="Top 3 Champions">
          {top3.map((e) => (
            <article
              key={e.uid}
              className={`${styles.podiumCard} ${
                e.rank === 1
                  ? styles.podiumFirst
                  : e.rank === 2
                    ? styles.podiumSecond
                    : styles.podiumThird
              }`}
            >
              <div className={styles.podiumTopRow}>
                <span className={styles.podiumRank}>
                  {e.rank === 1 ? '🥇 1st Place' : e.rank === 2 ? '🥈 2nd Place' : '🥉 3rd Place'}
                </span>
                <LeagueBadge league={e.league} />
              </div>

              <div className={styles.podiumName}>
                {e.handle ? (
                  <Link href={`/u/${encodeURIComponent(e.handle)}`} className={styles.playerLink}>
                    {e.name}
                  </Link>
                ) : (
                  <span>{e.name}</span>
                )}
                {e.country && <span className={styles.countryTag}>{e.country}</span>}
                {e.isMe && <span className={styles.tierPill}>You</span>}
              </div>

              {e.handle && (
                <Link href={`/u/${encodeURIComponent(e.handle)}`} className={styles.handleLink}>
                  @{e.handle}
                </Link>
              )}

              <div className={styles.podiumPoints}>{e.points.toLocaleString()} XP</div>

              <div className={styles.podiumStats}>
                <span className="mono">{e.eloRating} ELO</span>
                <span>·</span>
                <span>🩸 {e.firstBloods} FB</span>
                <span>·</span>
                <span>{e.solvedCount} solved</span>
                <span>·</span>
                <span>🔥 {e.streak}d</span>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* ===== Main Grid: Rankings Table + First Blood Sidebar ===== */}
      <div className={styles.mainGrid}>
        {/* Interactive Rankings Table */}
        <div className={styles.tableCard}>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Researcher</th>
                  <th>League</th>
                  <th>ELO</th>
                  <th>First Bloods</th>
                  <th>Breakdown (A / P / E)</th>
                  <th>Streak</th>
                  <th>Total XP</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="muted"
                      style={{ textAlign: 'center', padding: '2.25rem' }}
                    >
                      No researchers matched these filters. Try clearing your search or switching
                      time windows.
                    </td>
                  </tr>
                ) : (
                  items.map((e) => (
                    <tr key={e.uid} className={e.isMe ? styles.rowMe : undefined}>
                      <td>
                        <strong>{medalLabel(e.rank)}</strong>
                        {e.zone === 'promotion' && (
                          <span
                            className={styles.zonePromo}
                            title="Top 20% of League — Promotion Zone"
                          >
                            ▲
                          </span>
                        )}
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
                        {e.firstBloods > 0 ? (
                          <span className={styles.fbBadge}>🩸 {e.firstBloods}</span>
                        ) : (
                          <span className="muted">0</span>
                        )}
                      </td>
                      <td>
                        <span className={styles.diffPills}>
                          <span className={styles.diffA}>{e.apprenticeSolved}A</span>
                          <span className="muted">/</span>
                          <span className={styles.diffP}>{e.practitionerSolved}P</span>
                          <span className="muted">/</span>
                          <span className={styles.diffE}>{e.expertSolved}E</span>
                        </span>
                      </td>
                      <td>{e.streak > 0 ? `🔥 ${e.streak}d` : '0d'}</td>
                      <td>
                        <div className={styles.xpCell}>
                          <strong>{e.points.toLocaleString()}</strong>
                          {e.bonusPoints > 0 && (
                            <span
                              className={styles.xpBonus}
                              title={`Base ${e.basePoints} + FB ${e.firstBloodBonus} + Precision ${e.precisionBonus} + Speed ${e.speedBonus}`}
                            >
                              +{e.bonusPoints} bonus
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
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
                ← Previous
              </button>
              <span className="mono small">
                Page {currentPage} / {totalPages}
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

        {/* Sidebar: First Blood Hall of Fame + Scoring Legend + Seasons */}
        <aside className={styles.sidebar} aria-label="First Blood Hall of Fame and Scoring Rules">
          <div className={styles.sideCard}>
            <div className={styles.sideHead}>
              <h2 className={styles.sideTitle}>🩸 First Blood Hall of Fame</h2>
              <span className={styles.fbBadge}>+75 XP</span>
            </div>
            {!firstBloods || firstBloods.items.length === 0 ? (
              <p className="muted small" style={{ margin: 0 }}>
                No First Bloods claimed yet{topic ? ' in this topic' : ''}. Be the first to solve a
                live lab and lock your name here!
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
                        {fb.difficulty} · {formatShortDate(fb.solvedAt)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className={styles.sideCard}>
            <div className={styles.sideHead}>
              <h2 className={styles.sideTitle}>XP &amp; ELO Scoring</h2>
            </div>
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
                <span className="muted">🩸 First Blood (Earliest Solver)</span>
                <strong className="mono" style={{ color: '#fb7185' }}>
                  +75 XP
                </strong>
              </li>
              <li>
                <span className="muted">🎯 Precision (0 Wrong Submits)</span>
                <strong className="mono" style={{ color: '#4ade80' }}>
                  +25 XP
                </strong>
              </li>
              <li>
                <span className="muted">⚡ Speed Solve (≤ 15 min)</span>
                <strong className="mono" style={{ color: '#fbbf24' }}>
                  +20 XP
                </strong>
              </li>
              <li>
                <span className="muted">▲ Promotion Zone</span>
                <strong className="mono">Top 20%</strong>
              </li>
            </ul>
          </div>

          {seasonsData && seasonsData.seasons.length > 0 && (
            <div className={styles.sideCard}>
              <div className={styles.sideHead}>
                <h2 className={styles.sideTitle}>Competitive Seasons</h2>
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
    </section>
  );
}
