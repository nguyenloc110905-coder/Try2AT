'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ACADEMY_TOPICS,
  ACADEMY_TRACKS,
  getTrackShortLabel,
  type AcademyTrack,
} from '../../../lib/academy-content';
import {
  TOPIC_PROGRESS_EVENT,
  readTopicProgress,
  type TopicProgressMap,
} from '../../../lib/topic-progress';
import { mergeTopicsWithLiveLabs } from '../../../lib/topics';
import type { LabSummary } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';
import styles from './topics.module.css';

type StatusFilter = 'all' | 'live' | 'unread' | 'completed';

export default function TopicsHubPage() {
  const { data: rawLabs } = useApi<LabSummary[] | { labs?: LabSummary[] }>('/labs');
  const [selectedTrack, setSelectedTrack] = useState<AcademyTrack | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [progress, setProgress] = useState<TopicProgressMap>({});

  useEffect(() => {
    const sync = () => setProgress(readTopicProgress());
    sync();
    window.addEventListener(TOPIC_PROGRESS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(TOPIC_PROGRESS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const liveLabs = useMemo<LabSummary[]>(() => {
    if (!rawLabs) return [];
    if (Array.isArray(rawLabs)) return rawLabs;
    return Array.isArray(rawLabs.labs) ? rawLabs.labs : [];
  }, [rawLabs]);

  const topicLabMap = useMemo(() => {
    const merged = mergeTopicsWithLiveLabs(liveLabs);
    return new Map(merged.map((sec) => [sec.slug, sec]));
  }, [liveLabs]);

  const totalTopics = ACADEMY_TOPICS.length;
  const topicsReadCount = useMemo(
    () => ACADEMY_TOPICS.filter((t) => progress[t.slug]?.read).length,
    [progress],
  );
  const quizzesMasteredCount = useMemo(
    () => ACADEMY_TOPICS.filter((t) => progress[t.slug]?.quizMastered).length,
    [progress],
  );
  const totalLiveLabs = liveLabs.length;
  const solvedLiveLabs = useMemo(() => liveLabs.filter((l) => l.solved).length, [liveLabs]);

  const trackCounts = useMemo(() => {
    const counts: Record<string, number> = { all: ACADEMY_TOPICS.length };
    for (const track of ACADEMY_TRACKS) {
      counts[track.id] = ACADEMY_TOPICS.filter((t) => t.category === track.id).length;
    }
    return counts;
  }, []);

  const filteredTopics = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ACADEMY_TOPICS.filter((topic) => {
      if (selectedTrack !== 'all' && topic.category !== selectedTrack) return false;

      const labSec = topicLabMap.get(topic.slug);
      const entry = progress[topic.slug];
      if (statusFilter === 'live' && (!labSec || labSec.liveCount === 0)) return false;
      if (statusFilter === 'unread' && entry?.read) return false;
      if (statusFilter === 'completed' && !entry?.read && !entry?.quizMastered) return false;

      if (!q) return true;
      const haystack = [
        topic.title,
        topic.slug,
        topic.summary,
        topic.owaspRef,
        topic.category,
        ...topic.cweIds,
        ...topic.keyTakeaways,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [selectedTrack, statusFilter, search, topicLabMap, progress]);

  const readPct = Math.round((topicsReadCount / Math.max(1, totalTopics)) * 100);
  const quizPct = Math.round((quizzesMasteredCount / Math.max(1, totalTopics)) * 100);
  const labsPct = totalLiveLabs > 0 ? Math.round((solvedLiveLabs / totalLiveLabs) * 100) : 0;

  return (
    <div className={styles.hub}>
      <section className={styles.hero} aria-label="Academy learning progress">
        <div className={styles.heroTop}>
          <div>
            <div className={styles.eyebrow}>Web Security Academy · Learning Materials</div>
            <h1 className={styles.title}>31-Topic Defensive Engineering Curriculum</h1>
            <p className={styles.subtitle}>
              Master modern web, API, authentication, and AI agent security through structured
              architecture blueprints, vulnerable-vs-secure code diffs, knowledge checks, and
              isolated hands-on labs.
            </p>
          </div>
          <Link href="/labs" className="btn btn-primary">
            Browse all live labs →
          </Link>
        </div>

        <div className={styles.statsGrid}>
          <div className={styles.statCard}>
            <div className={styles.statHeader}>
              <span className={styles.statLabel}>Topics Read</span>
              <span className={styles.statValue}>
                {topicsReadCount} / {totalTopics}
              </span>
            </div>
            <div className={styles.progressTrack} aria-hidden="true">
              <div className={styles.progressFill} style={{ width: `${readPct}%` }} />
            </div>
            <span className={styles.statSub}>{readPct}% of curriculum guides completed</span>
          </div>

          <div className={styles.statCard}>
            <div className={styles.statHeader}>
              <span className={styles.statLabel}>Quizzes Mastered</span>
              <span className={styles.statValue}>
                {quizzesMasteredCount} / {totalTopics}
              </span>
            </div>
            <div className={styles.progressTrack} aria-hidden="true">
              <div
                className={`${styles.progressFill} ${styles.progressFillSuccess}`}
                style={{ width: `${quizPct}%` }}
              />
            </div>
            <span className={styles.statSub}>
              {quizPct}% knowledge checks passed with full marks
            </span>
          </div>

          <div className={styles.statCard}>
            <div className={styles.statHeader}>
              <span className={styles.statLabel}>Live Labs Solved</span>
              <span className={styles.statValue}>
                {solvedLiveLabs} / {totalLiveLabs}
              </span>
            </div>
            <div className={styles.progressTrack} aria-hidden="true">
              <div
                className={`${styles.progressFill} ${styles.progressFillSuccess}`}
                style={{ width: `${labsPct}%` }}
              />
            </div>
            <span className={styles.statSub}>
              {totalLiveLabs > 0
                ? `${labsPct}% of active hands-on labs solved`
                : 'Synced with your live lab progress'}
            </span>
          </div>
        </div>
      </section>

      <section className={styles.controls} aria-label="Filter topics">
        <div className={styles.tabsRow} role="tablist" aria-label="Academy curriculum tracks">
          <button
            type="button"
            role="tab"
            aria-selected={selectedTrack === 'all'}
            className={`${styles.tab} ${selectedTrack === 'all' ? styles.tabActive : ''}`}
            onClick={() => setSelectedTrack('all')}
          >
            All {totalTopics} Topics
            <span className={styles.tabCount}>{trackCounts.all}</span>
          </button>
          {ACADEMY_TRACKS.map((track) => (
            <button
              key={track.id}
              type="button"
              role="tab"
              aria-selected={selectedTrack === track.id}
              className={`${styles.tab} ${selectedTrack === track.id ? styles.tabActive : ''}`}
              onClick={() => setSelectedTrack(track.id)}
              title={track.description}
            >
              {track.shortLabel}
              <span className={styles.tabCount}>{trackCounts[track.id] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className={styles.searchBar}>
          <div className={styles.searchWrap}>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search topics, CWE IDs (e.g. CWE-89), OWASP refs, or controls..."
              aria-label="Search learning topics"
              className={styles.searchInput}
            />
            {search && (
              <button
                type="button"
                className={styles.clearBtn}
                aria-label="Clear search"
                onClick={() => setSearch('')}
              >
                ✕
              </button>
            )}
          </div>

          <div className={styles.filterGroup} role="group" aria-label="Status filter">
            {(
              [
                ['all', 'All'],
                ['live', 'Has Live Labs'],
                ['unread', 'Unread'],
                ['completed', 'Completed'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`${styles.quickChip} ${statusFilter === key ? styles.quickChipActive : ''}`}
                onClick={() => setStatusFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.resultSummary}>
          <span>
            Showing <strong>{filteredTopics.length}</strong> of {totalTopics} security topics
            {selectedTrack !== 'all' ? ` in ${selectedTrack}` : ''}
          </span>
          {(selectedTrack !== 'all' || statusFilter !== 'all' || search) && (
            <button
              type="button"
              className="link small"
              onClick={() => {
                setSelectedTrack('all');
                setStatusFilter('all');
                setSearch('');
              }}
            >
              Reset filters
            </button>
          )}
        </div>
      </section>

      {filteredTopics.length === 0 ? (
        <div className={styles.emptyState}>
          <h2 style={{ margin: '0 0 8px', fontSize: '1.1rem' }}>No matching topics found</h2>
          <p className="muted" style={{ margin: '0 0 14px' }}>
            Try another keyword, CWE identifier, or switch back to all 31 topics.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setSelectedTrack('all');
              setStatusFilter('all');
              setSearch('');
            }}
          >
            Show all 31 topics
          </button>
        </div>
      ) : (
        <div className={styles.grid}>
          {filteredTopics.map((topic) => {
            const labSec = topicLabMap.get(topic.slug);
            const liveCount = labSec?.liveCount ?? 0;
            const totalLabCount = labSec?.labs.length ?? 0;
            const entry = progress[topic.slug];
            const isRead = Boolean(entry?.read);
            const isQuizMastered = Boolean(entry?.quizMastered);

            return (
              <article key={topic.slug} className={styles.card}>
                <div className={styles.cardMeta}>
                  <span className={styles.trackPill}>{getTrackShortLabel(topic.category)}</span>
                  <span className={styles.readTime}>{topic.estimatedReadMinutes} min read</span>
                </div>

                <h2 className={styles.cardTitle}>{topic.title}</h2>
                <p className={styles.cardSummary}>{topic.summary}</p>

                <div className={styles.pillsRow}>
                  <span className={styles.refPill}>{topic.cweIds[0]}</span>
                  <span className={styles.refPill}>{topic.owaspRef.split(' · ')[0]}</span>
                  {liveCount > 0 ? (
                    <span className={styles.liveBadge}>
                      {liveCount} live {liveCount === 1 ? 'lab' : 'labs'}
                    </span>
                  ) : (
                    <span className={styles.roadmapBadge}>
                      {totalLabCount} roadmap {totalLabCount === 1 ? 'lab' : 'labs'}
                    </span>
                  )}
                </div>

                <div className={styles.statusRow}>
                  <span className={isRead ? styles.statusDone : styles.statusPending}>
                    {isRead ? '✓ Guide read' : '○ Guide unread'}
                  </span>
                  <span className={isQuizMastered ? styles.statusDone : styles.statusPending}>
                    {isQuizMastered ? '✓ Quiz mastered' : `○ ${topic.quiz.length} quiz Qs`}
                  </span>
                </div>

                <div className={styles.cardFooter}>
                  <Link href={`/topics/${topic.slug}`} className={styles.ctaLink}>
                    Read Guide &amp; Practice →
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
