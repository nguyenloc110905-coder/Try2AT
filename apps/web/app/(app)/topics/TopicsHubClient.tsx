'use client';

import PageTitle from '@/components/PageTitle';
import TopicIcon from '@/components/TopicIcon';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { AcademyTrack, AcademyTrackMeta } from '../../../lib/academy-types';
import {
  TOPIC_PROGRESS_EVENT,
  hydrateTopicProgressFromBackend,
  readTopicProgress,
  type TopicProgressMap,
} from '../../../lib/topic-progress';
import type { LabSummary, Me } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';
import styles from './topics.module.css';

type StatusFilter = 'all' | 'live' | 'unread' | 'completed';

export interface TopicHubSummary {
  slug: string;
  title: string;
  summary: string;
  category: AcademyTrack;
  trackShortLabel: string;
  owaspRef: string;
  cweIds: string[];
  estimatedReadMinutes: number;
  searchKeywords: string;
  roadmapLabIds: string[];
  roadmapLabCount: number;
}

interface TopicsHubClientProps {
  topics: TopicHubSummary[];
  tracks: readonly AcademyTrackMeta[];
  liveLabTopicSlugById: Record<string, string>;
}

export default function TopicsHubClient({
  topics,
  tracks,
  liveLabTopicSlugById,
}: TopicsHubClientProps) {
  const { data: rawLabs } = useApi<LabSummary[] | { labs?: LabSummary[] }>('/labs');
  const uid = useApi<Me>('/me', true).data?.id;
  const [selectedTrack, setSelectedTrack] = useState<AcademyTrack | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [progress, setProgress] = useState<TopicProgressMap>({});

  useEffect(() => {
    if (!uid) {
      setProgress({});
      return;
    }
    let active = true;
    const sync = () => setProgress(readTopicProgress(uid));
    sync();
    void hydrateTopicProgressFromBackend(uid).then((topics) => {
      if (active) setProgress(topics);
    });
    window.addEventListener(TOPIC_PROGRESS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      active = false;
      window.removeEventListener(TOPIC_PROGRESS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [uid]);

  const liveLabs = useMemo<LabSummary[]>(() => {
    if (!rawLabs) return [];
    if (Array.isArray(rawLabs)) return rawLabs;
    return Array.isArray(rawLabs.labs) ? rawLabs.labs : [];
  }, [rawLabs]);

  const topicLiveCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    const liveIds = new Set(liveLabs.map((l) => l.id));
    const matchedLive = new Set<string>();

    for (const topic of topics) {
      let c = 0;
      for (const id of topic.roadmapLabIds) {
        if (liveIds.has(id)) {
          c += 1;
          matchedLive.add(id);
        }
      }
      counts.set(topic.slug, c);
    }

    for (const live of liveLabs) {
      if (matchedLive.has(live.id)) continue;
      const mappedSlug = liveLabTopicSlugById[live.id] ?? topics[0]?.slug;
      if (mappedSlug) {
        counts.set(mappedSlug, (counts.get(mappedSlug) ?? 0) + 1);
      }
    }
    return counts;
  }, [liveLabs, liveLabTopicSlugById, topics]);

  const totalTopics = topics.length;
  const topicsReadCount = useMemo(
    () => topics.filter((t) => progress[t.slug]?.read).length,
    [progress, topics],
  );
  const quizzesMasteredCount = useMemo(
    () => topics.filter((t) => progress[t.slug]?.quizMastered).length,
    [progress, topics],
  );
  const totalLiveLabs = liveLabs.length;
  const solvedLiveLabs = useMemo(() => liveLabs.filter((l) => l.solved).length, [liveLabs]);

  const trackCounts = useMemo(() => {
    const counts: Record<string, number> = { all: topics.length };
    for (const track of tracks) {
      counts[track.id] = topics.filter((t) => t.category === track.id).length;
    }
    return counts;
  }, [topics, tracks]);

  const filteredTopics = useMemo(() => {
    const q = search.trim().toLowerCase();
    return topics.filter((topic) => {
      if (selectedTrack !== 'all' && topic.category !== selectedTrack) return false;

      const liveCount = topicLiveCountMap.get(topic.slug) ?? 0;
      const entry = progress[topic.slug];
      if (statusFilter === 'live' && liveCount === 0) return false;
      if (statusFilter === 'unread' && entry?.read) return false;
      if (statusFilter === 'completed' && !entry?.read && !entry?.quizMastered) return false;

      if (!q) return true;
      return topic.searchKeywords.includes(q);
    });
  }, [selectedTrack, statusFilter, search, topicLiveCountMap, progress, topics]);

  const readPct = Math.round((topicsReadCount / Math.max(1, totalTopics)) * 100);
  const quizPct = Math.round((quizzesMasteredCount / Math.max(1, totalTopics)) * 100);
  const labsPct = totalLiveLabs > 0 ? Math.round((solvedLiveLabs / totalLiveLabs) * 100) : 0;

  return (
    <div className={styles.hub}>
      <section className={styles.hero} aria-label="Academy learning progress">
        <div className={styles.heroTop}>
          <div>
            <div className={styles.eyebrow}>Web Security Academy · Curriculum</div>
            <PageTitle className={styles.title} text="Learning Materials" />
            <p className={styles.subtitle}>
              31 vulnerability classes across OWASP Top 10, API security, and AI agents —
              architecture notes, secure code diffs, quizzes, and live labs.
            </p>
          </div>
          <Link href="/labs" className="btn btn-primary btn-sm">
            Playable labs →
          </Link>
        </div>

        <div className={styles.statsGrid}>
          <div className={styles.statCard}>
            <div className={styles.statHeader}>
              <span className={styles.statLabel}>Topics Read</span>
              <span className={styles.statValue}>
                {topicsReadCount}/{totalTopics}
              </span>
            </div>
            <div className={styles.progressTrack} aria-hidden="true">
              <div className={styles.progressFill} style={{ width: `${readPct}%` }} />
            </div>
          </div>

          <div className={styles.statCard}>
            <div className={styles.statHeader}>
              <span className={styles.statLabel}>Quizzes Mastered</span>
              <span className={styles.statValue}>
                {quizzesMasteredCount}/{totalTopics}
              </span>
            </div>
            <div className={styles.progressTrack} aria-hidden="true">
              <div
                className={`${styles.progressFill} ${styles.progressFillSuccess}`}
                style={{ width: `${quizPct}%` }}
              />
            </div>
          </div>

          <div className={styles.statCard}>
            <div className={styles.statHeader}>
              <span className={styles.statLabel}>Live Labs Solved</span>
              <span className={styles.statValue}>
                {solvedLiveLabs}/{totalLiveLabs}
              </span>
            </div>
            <div className={styles.progressTrack} aria-hidden="true">
              <div
                className={`${styles.progressFill} ${styles.progressFillSuccess}`}
                style={{ width: `${labsPct}%` }}
              />
            </div>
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
          {tracks.map((track) => (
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
              placeholder="Search topics or CWE-89"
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
        <div className={`${styles.grid} drop-in`}>
          {filteredTopics.map((topic) => {
            const liveCount = topicLiveCountMap.get(topic.slug) ?? 0;
            const totalLabCount = topic.roadmapLabCount;
            const entry = progress[topic.slug];
            const isDone = Boolean(entry?.read || entry?.quizMastered);

            return (
              <Link key={topic.slug} href={`/topics/${topic.slug}`} className={styles.card}>
                <div className={styles.cardMeta}>
                  <span className={styles.trackPill}>{topic.trackShortLabel}</span>
                  <span className={styles.readTime}>{topic.estimatedReadMinutes} min read</span>
                </div>

                <div>
                  <TopicIcon slug={topic.slug} />
                  <h2 className={styles.cardTitle}>{topic.title}</h2>
                  <p className={styles.cardSummary}>{topic.summary}</p>
                </div>

                <div className={styles.cardBottom}>
                  {liveCount > 0 ? (
                    <span className={styles.liveBadge}>
                      {liveCount} live {liveCount === 1 ? 'lab' : 'labs'}
                    </span>
                  ) : (
                    <span className={styles.roadmapBadge}>
                      {totalLabCount} roadmap {totalLabCount === 1 ? 'lab' : 'labs'}
                    </span>
                  )}
                  <span className={styles.cardArrow} aria-hidden="true">
                    {isDone ? '✓ ' : ''}→
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
