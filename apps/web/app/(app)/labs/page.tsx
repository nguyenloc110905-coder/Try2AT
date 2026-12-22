'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useMemo, useState } from 'react';
import EmptyState from '@/components/EmptyState';
import InlineError from '@/components/InlineError';
import TopicIcon from '@/components/TopicIcon';
import Skeleton from '@/components/Skeleton';
import { api } from '@/lib/api';
import { formatActionableError } from '@/lib/error-messages';
import { DIFFICULTY_LABEL, type Difficulty, mergeTopicsWithLiveLabs } from '@/lib/topics';
import type { AnalyticsResponse, LabSummary } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import styles from './labs.module.css';

type CatalogTab = 'live' | 'roadmap';
type StatusFilter = 'all' | 'live' | 'unsolved' | 'solved' | 'saved';

const VALID_TABS = new Set(['live', 'roadmap']);
const VALID_DIFFS = new Set(['all', 'apprentice', 'practitioner', 'expert']);
const VALID_STATUS = new Set(['all', 'live', 'unsolved', 'solved', 'saved']);

const DIFF_CLASS: Record<Difficulty, string> = {
  apprentice: styles.diffApprentice,
  practitioner: styles.diffPractitioner,
  expert: styles.diffExpert,
};

const DIFFICULTY_XP: Record<Difficulty, number> = {
  apprentice: 100,
  practitioner: 250,
  expert: 500,
};

function LabsCatalogInner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const { data, error, loading, reload } = useApi<LabSummary[]>('/labs');
  const analytics = useApi<AnalyticsResponse>('/me/analytics');

  const urlQ = searchParams.get('q') ?? '';
  const rawTab = searchParams.get('tab') ?? 'live';
  const rawDiff = searchParams.get('difficulty') ?? 'all';
  const rawStatus = searchParams.get('status') ?? 'all';
  const selectedTopic = searchParams.get('topic') ?? 'all';

  const [query, setQuery] = useState(urlQ);
  const activeTab: CatalogTab = VALID_TABS.has(rawTab) ? (rawTab as CatalogTab) : 'live';
  const difficulty: 'all' | Difficulty = VALID_DIFFS.has(rawDiff)
    ? (rawDiff as 'all' | Difficulty)
    : 'all';
  const statusFilter: StatusFilter = VALID_STATUS.has(rawStatus)
    ? (rawStatus as StatusFilter)
    : 'all';
  const [localBookmarks, setLocalBookmarks] = useState<Set<string> | null>(null);

  const updateUrlParams = useCallback(
    (patch: {
      q?: string;
      tab?: CatalogTab;
      difficulty?: 'all' | Difficulty;
      status?: StatusFilter;
      topic?: string;
    }) => {
      const next = new URLSearchParams(searchParams.toString());
      const nextQ = patch.q !== undefined ? patch.q : query;
      const nextTab = patch.tab !== undefined ? patch.tab : activeTab;
      const nextDiff = patch.difficulty !== undefined ? patch.difficulty : difficulty;
      const nextStatus = patch.status !== undefined ? patch.status : statusFilter;
      const nextTopic = patch.topic !== undefined ? patch.topic : selectedTopic;

      if (nextQ.trim()) next.set('q', nextQ.trim());
      else next.delete('q');
      if (nextTab !== 'live') next.set('tab', nextTab);
      else next.delete('tab');
      if (nextDiff !== 'all') next.set('difficulty', nextDiff);
      else next.delete('difficulty');
      if (nextStatus !== 'all') next.set('status', nextStatus);
      else next.delete('status');
      if (nextTopic && nextTopic !== 'all') next.set('topic', nextTopic);
      else next.delete('topic');

      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [activeTab, difficulty, pathname, query, router, searchParams, selectedTopic, statusFilter],
  );

  const liveLabs = useMemo(() => data ?? [], [data]);
  const liveLabById = useMemo(() => new Map(liveLabs.map((l) => [l.id, l])), [liveLabs]);

  const bookmarkedSet = useMemo(() => {
    if (localBookmarks) return localBookmarks;
    return new Set(analytics.data?.bookmarks ?? []);
  }, [analytics.data?.bookmarks, localBookmarks]);

  const allSections = useMemo(() => mergeTopicsWithLiveLabs(liveLabs), [liveLabs]);

  const topicOptions = useMemo(() => {
    if (activeTab === 'live') {
      return allSections.filter((sec) => sec.liveCount > 0);
    }
    return allSections;
  }, [activeTab, allSections]);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allSections
      .filter((sec) => selectedTopic === 'all' || sec.slug === selectedTopic)
      .map((sec) => {
        const topicMatches =
          !q ||
          sec.title.toLowerCase().includes(q) ||
          sec.standardRef.toLowerCase().includes(q) ||
          sec.summary.toLowerCase().includes(q);

        const labs = sec.labs.filter((lab) => {
          if (activeTab === 'live' && !lab.live) return false;
          if (difficulty !== 'all' && lab.difficulty !== difficulty) return false;
          if (statusFilter === 'live' && !lab.live) return false;
          if (statusFilter === 'solved' && !lab.solved) return false;
          if (statusFilter === 'unsolved' && (!lab.live || lab.solved)) return false;
          if (statusFilter === 'saved' && (!lab.live || !bookmarkedSet.has(lab.id))) return false;
          if (
            q &&
            !topicMatches &&
            !lab.title.toLowerCase().includes(q) &&
            !lab.summary.toLowerCase().includes(q)
          ) {
            return false;
          }
          return true;
        });

        return { ...sec, labs };
      })
      .filter((sec) => sec.labs.length > 0);
  }, [activeTab, allSections, bookmarkedSet, difficulty, query, selectedTopic, statusFilter]);

  async function toggleBookmark(e: React.MouseEvent, labId: string) {
    e.preventDefault();
    e.stopPropagation();
    const next = new Set(bookmarkedSet);
    const removing = next.has(labId);
    if (removing) next.delete(labId);
    else next.add(labId);
    setLocalBookmarks(next);
    try {
      await api(`/labs/${labId}/bookmark`, { method: removing ? 'DELETE' : 'POST' });
    } catch {
      void analytics.reload();
      setLocalBookmarks(null);
    }
  }

  function launchMysteryLab() {
    if (liveLabs.length === 0) return;
    const freePool = liveLabs.filter((l) => !l.solved && !l.locked && !l.proLocked);
    const accessiblePool =
      freePool.length > 0 ? freePool : liveLabs.filter((l) => !l.locked && !l.proLocked);
    const candidates =
      accessiblePool.length > 0 ? accessiblePool : liveLabs.filter((l) => !l.locked);
    if (candidates.length === 0) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)]!;
    router.push(`/labs/${pick.id}?mystery=1`);
  }

  function clearFilters() {
    setQuery('');
    updateUrlParams({ q: '', difficulty: 'all', status: 'all', topic: 'all' });
  }

  if (loading) {
    return (
      <section aria-busy="true" aria-label="Loading lab catalog">
        <div className="page-head">
          <PageTitle className="h-page" text="Labs" />
        </div>
        <div className="stack">
          <Skeleton lines={4} />
          <Skeleton lines={6} />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <InlineError
        message={error.message}
        actionable={formatActionableError({
          status: error.status,
          code: error.code,
          message: error.message,
          traceId: error.traceId,
        })}
        onRetry={reload}
      />
    );
  }

  const solvedCount = liveLabs.filter((l) => l.solved).length;
  const totalCatalogLabs = allSections.reduce((sum, s) => sum + s.labs.length, 0);
  const daily = analytics.data?.dailyFeaturedLab ?? null;

  const statusChoices =
    activeTab === 'live'
      ? ([
          ['all', 'All'],
          ['unsolved', 'Unsolved'],
          ['solved', 'Solved'],
          ['saved', `Saved (${bookmarkedSet.size})`],
        ] as const)
      : ([
          ['all', 'All'],
          ['live', 'Live now'],
          ['unsolved', 'Unsolved'],
          ['solved', 'Solved'],
          ['saved', `Saved (${bookmarkedSet.size})`],
        ] as const);

  return (
    <>
      <div className="page-head">
        <div>
          <PageTitle className="h-page" text="Labs" />
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            {solvedCount} of {liveLabs.length} playable labs solved · {allSections.length} OWASP
            &amp; AI security topics
          </p>
        </div>
      </div>

      {/* Slim single-row utility bar: Mystery Lab + Daily Featured */}
      <div className={styles.utilityBar} aria-label="Quick lab challenges">
        <div className={styles.utilityItem}>
          <span className={styles.utilityBadge}>Mystery</span>
          <span className={styles.utilityText}>Random unguided live target</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={launchMysteryLab}
            disabled={liveLabs.length === 0}
          >
            Launch Mystery
          </button>
        </div>

        {daily && (
          <>
            <span className={styles.utilitySep} aria-hidden="true" />
            <div className={styles.utilityItem}>
              <span className={`${styles.utilityBadge} ${styles.utilityBadgeDaily}`}>
                Daily · {DIFFICULTY_LABEL[daily.difficulty]}
              </span>
              <span className={styles.utilityTitle}>{daily.title}</span>
              <Link href={`/labs/${daily.id}`} className="link-arrow">
                Open →
              </Link>
            </div>
          </>
        )}
      </div>

      {/* Top-level 2-tab switcher: Playable Labs (default) vs Full Roadmap */}
      <div className={styles.catalogTabsRow}>
        <div className={styles.catalogTabs} role="tablist" aria-label="Lab catalog view">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'live'}
            className={`${styles.catalogTab} ${activeTab === 'live' ? styles.catalogTabActive : ''}`}
            onClick={() => updateUrlParams({ tab: 'live', topic: 'all', status: 'all' })}
          >
            <span>Playable Labs</span>
            <span className={styles.catalogCount}>{liveLabs.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'roadmap'}
            className={`${styles.catalogTab} ${activeTab === 'roadmap' ? styles.catalogTabActive : ''}`}
            onClick={() => updateUrlParams({ tab: 'roadmap', topic: 'all' })}
          >
            <span>Full Roadmap</span>
            <span className={styles.catalogCount}>{totalCatalogLabs}</span>
          </button>
        </div>

        <select
          className={styles.topicSelect}
          aria-label="Filter by topic"
          value={topicOptions.some((t) => t.slug === selectedTopic) ? selectedTopic : 'all'}
          onChange={(e) => updateUrlParams({ topic: e.target.value })}
        >
          <option value="all">All topics ({topicOptions.length})</option>
          {topicOptions.map((sec) => (
            <option key={sec.slug} value={sec.slug}>
              {sec.title} ({activeTab === 'live' ? sec.liveCount : sec.labs.length})
            </option>
          ))}
        </select>
      </div>

      {/* Compact search + difficulty + status toolbar */}
      <div className={styles.toolbar} role="search" aria-label="Filter labs">
        <input
          type="search"
          data-shortcut-search="true"
          className={styles.searchInput}
          value={query}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            updateUrlParams({ q: val });
          }}
          placeholder="Search labs or topics (press /, e.g. SQLi, IDOR, SSRF, JWT)"
          aria-label="Search topics or labs"
        />

        <div className={styles.filterGroup} role="group" aria-label="Filter by difficulty">
          {(['all', 'apprentice', 'practitioner', 'expert'] as const).map((level) => (
            <button
              key={level}
              type="button"
              aria-pressed={difficulty === level}
              className={`${styles.filterBtn} ${difficulty === level ? styles.filterBtnActive : ''}`}
              onClick={() => updateUrlParams({ difficulty: level })}
            >
              {level === 'all' ? 'All levels' : DIFFICULTY_LABEL[level]}
            </button>
          ))}
        </div>

        <div className={styles.filterGroup} role="group" aria-label="Filter by status">
          {statusChoices.map(([val, label]) => (
            <button
              key={val}
              type="button"
              aria-pressed={statusFilter === val}
              className={`${styles.filterBtn} ${statusFilter === val ? styles.filterBtnActive : ''}`}
              onClick={() => updateUrlParams({ status: val })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filteredSections.length === 0 ? (
        <EmptyState
          title="No labs match your current filter"
          description="Try clearing your search or switching back to all levels and topics."
          actionLabel="Clear filters"
          onAction={clearFilters}
        />
      ) : (
        filteredSections.map((sec) => (
          <section
            key={sec.slug}
            id={sec.slug}
            aria-labelledby={`topic-${sec.slug}`}
            className={styles.topicSection}
          >
            <div className={styles.topicHead}>
              <div className={styles.topicTitleWrap}>
                <TopicIcon slug={sec.slug} />
                <h2 id={`topic-${sec.slug}`} className={styles.topicTitle}>
                  {sec.title}
                </h2>
                <span className={styles.topicRef}>{sec.standardRef}</span>
              </div>
              {sec.liveCount > 0 ? (
                <div className={styles.topicProgressWrap}>
                  <div
                    className={styles.topicProgressTrack}
                    role="progressbar"
                    aria-label={`${sec.title} completion`}
                    aria-valuemin={0}
                    aria-valuemax={sec.liveCount}
                    aria-valuenow={sec.solvedCount}
                  >
                    <span
                      className={styles.topicProgressFill}
                      style={{
                        width: `${Math.round((sec.solvedCount / sec.liveCount) * 100)}%`,
                      }}
                    />
                  </div>
                  <span
                    className={`${styles.topicProgressLabel} ${
                      sec.solvedCount === sec.liveCount ? styles.topicProgressDone : ''
                    }`}
                  >
                    {sec.solvedCount}/{sec.liveCount} solved
                  </span>
                </div>
              ) : (
                <span className="muted small">{sec.labs.length} planned</span>
              )}
            </div>
            <ul className={`${styles.labList} drop-in`}>
              {sec.labs.map((lab) => {
                const diffClass = DIFF_CLASS[lab.difficulty];
                const xpReward = DIFFICULTY_XP[lab.difficulty];
                const liveMeta = liveLabById.get(lab.id);
                const isLocked = Boolean(liveMeta?.locked);
                const requiresPro = Boolean(liveMeta?.requiresPro);
                const isProLocked = Boolean(liveMeta?.proLocked);

                if (lab.live && isLocked) {
                  const lockText =
                    liveMeta?.lockReason ??
                    (liveMeta?.mode === 'capstone'
                      ? `Complete all Chapter ${liveMeta.chapter} guided labs to unlock this Capstone assessment`
                      : liveMeta && liveMeta.chapter > 1
                        ? `Complete Chapter 1 Capstone to unlock Chapter ${liveMeta.chapter} labs`
                        : 'Complete the prerequisite labs to unlock this lab');
                  return (
                    <li key={lab.id}>
                      <div
                        className={`${styles.labRow} ${styles.labRowUpcoming}`}
                        aria-disabled="true"
                      >
                        <span className={`${styles.diffPill} ${diffClass}`}>
                          {DIFFICULTY_LABEL[lab.difficulty]}
                        </span>
                        <div className={styles.labBody}>
                          <div className={styles.labTitleRow}>
                            <strong className={styles.labTitle}>{lab.title}</strong>
                            <span className={styles.xpBadge}>+{xpReward} XP</span>
                            {requiresPro && (
                              <span className={styles.proBadge} aria-label="Pro plan lab">
                                PRO
                              </span>
                            )}
                          </div>
                          <p className={styles.labDesc}>Locked: {lockText}</p>
                        </div>
                        <span className={`${styles.statusPill} ${styles.statusUpcoming}`}>
                          Locked
                        </span>
                      </div>
                    </li>
                  );
                }

                if (lab.live) {
                  const saved = bookmarkedSet.has(lab.id);
                  return (
                    <li key={lab.id}>
                      <div className={`${styles.labRow} ${styles.labRowInteractive}`}>
                        <Link href={`/labs/${lab.id}`} className={styles.labRowLink}>
                          <span className={`${styles.diffPill} ${diffClass}`}>
                            {DIFFICULTY_LABEL[lab.difficulty]}
                          </span>
                          <div className={styles.labBody}>
                            <div className={styles.labTitleRow}>
                              <strong className={styles.labTitle}>{lab.title}</strong>
                              <span className={styles.xpBadge}>+{xpReward} XP</span>
                              {requiresPro && (
                                <span className={styles.proBadge} aria-label="Pro plan lab">
                                  PRO
                                </span>
                              )}
                            </div>
                            <p className={styles.labDesc}>{lab.summary}</p>
                          </div>
                          {isProLocked && !lab.solved ? (
                            <div className={styles.statusStack}>
                              <span className={`${styles.statusPill} ${styles.statusPro}`}>
                                Pro plan required
                              </span>
                              <span className={styles.upgradeHint}>Upgrade to Pro →</span>
                            </div>
                          ) : (
                            <span
                              className={`${styles.statusPill} ${
                                lab.solved ? styles.statusSolved : styles.statusReady
                              }`}
                            >
                              {lab.solved ? 'Pwned' : lab.started ? 'In progress' : 'Try it!'}
                            </span>
                          )}
                        </Link>
                        <button
                          type="button"
                          className={`${styles.bookmarkBtn} ${saved ? styles.bookmarkSaved : ''}`}
                          aria-label={saved ? 'Remove bookmark' : 'Bookmark lab'}
                          aria-pressed={saved}
                          title={saved ? 'Remove bookmark' : 'Save for later'}
                          onClick={(e) => toggleBookmark(e, lab.id)}
                        >
                          {saved ? '★' : '☆'}
                        </button>
                      </div>
                    </li>
                  );
                }

                return (
                  <li key={lab.id}>
                    <div className={`${styles.labRow} ${styles.labRowUpcoming}`}>
                      <span className={`${styles.diffPill} ${diffClass}`}>
                        {DIFFICULTY_LABEL[lab.difficulty]}
                      </span>
                      <div className={styles.labBody}>
                        <strong className={styles.labTitle}>{lab.title}</strong>
                        <p className={styles.labDesc}>{lab.summary}</p>
                      </div>
                      <span className={`${styles.statusPill} ${styles.statusUpcoming}`}>
                        Roadmap
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </>
  );
}

export default function LabsPage() {
  return (
    <Suspense
      fallback={
        <section aria-busy="true" aria-label="Loading lab catalog">
          <div className="page-head">
            <PageTitle className="h-page" text="Labs" />
          </div>
          <Skeleton lines={8} />
        </section>
      }
    >
      <LabsCatalogInner />
    </Suspense>
  );
}
