'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Badge from '../../../components/Badge';
import Logo from '../../../components/Logo';
import Skeleton from '../../../components/Skeleton';
import { fetchPublicProfile } from '../../../lib/api';
import { formatDays, formatDifficulty } from '../../../lib/format';
import type { Difficulty, LeagueName, PublicProfileResponse } from '../../../lib/types';
import styles from './public-profile.module.css';

function LeagueShield({ league, color }: { league: LeagueName; color: string }) {
  return (
    <svg
      width="58"
      height="58"
      viewBox="0 0 48 48"
      fill="none"
      role="img"
      aria-label={`${league} League`}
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

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function diffTone(diff: Difficulty): 'success' | 'warning' | 'danger' {
  if (diff === 'apprentice') return 'success';
  if (diff === 'practitioner') return 'warning';
  return 'danger';
}

interface PublicProfileClientProps {
  handle: string;
  initialProfile: PublicProfileResponse | null;
}

export default function PublicProfileClient({ handle, initialProfile }: PublicProfileClientProps) {
  const [profile, setProfile] = useState<PublicProfileResponse | null>(initialProfile);
  const [loading, setLoading] = useState(initialProfile === null && Boolean(handle));
  const [notFound, setNotFound] = useState(!handle);
  const [copied, setCopied] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    if (!handle) {
      setLoading(false);
      setNotFound(true);
      return;
    }
    if (initialProfile && initialProfile.handle.toLowerCase() === handle.toLowerCase()) {
      setProfile(initialProfile);
      setLoading(false);
      setNotFound(false);
      return;
    }
    let active = true;
    setLoading(true);
    setNotFound(false);
    setAvatarFailed(false);
    fetchPublicProfile(handle)
      .then((data) => {
        if (!active) return;
        setProfile(data);
      })
      .catch(() => {
        if (!active) return;
        setProfile(null);
        setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [handle, initialProfile]);

  const handleCopyUrl = async () => {
    try {
      const url = typeof window !== 'undefined' ? window.location.href : `/u/${handle}`;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <span className={styles.brand}>
            <Logo href="/" />
            <span className={styles.brandName}>Web Security Academy</span>
          </span>
          <div className="row" style={{ gap: '0.6rem' }}>
            <Link
              href="/leaderboard"
              className={`btn btn-ghost ${styles.topbarHall}`}
              style={{ padding: '8px 14px' }}
            >
              Hall of Fame
            </Link>
            <Link href="/login" className="btn btn-primary" style={{ padding: '8px 14px' }}>
              Sign In
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className={styles.container}>
        {loading ? (
          <Skeleton lines={8} />
        ) : notFound || !profile ? (
          <section className={styles.notFoundCard} aria-labelledby="missing-profile-title">
            <Badge label="Profile Not Found" tone="danger" />
            <h1
              id="missing-profile-title"
              style={{ fontSize: '1.75rem', margin: '0.85rem 0 0.5rem' }}
            >
              Researcher @{handle || 'unknown'} not found
            </h1>
            <p className="muted" style={{ marginBottom: '1.35rem' }}>
              This handle does not belong to an active Try2AT Academy profile. Check the spelling or
              explore the Hall of Fame.
            </p>
            <div className="row" style={{ justifyContent: 'center', gap: '0.75rem' }}>
              <Link href="/" className="btn btn-primary">
                Explore Try2AT Academy
              </Link>
              <Link href="/login" className="btn btn-ghost">
                Sign In
              </Link>
            </div>
          </section>
        ) : (
          <>
            <section className={styles.heroCard} aria-labelledby="researcher-name">
              <div className={styles.identityLeft}>
                <div className={styles.avatar}>
                  {profile.avatarUrl && !avatarFailed ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={profile.avatarUrl}
                      alt={`${profile.name} avatar`}
                      className={styles.avatarImg}
                      onError={() => setAvatarFailed(true)}
                    />
                  ) : (
                    <span>{initialsOf(profile.name)}</span>
                  )}
                </div>

                <div style={{ minWidth: 0 }}>
                  <div className={styles.nameRow}>
                    <PageTitle id="researcher-name" className={styles.name} text={profile.name} />
                    <Badge label={profile.rankTier} tone="success" />
                    {profile.rank !== null ? (
                      <Badge label={`Global #${profile.rank}`} tone="warning" />
                    ) : (
                      <Badge label="Private Rank" tone="neutral" />
                    )}
                  </div>
                  <div className={styles.handle}>@{profile.handle}</div>
                  {profile.bio && <p className={styles.bio}>{profile.bio}</p>}

                  <div className={styles.metaPills}>
                    {profile.organization && (
                      <span className={styles.metaPill}>Org: {profile.organization}</span>
                    )}
                    {profile.country && (
                      <span className={styles.metaPill}>Region: {profile.country}</span>
                    )}
                    {profile.joinedAt && (
                      <span className={styles.metaPill}>
                        Joined{' '}
                        {new Date(profile.joinedAt).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'short',
                        })}
                      </span>
                    )}
                  </div>

                  <div className={styles.socialRow}>
                    {profile.socialLinks.github && (
                      <a
                        href={profile.socialLinks.github}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.socialLink}
                      >
                        GitHub ↗
                      </a>
                    )}
                    {profile.socialLinks.linkedin && (
                      <a
                        href={profile.socialLinks.linkedin}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.socialLink}
                      >
                        LinkedIn ↗
                      </a>
                    )}
                    {profile.socialLinks.website && (
                      <a
                        href={profile.socialLinks.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.socialLink}
                      >
                        Website ↗
                      </a>
                    )}
                    <button type="button" className={styles.socialLink} onClick={handleCopyUrl}>
                      {copied ? 'Link Copied ✓' : 'Share Portfolio'}
                    </button>
                  </div>
                </div>
              </div>

              <div className={styles.leagueCard}>
                <LeagueShield league={profile.league} color={profile.leagueColor} />
                <div
                  className={styles.leagueTitle}
                  style={{ color: `color-mix(in srgb, ${profile.leagueColor} 45%, var(--fg))` }}
                >
                  {profile.league} League
                </div>
                <div style={{ fontWeight: 700, fontSize: '1.15rem' }}>{profile.elo} ELO</div>
                <div className="muted small">{profile.eloTier}</div>
              </div>
            </section>

            <section className={styles.kpiGrid} aria-label="Researcher statistics">
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>Total XP</div>
                <div className={styles.kpiValue} style={{ color: 'var(--accent)' }}>
                  {profile.xp.toLocaleString()}
                </div>
                <div className={styles.kpiSub}>{profile.rankTier} Tier</div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>Labs Solved</div>
                <div className={styles.kpiValue}>
                  {profile.solvedCount}
                  <span className="muted" style={{ fontSize: '0.95rem', fontWeight: 500 }}>
                    {' '}
                    / {profile.totalLiveLabs}
                  </span>
                </div>
                <div className={styles.kpiSub}>
                  {profile.totalLiveLabs
                    ? `${Math.round((profile.solvedCount / profile.totalLiveLabs) * 100)}% completion`
                    : 'Live catalog'}
                </div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>Active Streak</div>
                <div className={styles.kpiValue}>{formatDays(profile.streakDays)}</div>
                <div className={styles.kpiSub}>Best: {formatDays(profile.longestStreak)}</div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>First Bloods</div>
                <div className={styles.kpiValue} style={{ color: 'var(--diff-practitioner)' }}>
                  {profile.firstBloods}
                </div>
                <div className={styles.kpiSub}>Earliest verified solves</div>
              </div>
              <div className={styles.kpiCard}>
                <div className={styles.kpiLabel}>Certificates</div>
                <div className={styles.kpiValue}>{profile.certificates.length}</div>
                <div className={styles.kpiSub}>Publicly verifiable</div>
              </div>
            </section>

            <section className={styles.sectionCard} aria-labelledby="tier-breakdown-heading">
              <div className={styles.sectionHead}>
                <h2
                  id="tier-breakdown-heading"
                  className={styles.sectionTitle}
                  style={{ margin: 0 }}
                >
                  Difficulty Mastery
                </h2>
              </div>
              <div className={styles.tierRow}>
                <div className={styles.tierBox}>
                  <Badge label="Apprentice" tone="success" />
                  <div className={styles.tierCount} style={{ marginTop: '0.4rem' }}>
                    {profile.tierCounts.apprentice}
                  </div>
                  <div className="muted small">Solved</div>
                </div>
                <div className={styles.tierBox}>
                  <Badge label="Practitioner" tone="warning" />
                  <div className={styles.tierCount} style={{ marginTop: '0.4rem' }}>
                    {profile.tierCounts.practitioner}
                  </div>
                  <div className="muted small">Solved</div>
                </div>
                <div className={styles.tierBox}>
                  <Badge label="Expert" tone="danger" />
                  <div className={styles.tierCount} style={{ marginTop: '0.4rem' }}>
                    {profile.tierCounts.expert}
                  </div>
                  <div className="muted small">Solved</div>
                </div>
              </div>
            </section>

            <section className={styles.sectionCard} aria-labelledby="badges-heading">
              <div className={styles.sectionHead}>
                <h2 id="badges-heading" className={styles.sectionTitle} style={{ margin: 0 }}>
                  Achievement Badges ({profile.badges.filter((b) => b.unlocked).length} /{' '}
                  {profile.badges.length})
                </h2>
              </div>
              <div className={styles.badgeGrid}>
                {profile.badges.map((b) => (
                  <div
                    key={b.id}
                    className={`${styles.badgeCard} ${b.unlocked ? styles.badgeUnlocked : styles.badgeLocked}`}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                      }}
                    >
                      <strong style={{ fontSize: '0.92rem' }}>{b.title}</strong>
                      <Badge
                        label={b.unlocked ? 'Unlocked' : b.progress}
                        tone={b.unlocked ? 'success' : 'neutral'}
                      />
                    </div>
                    <span className="muted small">{b.description}</span>
                  </div>
                ))}
              </div>
            </section>

            <div className={styles.sectionGrid}>
              <section className={styles.sectionCard} aria-labelledby="certs-heading">
                <div className={styles.sectionHead}>
                  <h2 id="certs-heading" className={styles.sectionTitle} style={{ margin: 0 }}>
                    Verified Certificates ({profile.certificates.length})
                  </h2>
                </div>
                {profile.certificates.length === 0 ? (
                  <p className="muted small" style={{ margin: 0 }}>
                    No completed learning path certificates issued yet.
                  </p>
                ) : (
                  <div className={styles.certList}>
                    {profile.certificates.map((cert) => (
                      <div key={cert.id} className={styles.certItem}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>
                            {cert.pathTitle}
                          </div>
                          <div className="muted small" style={{ marginTop: '0.2rem' }}>
                            <code>{cert.id}</code> · {cert.solvedCount} labs · Issued{' '}
                            {new Date(cert.issuedAt).toLocaleDateString('en-US', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </div>
                        </div>
                        <div className="row" style={{ gap: '0.5rem' }}>
                          <Link
                            href={cert.verifyUrl}
                            className="btn btn-primary"
                            style={{ padding: '7px 12px', fontSize: '0.84rem' }}
                          >
                            Verify ↗
                          </Link>
                          <a
                            href={cert.pdfUrl}
                            className="btn btn-ghost"
                            style={{ padding: '7px 12px', fontSize: '0.84rem' }}
                            download
                          >
                            PDF
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className={styles.sectionCard} aria-labelledby="solves-heading">
                <div className={styles.sectionHead}>
                  <h2 id="solves-heading" className={styles.sectionTitle} style={{ margin: 0 }}>
                    Recent Solved Labs ({profile.recentSolves.length})
                  </h2>
                </div>
                {profile.recentSolves.length === 0 ? (
                  <p className="muted small" style={{ margin: 0 }}>
                    No verified lab solves recorded yet.
                  </p>
                ) : (
                  <div className={styles.solveList}>
                    {profile.recentSolves.map((s) => (
                      <div key={s.labId} className={styles.solveRow}>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.93rem' }}>{s.title}</div>
                          <div className="muted small" style={{ marginTop: '0.15rem' }}>
                            {s.topic} ·{' '}
                            {new Date(s.solvedAt).toLocaleDateString('en-US', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </div>
                        </div>
                        <div className="row" style={{ gap: '0.45rem', flexWrap: 'wrap' }}>
                          {s.firstBlood && <Badge label="First Blood" tone="warning" />}
                          <Badge
                            label={formatDifficulty(s.difficulty)}
                            tone={diffTone(s.difficulty)}
                          />
                          <span
                            style={{
                              fontFamily: 'var(--mono)',
                              fontSize: '0.82rem',
                              color: 'var(--accent)',
                              fontWeight: 700,
                            }}
                          >
                            +{s.points} XP
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
