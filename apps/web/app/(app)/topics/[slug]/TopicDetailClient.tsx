'use client';

import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import TopicDiagram from '../../../../components/TopicDiagram';
import TopicQuiz from '../../../../components/TopicQuiz';
import type { AcademyCallout, AcademyTopicContent } from '../../../../lib/academy-types';
import {
  TOPIC_PROGRESS_EVENT,
  changeTopicProgress,
  hydrateTopicProgressFromBackend,
  readTopicProgress,
  type TopicProgressEntry,
} from '../../../../lib/topic-progress';
import type { Difficulty, LabSummary, Me } from '../../../../lib/types';
import { useApi } from '../../../../lib/use-api';
import styles from './topic-detail.module.css';

const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  apprentice: 'Spark',
  practitioner: 'Blade',
  expert: 'Phantom',
};

export interface AdjacentTopicLink {
  slug: string;
  title: string;
}

export interface TopicRoadmapLabItem {
  id: string;
  title: string;
  difficulty: Difficulty;
  summary: string;
}

export interface TopicLiveOverride {
  id: string;
  difficulty: Difficulty;
  titleEn?: string;
  summary?: string;
}

interface TopicDetailClientProps {
  slug: string;
  topic: AcademyTopicContent | null;
  adjacent: { prev: AdjacentTopicLink | null; next: AdjacentTopicLink | null };
  roadmapLabs: TopicRoadmapLabItem[];
  topicLiveOverrides: TopicLiveOverride[];
}

function renderCodeLines(code: string) {
  return code.split('\n').map((line, i) => (
    <span key={i} className={styles.codeLine}>
      <span className={styles.lineNum}>{i + 1}</span>
      <span>{line || ' '}</span>
    </span>
  ));
}

function calloutClass(variant: AcademyCallout['variant']): string {
  if (variant === 'warning') return `${styles.callout} ${styles.calloutWarning}`;
  if (variant === 'defense') return `${styles.callout} ${styles.calloutDefense}`;
  return `${styles.callout} ${styles.calloutInfo}`;
}

function difficultyClass(diff: Difficulty): string {
  if (diff === 'apprentice') return `${styles.diffPill} ${styles.diffApprentice}`;
  if (diff === 'practitioner') return `${styles.diffPill} ${styles.diffPractitioner}`;
  return `${styles.diffPill} ${styles.diffExpert}`;
}

export default function TopicDetailClient({
  slug,
  topic,
  adjacent,
  roadmapLabs,
  topicLiveOverrides,
}: TopicDetailClientProps) {
  const { data: rawLabs } = useApi<LabSummary[] | { labs?: LabSummary[] }>('/labs');
  const uid = useApi<Me>('/me', true).data?.id;
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const progressScope = uid ? JSON.stringify([uid, slug]) : null;
  const progressReady = progressScope !== null && loadedScope === progressScope;
  const [entry, setEntry] = useState<TopicProgressEntry>({ read: false });
  const [savingRead, setSavingRead] = useState(false);
  const [readSaveError, setReadSaveError] = useState(false);
  const [savingCheck, setSavingCheck] = useState(false);
  const [checkSaveError, setCheckSaveError] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [activeId, setActiveId] = useState('overview');
  const [diffMode, setDiffMode] = useState<'split' | 'vulnerable' | 'secure'>('split');

  useEffect(() => {
    if (!slug || !uid) return;
    let active = true;
    const sync = () => {
      const all = readTopicProgress(uid);
      setEntry(all[slug] ?? { read: false });
    };
    sync();
    void hydrateTopicProgressFromBackend(uid).then((topics) => {
      if (!active) return;
      setEntry(topics[slug] ?? { read: false });
      setLoadedScope(progressScope);
    });
    window.addEventListener(TOPIC_PROGRESS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      active = false;
      window.removeEventListener(TOPIC_PROGRESS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [progressScope, slug, uid]);

  const tocItems = useMemo(() => {
    if (!topic) return [];
    return [
      { id: 'overview', label: 'Overview' },
      ...topic.sections.map((s) => ({ id: s.id, label: s.heading })),
      { id: 'architecture-diagram', label: 'Architecture Diagram' },
      { id: 'code-diff', label: 'Vulnerable vs Secure Code' },
      { id: 'knowledge-check', label: 'Knowledge Check Quiz' },
      { id: 'defense-checklist', label: 'Defense Checklist' },
      { id: 'hands-on-labs', label: 'Practice Live Labs' },
    ];
  }, [topic]);

  useEffect(() => {
    if (!topic) return;
    const onScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / maxScroll) * 100)));
      setScrollPct(pct);

      let current = 'overview';
      for (const item of tocItems) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= 140) {
          current = item.id;
        }
      }
      setActiveId(current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [topic, tocItems]);

  const liveLabs = useMemo<LabSummary[]>(() => {
    if (!rawLabs) return [];
    if (Array.isArray(rawLabs)) return rawLabs;
    return Array.isArray(rawLabs.labs) ? rawLabs.labs : [];
  }, [rawLabs]);

  const topicLabs = useMemo(() => {
    const liveById = new Map<string, LabSummary>(liveLabs.map((l) => [l.id, l]));
    const usedIds = new Set<string>();

    const merged = roadmapLabs.map((item) => {
      const live = liveById.get(item.id);
      if (live) {
        usedIds.add(live.id);
        const diff = live.difficulty ?? item.difficulty;
        return {
          id: live.id,
          title: item.title,
          difficulty: diff,
          summary: item.summary,
          live: true,
          solved: live.solved,
          started: live.started,
        };
      }
      return {
        id: item.id,
        title: item.title,
        difficulty: item.difficulty,
        summary: item.summary,
        live: false,
        solved: false,
        started: false,
      };
    });

    for (const ov of topicLiveOverrides) {
      if (usedIds.has(ov.id)) continue;
      const live = liveById.get(ov.id);
      if (!live) continue;
      const diff = live.difficulty ?? ov.difficulty;
      merged.unshift({
        id: live.id,
        title: ov.titleEn ?? live.title,
        difficulty: diff,
        summary: ov.summary ?? 'Hands-on vulnerable application with an isolated per-user flag.',
        live: true,
        solved: live.solved,
        started: live.started,
      });
    }

    return merged;
  }, [liveLabs, roadmapLabs, topicLiveOverrides]);

  if (!topic) {
    return (
      <div className={styles.notFoundBox}>
        <PageTitle
          style={{ margin: '0 0 10px', fontSize: '1.45rem' }}
          text="Topic guide not found"
        />
        <p className="muted" style={{ margin: '0 0 20px' }}>
          The requested curriculum topic (<span className="mono">{slug || 'unknown'}</span>) does
          not exist in the 31-topic Academy catalog.
        </p>
        <Link href="/topics" className="btn btn-primary">
          ← Back to all 31 topics
        </Link>
      </div>
    );
  }

  const checklistDone = new Set<number>(entry.checklistDone ?? []);

  async function handleToggleRead() {
    if (!uid || !progressReady || savingRead) return;
    setSavingRead(true);
    setReadSaveError(false);
    try {
      const saved = await changeTopicProgress(uid, slug, { kind: 'read', read: !entry.read });
      setEntry((current) => ((current.revision ?? 0) > (saved.revision ?? 0) ? current : saved));
    } catch {
      setReadSaveError(true);
    } finally {
      setSavingRead(false);
    }
  }

  async function handleToggleCheck(index: number, checked: boolean) {
    if (!uid || !progressReady || savingCheck) return;
    setSavingCheck(true);
    setCheckSaveError(false);
    try {
      const saved = await changeTopicProgress(uid, slug, { kind: 'checklist', index, checked });
      setEntry((current) => ((current.revision ?? 0) > (saved.revision ?? 0) ? current : saved));
    } catch {
      setCheckSaveError(true);
    } finally {
      setSavingCheck(false);
    }
  }

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar} aria-label="Topic navigation and reading progress">
        <Link href="/topics" className={styles.backLink}>
          ← All 31 Topics
        </Link>

        <div className={styles.sideCard}>
          <span className={styles.sideLabel}>Reading Progress</span>
          <div className={styles.progressRow}>
            <span>Page scroll</span>
            <strong className="mono">{scrollPct}%</strong>
          </div>
          <div className={styles.progressBar} aria-hidden="true">
            <div className={styles.progressFill} style={{ width: `${scrollPct}%` }} />
          </div>
          <div className={styles.badgeStrip}>
            <span className={entry.read ? styles.miniDone : styles.miniPending}>
              {entry.read ? '✓ Guide done' : '○ Guide unread'}
            </span>
            <span className={entry.quizMastered ? styles.miniDone : styles.miniPending}>
              {entry.quizMastered ? '✓ Quiz mastered' : '○ Quiz pending'}
            </span>
          </div>
        </div>

        <nav className={styles.sideCard} aria-label="Table of contents">
          <span className={styles.sideLabel}>On this page</span>
          <ul className={styles.tocList}>
            {tocItems.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  className={`${styles.tocLink} ${activeId === item.id ? styles.tocLinkActive : ''}`}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className={styles.sideCard}>
          <span className={styles.sideLabel}>Curriculum Navigation</span>
          <div className={styles.sideNavPair}>
            {adjacent.prev && (
              <Link href={`/topics/${adjacent.prev.slug}`} className={styles.sideNavLink}>
                <span className={styles.sideNavDir}>← Previous topic</span>
                <span className={styles.sideNavTitle}>{adjacent.prev.title}</span>
              </Link>
            )}
            {adjacent.next && (
              <Link href={`/topics/${adjacent.next.slug}`} className={styles.sideNavLink}>
                <span className={styles.sideNavDir}>Next topic →</span>
                <span className={styles.sideNavTitle}>{adjacent.next.title}</span>
              </Link>
            )}
          </div>
        </div>
      </aside>

      <article className={styles.main}>
        <header id="overview" className={styles.heroCard}>
          <div className={styles.pills}>
            <span className={styles.trackBadge}>{topic.category}</span>
            <span className={styles.refBadge}>{topic.owaspRef}</span>
            {topic.cweIds.map((cwe) => (
              <span key={cwe} className={styles.cweBadge}>
                {cwe}
              </span>
            ))}
            <span className={styles.readBadge}>~{topic.estimatedReadMinutes} min read</span>
          </div>

          <div className={styles.heroHeaderRow}>
            <div>
              <PageTitle className={styles.h1} text={topic.title} />
              <p className={styles.lead}>{topic.summary}</p>
            </div>
            <button
              type="button"
              onClick={handleToggleRead}
              className={`${styles.completeBtn} ${entry.read ? styles.completeBtnDone : ''}`}
              aria-pressed={entry.read}
              aria-busy={savingRead}
              disabled={!progressReady || savingRead}
            >
              {savingRead
                ? 'Saving completion…'
                : entry.read
                  ? '✓ Guide Completed'
                  : 'Mark Guide Completed'}
            </button>
          </div>
          {readSaveError && (
            <p className="form-err" role="alert">
              Could not save your completion status. Select the button again to retry.
            </p>
          )}

          <div className={styles.takeawaysBox}>
            <h2 className={styles.takeawaysTitle}>Key Engineering Takeaways</h2>
            <ul className={styles.takeawaysList}>
              {topic.keyTakeaways.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        </header>

        {topic.sections.map((sec) => (
          <section key={sec.id} id={sec.id} className={styles.sectionBlock}>
            <h2 className={styles.sectionHeading}>{sec.heading}</h2>
            {sec.bodyParagraphs.map((paragraph, pIdx) => (
              <p key={pIdx} className={styles.prose}>
                {paragraph}
              </p>
            ))}
            {sec.callout && (
              <div className={calloutClass(sec.callout.variant)}>
                <p className={styles.calloutTitle}>{sec.callout.title}</p>
                <p className={styles.calloutText}>{sec.callout.text}</p>
              </div>
            )}
          </section>
        ))}

        <section id="architecture-diagram" className={styles.sectionBlock}>
          <h2 className={styles.sectionHeading}>Trust Boundary &amp; Architecture Diagram</h2>
          <TopicDiagram
            diagramType={topic.diagramType}
            topicTitle={topic.title}
            caption={topic.diagramCaption}
          />
        </section>

        <section id="code-diff" className={styles.sectionBlock}>
          <h2 className={styles.sectionHeading}>Vulnerable vs Secure Implementation</h2>
          <div className={styles.diffCard}>
            <div className={styles.diffToolbar}>
              <div className={styles.diffTitleGroup}>
                <strong style={{ fontSize: '0.92rem' }}>{topic.codeDiff.title}</strong>
                <span className={styles.langBadge}>{topic.codeDiff.language}</span>
              </div>
              <div className={styles.viewToggle} role="group" aria-label="Code comparison view">
                <button
                  type="button"
                  className={`${styles.toggleBtn} ${diffMode === 'split' ? styles.toggleBtnActive : ''}`}
                  onClick={() => setDiffMode('split')}
                >
                  Side-by-Side
                </button>
                <button
                  type="button"
                  className={`${styles.toggleBtn} ${diffMode === 'vulnerable' ? styles.toggleBtnActive : ''}`}
                  onClick={() => setDiffMode('vulnerable')}
                >
                  Anti-Pattern
                </button>
                <button
                  type="button"
                  className={`${styles.toggleBtn} ${diffMode === 'secure' ? styles.toggleBtnActive : ''}`}
                  onClick={() => setDiffMode('secure')}
                >
                  Secure Fix
                </button>
              </div>
            </div>

            <div className={diffMode === 'split' ? styles.diffGrid : styles.diffSingle}>
              {(diffMode === 'split' || diffMode === 'vulnerable') && (
                <div className={styles.diffPane}>
                  <div className={styles.paneHeadVuln}>✕ {topic.codeDiff.vulnerableLabel}</div>
                  <pre className={styles.codePre}>
                    <code>{renderCodeLines(topic.codeDiff.vulnerableCode)}</code>
                  </pre>
                </div>
              )}
              {(diffMode === 'split' || diffMode === 'secure') && (
                <div className={styles.diffPane}>
                  <div className={styles.paneHeadSecure}>✓ {topic.codeDiff.secureLabel}</div>
                  <pre className={styles.codePre}>
                    <code>{renderCodeLines(topic.codeDiff.secureCode)}</code>
                  </pre>
                </div>
              )}
            </div>

            <div className={styles.diffExplain}>
              <strong style={{ color: 'var(--accent)' }}>Why the secure fix works: </strong>
              {topic.codeDiff.explanation}
            </div>
          </div>
        </section>

        <section id="knowledge-check" className={styles.sectionBlock}>
          <h2 className={styles.sectionHeading}>Knowledge Check Quiz</h2>
          <TopicQuiz
            slug={topic.slug}
            uid={progressReady ? uid : undefined}
            questions={topic.quiz}
            previouslyMastered={Boolean(entry.quizMastered)}
            onResultSaved={(saved) => {
              setEntry((current) =>
                (current.revision ?? 0) > (saved.revision ?? 0) ? current : saved,
              );
            }}
          />
        </section>

        <section id="defense-checklist" className={styles.sectionBlock}>
          <h2 className={styles.sectionHeading}>Actionable Code-Review Defense Checklist</h2>
          <div className={styles.checklistCard}>
            <div className={styles.checklistHeader}>
              <span className="muted small">
                Verify each invariant during design reviews and pull requests.
              </span>
              <span className="mono small" style={{ color: 'var(--accent)', fontWeight: 700 }}>
                {checklistDone.size} / {topic.defenseChecklist.length} verified
              </span>
            </div>
            {topic.defenseChecklist.map((item, idx) => {
              const checked = checklistDone.has(idx);
              return (
                <label
                  key={idx}
                  className={`${styles.checklistItem} ${checked ? styles.checklistItemDone : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!progressReady || savingCheck}
                    onChange={(event) => void handleToggleCheck(idx, event.target.checked)}
                    className={styles.checklistCheckbox}
                  />
                  <span>{item}</span>
                </label>
              );
            })}
            {checkSaveError && (
              <p className="form-err" role="alert">
                Could not save the checklist. Select the item again to retry.
              </p>
            )}
          </div>
        </section>

        <section id="hands-on-labs" className={styles.sectionBlock}>
          <h2 className={styles.sectionHeading}>Practice Live Labs · {topic.title}</h2>
          <div className={styles.labsList}>
            {topicLabs.map((lab) => (
              <div key={lab.id} className={styles.labCard}>
                <div className={styles.labInfo}>
                  <div className={styles.labBadges}>
                    <span className={difficultyClass(lab.difficulty)}>
                      {DIFFICULTY_LABEL[lab.difficulty]}
                    </span>
                    {lab.live ? (
                      <span className={styles.livePill}>LIVE LAB</span>
                    ) : (
                      <span className={styles.roadmapPill}>Curriculum Roadmap</span>
                    )}
                    {lab.solved && <span className={styles.solvedPill}>✓ Solved</span>}
                    {!lab.solved && lab.started && (
                      <span className={styles.roadmapPill}>In Progress</span>
                    )}
                  </div>
                  <h3 className={styles.labTitle}>{lab.title}</h3>
                  <p className={styles.labSummary}>{lab.summary}</p>
                </div>

                {lab.live && (
                  <div className={styles.labActions}>
                    <Link href={`/labs/${lab.id}/workspace`} className={styles.launchLabBtn}>
                      Launch Lab →
                    </Link>
                    <Link href={`/labs/${lab.id}`} className="btn btn-ghost">
                      Lab Details
                    </Link>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <nav className={styles.bottomPager} aria-label="Adjacent topics">
          {adjacent.prev ? (
            <Link href={`/topics/${adjacent.prev.slug}`} className={styles.pagerCard}>
              <span className={styles.sideNavDir}>← Previous guide</span>
              <strong>{adjacent.prev.title}</strong>
            </Link>
          ) : (
            <div />
          )}
          {adjacent.next ? (
            <Link
              href={`/topics/${adjacent.next.slug}`}
              className={`${styles.pagerCard} ${styles.pagerCardRight}`}
            >
              <span className={styles.sideNavDir}>Next guide →</span>
              <strong>{adjacent.next.title}</strong>
            </Link>
          ) : (
            <div />
          )}
        </nav>
      </article>
    </div>
  );
}
