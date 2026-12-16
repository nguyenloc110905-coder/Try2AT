'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { DIFFICULTY_LABEL, type Difficulty, mergeTopicsWithLiveLabs } from '@/lib/topics';
import type { AnalyticsResponse, LabSummary } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import styles from './labs.module.css';

type StatusFilter = 'all' | 'live' | 'unsolved' | 'solved' | 'saved';

const DIFF_CLASS: Record<Difficulty, string> = {
  apprentice: styles.diffApprentice,
  practitioner: styles.diffPractitioner,
  expert: styles.diffExpert,
};

export default function LabsPage() {
  const router = useRouter();
  const { data, error, loading, reload } = useApi<LabSummary[]>('/labs');
  const analytics = useApi<AnalyticsResponse>('/me/analytics');
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState<'all' | Difficulty>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [localBookmarks, setLocalBookmarks] = useState<Set<string> | null>(null);

  const liveLabs = useMemo(() => data ?? [], [data]);
  const bookmarkedSet = useMemo(() => {
    if (localBookmarks) return localBookmarks;
    return new Set(analytics.data?.bookmarks ?? []);
  }, [analytics.data?.bookmarks, localBookmarks]);

  const allSections = useMemo(() => mergeTopicsWithLiveLabs(liveLabs), [liveLabs]);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allSections
      .map((sec) => {
        const topicMatches =
          !q ||
          sec.title.toLowerCase().includes(q) ||
          sec.standardRef.toLowerCase().includes(q) ||
          sec.summary.toLowerCase().includes(q);

        const labs = sec.labs.filter((lab) => {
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
  }, [allSections, bookmarkedSet, difficulty, query, statusFilter]);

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
    const pool = liveLabs.filter((l) => !l.solved);
    const candidates = pool.length > 0 ? pool : liveLabs;
    const pick = candidates[Math.floor(Math.random() * candidates.length)]!;
    router.push(`/labs/${pick.id}?mystery=1`);
  }

  if (loading)
    return (
      <p className="muted" role="status">
        Loading security topics and labs…
      </p>
    );
  if (error)
    return (
      <div className="notice err" role="alert">
        {error.message}{' '}
        <button className="link" onClick={reload}>
          Retry
        </button>
      </div>
    );

  const solvedCount = liveLabs.filter((l) => l.solved).length;
  const totalCatalogLabs = allSections.reduce((sum, s) => sum + s.labs.length, 0);
  const daily = analytics.data?.dailyFeaturedLab ?? null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="h-page">All labs</h1>
          <p className="muted">
            Solved {solvedCount}/{liveLabs.length} live labs · {allSections.length} topics ·{' '}
            {totalCatalogLabs} curriculum labs (OWASP Top 10, WSTG, API &amp; LLM 2026).
          </p>
        </div>
      </div>

      <div className={styles.featuredRow}>
        <section className={styles.mysteryCard} aria-labelledby="mystery-title">
          <div>
            <p className={styles.mysteryEyebrow}>Recon &amp; Analysis</p>
            <h2 id="mystery-title" className={styles.mysteryTitle}>
              Mystery lab challenge
            </h2>
            <p className={styles.mysteryDesc}>
              Solve a random live lab with its title, topic, and difficulty hidden until you submit
              the flag. Ideal for practicing unguided recon.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={launchMysteryLab}
            disabled={liveLabs.length === 0}
          >
            Launch mystery lab
          </button>
        </section>

        {daily && (
          <section className={styles.dailyCard} aria-labelledby="daily-title">
            <div>
              <p className={styles.mysteryEyebrow}>Daily Featured · {daily.difficulty}</p>
              <h2 id="daily-title" className={styles.mysteryTitle}>
                {daily.title}
              </h2>
              <p className={styles.mysteryDesc}>
                Today&apos;s highlighted scenario in <strong>{daily.topic}</strong>. Complete it to
                extend your daily research streak.
              </p>
            </div>
            <Link href={`/labs/${daily.id}`} className="btn btn-ghost">
              Open featured lab →
            </Link>
          </section>
        )}
      </div>

      <div className={styles.toolbar} role="search" aria-label="Filter labs">
        <input
          type="search"
          className={styles.searchInput}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search topics or labs (e.g. SQL injection, XSS, SSRF, JWT, MCP…)"
          aria-label="Search topics or labs"
        />

        <div className={styles.filterGroup} role="group" aria-label="Filter by difficulty">
          {(['all', 'apprentice', 'practitioner', 'expert'] as const).map((level) => (
            <button
              key={level}
              type="button"
              className={`${styles.filterBtn} ${difficulty === level ? styles.filterBtnActive : ''}`}
              onClick={() => setDifficulty(level)}
            >
              {level === 'all' ? 'All levels' : DIFFICULTY_LABEL[level]}
            </button>
          ))}
        </div>

        <div className={styles.filterGroup} role="group" aria-label="Filter by status">
          {(
            [
              ['all', 'All'],
              ['live', 'Live now'],
              ['unsolved', 'Unsolved'],
              ['solved', 'Solved'],
              ['saved', `Saved (${bookmarkedSet.size})`],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={`${styles.filterBtn} ${statusFilter === val ? styles.filterBtnActive : ''}`}
              onClick={() => setStatusFilter(val)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <nav className={styles.topicNav} aria-label="Jump to topic">
        {allSections.map((sec) => (
          <a key={sec.slug} href={`#${sec.slug}`} className={styles.topicChip}>
            {sec.liveCount > 0 && <span className={styles.liveDot} aria-label="Live lab ready" />}
            <span>{sec.title}</span>
          </a>
        ))}
      </nav>

      {filteredSections.length === 0 ? (
        <div className="notice">
          No labs match your current filter. Clear the search query or switch back to All levels.
        </div>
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
                <h2 id={`topic-${sec.slug}`} className={styles.topicTitle}>
                  {sec.title}
                </h2>
                <span className={styles.topicRef}>{sec.standardRef}</span>
              </div>
              <span className="muted small">
                {sec.liveCount > 0
                  ? `${sec.solvedCount}/${sec.liveCount} live solved`
                  : `${sec.labs.length} planned`}
              </span>
            </div>
            <p className={styles.topicSummary}>{sec.summary}</p>
            <ul className={styles.labList}>
              {sec.labs.map((lab) => {
                const diffClass = DIFF_CLASS[lab.difficulty];
                if (lab.live) {
                  const saved = bookmarkedSet.has(lab.id);
                  return (
                    <li key={lab.id}>
                      <div className={styles.labRowWrap}>
                        <Link href={`/labs/${lab.id}`} className={styles.labRow}>
                          <span className={`${styles.diffPill} ${diffClass}`}>
                            {DIFFICULTY_LABEL[lab.difficulty]}
                          </span>
                          <div className={styles.labBody}>
                            <strong className={styles.labTitle}>Lab: {lab.title}</strong>
                            <p className={styles.labDesc}>{lab.summary}</p>
                          </div>
                          <span
                            className={`${styles.statusPill} ${
                              lab.solved ? styles.statusSolved : styles.statusReady
                            }`}
                          >
                            {lab.solved ? 'Solved' : lab.started ? 'In progress' : 'Access lab'}
                          </span>
                        </Link>
                        <button
                          type="button"
                          className={`${styles.bookmarkBtn} ${saved ? styles.bookmarkSaved : ''}`}
                          aria-label={saved ? 'Remove bookmark' : 'Bookmark lab'}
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
                        <strong className={styles.labTitle}>Lab: {lab.title}</strong>
                        <p className={styles.labDesc}>{lab.summary}</p>
                      </div>
                      <span className={`${styles.statusPill} ${styles.statusUpcoming}`}>
                        Coming soon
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
