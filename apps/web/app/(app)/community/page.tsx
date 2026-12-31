'use client';

import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import InlineError from '../../../components/InlineError';
import Modal from '../../../components/Modal';
import Skeleton from '../../../components/Skeleton';
import {
  ApiError,
  buildCommunityWriteupsPath,
  publishCommunityHubWriteup,
  toggleCommunityWriteupUpvote,
} from '../../../lib/api';
import type {
  CommunityHubWriteup,
  CommunityHubWriteupsResponse,
  Difficulty,
  LabSummary,
} from '../../../lib/types';
import { useApi } from '../../../lib/use-api';
import { formatDifficulty } from '../../../lib/format';
import styles from './community.module.css';

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function diffClass(diff: Difficulty): string {
  if (diff === 'expert') return styles.diffExpert;
  if (diff === 'practitioner') return styles.diffPractitioner;
  return styles.diffApprentice;
}

function WriteupBodyRenderer({ body }: { body: string }) {
  const lines = body.split(/\r?\n/);
  return (
    <div className={styles.bodyReader}>
      {lines.map((raw, idx) => {
        const line = raw.trim();
        if (!line) return null;
        if (line.startsWith('## ') || line.startsWith('### ')) {
          return (
            <h4 key={idx} className={styles.bodyHeading}>
              {line.replace(/^#{2,3}\s+/, '')}
            </h4>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={idx} className={styles.bodyListItem}>
              • {line.slice(2)}
            </div>
          );
        }
        return (
          <p key={idx} className={styles.bodyPara}>
            {line}
          </p>
        );
      })}
    </div>
  );
}

export default function CommunityPage() {
  const [labFilter, setLabFilter] = useState('');
  const [sort, setSort] = useState<'top' | 'newest'>('top');
  const [search, setSearch] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [upvoteOverrides, setUpvoteOverrides] = useState<
    Record<string, { upvoted: boolean; upvoteCount: number }>
  >({});
  const [votingId, setVotingId] = useState<string | null>(null);
  const [voteErrors, setVoteErrors] = useState<Record<string, boolean>>({});

  const [publishOpen, setPublishOpen] = useState(false);
  const [selectedLabId, setSelectedLabId] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const queryPath = buildCommunityWriteupsPath({
    labId: labFilter || undefined,
    sort,
    q: search.trim() || undefined,
  });

  const { data, loading, error, reload } = useApi<CommunityHubWriteupsResponse>(queryPath);
  const { data: labsRaw } = useApi<LabSummary[] | { items?: LabSummary[] }>('/labs');

  const liveLabs = useMemo<LabSummary[]>(() => {
    if (!labsRaw) return [];
    return Array.isArray(labsRaw) ? labsRaw : (labsRaw.items ?? []);
  }, [labsRaw]);

  const solvedLabs = useMemo(() => {
    const solvedSet = new Set(data?.solvedLabIds ?? []);
    return liveLabs.filter((l) => l.solved || solvedSet.has(l.id));
  }, [liveLabs, data?.solvedLabIds]);

  const items: CommunityHubWriteup[] = useMemo(() => {
    return (data?.items ?? []).map((item) => {
      const ov = upvoteOverrides[item.id];
      return ov ? { ...item, upvoted: ov.upvoted, upvoteCount: ov.upvoteCount } : item;
    });
  }, [data?.items, upvoteOverrides]);

  const unlockedCount = useMemo(() => items.filter((i) => !i.locked).length, [items]);

  function openPublishModal() {
    setFormError(null);
    if (!selectedLabId && solvedLabs.length > 0) {
      setSelectedLabId(solvedLabs[0].id);
    }
    setPublishOpen(true);
  }

  async function handleToggleUpvote(item: CommunityHubWriteup) {
    if (votingId) return;
    setVotingId(item.id);
    setVoteErrors((current) => ({ ...current, [item.id]: false }));
    try {
      const res = await toggleCommunityWriteupUpvote(item.id);
      setUpvoteOverrides((prev) => ({
        ...prev,
        [item.id]: { upvoted: res.upvoted, upvoteCount: res.upvoteCount },
      }));
    } catch {
      setVoteErrors((current) => ({ ...current, [item.id]: true }));
    } finally {
      setVotingId(null);
    }
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!selectedLabId) {
      setFormError('Select a lab you have solved before publishing.');
      return;
    }
    if (title.trim().length < 8 || title.trim().length > 120) {
      setFormError('Title must be between 8 and 120 characters.');
      return;
    }
    if (body.trim().length < 120 || body.trim().length > 12_000) {
      setFormError('Methodology body must be between 120 and 12,000 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await publishCommunityHubWriteup({
        labId: selectedLabId,
        title: title.trim(),
        summary: summary.trim() || undefined,
        body: body.trim(),
      });
      setPublishOpen(false);
      setTitle('');
      setSummary('');
      setBody('');
      setExpandedIds((prev) => ({ ...prev, [created.id]: true }));
      setSuccessNotice(
        created.flagsScrubbed
          ? 'Writeup published! Accidental flag tokens were automatically redacted.'
          : 'Writeup published to the Community Hub!',
      );
      await reload();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to publish writeup.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section aria-labelledby="community-title">
      <div className={styles.header}>
        <div>
          <p className="eyebrow">Peer Methodology &amp; Remediation Hub</p>
          <PageTitle id="community-title" className="h-page" text="Community Writeups" />
          <p className="muted" style={{ margin: '0.35rem 0 0', maxWidth: 680 }}>
            Explore peer security methodology writeups and defensive engineering notes. Anti-spoiler
            gating automatically locks writeups until you solve the corresponding live lab.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openPublishModal}>
          + Publish Methodology Writeup
        </button>
      </div>

      {successNotice && (
        <div className="notice ok" role="status" style={{ marginBottom: '1rem' }}>
          {successNotice}
        </div>
      )}

      <div className={styles.statsStrip}>
        <div className={styles.statBox}>
          <div className={styles.statLabel}>Published Writeups</div>
          <div className={styles.statValue}>{data?.total ?? 0}</div>
        </div>
        <div className={styles.statBox}>
          <div className={styles.statLabel}>Unlocked For You</div>
          <div className={styles.statValue} style={{ color: 'var(--accent)' }}>
            {unlockedCount} / {items.length}
          </div>
        </div>
        <div className={styles.statBox}>
          <div className={styles.statLabel}>Your Solved Labs</div>
          <div className={styles.statValue}>{solvedLabs.length}</div>
        </div>
      </div>

      <div className={styles.toolbar}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Search writeups, labs, or authors…"
          aria-label="Search community writeups"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={styles.select}
          aria-label="Filter writeups by live lab"
          value={labFilter}
          onChange={(e) => setLabFilter(e.target.value)}
        >
          <option value="">All live labs</option>
          {liveLabs.map((lab) => (
            <option key={lab.id} value={lab.id}>
              {lab.solved ? '✓ ' : ''}
              {lab.title}
            </option>
          ))}
        </select>
        <div className={styles.sortGroup} role="group" aria-label="Sort writeups">
          <button
            type="button"
            className={`${styles.sortBtn} ${sort === 'top' ? styles.sortBtnActive : ''}`}
            onClick={() => setSort('top')}
          >
            Most Interest
          </button>
          <button
            type="button"
            className={`${styles.sortBtn} ${sort === 'newest' ? styles.sortBtnActive : ''}`}
            onClick={() => setSort('newest')}
          >
            Newest
          </button>
        </div>
      </div>

      <p className="muted small">
        The arrow shows interest in a writeup, including before it is unlocked; it is not a quality
        rating.
      </p>

      {loading && !data ? (
        <Skeleton lines={8} />
      ) : error ? (
        <InlineError message={error.message} />
      ) : items.length === 0 ? (
        <div className="panel" style={{ textAlign: 'center', padding: '2rem 1.25rem' }}>
          <h2 className="h-panel" style={{ marginTop: 0 }}>
            No writeups match your current filter
          </h2>
          <p className="muted small">
            Try clearing your search or lab filter, or publish the first methodology guide for a lab
            you have solved.
          </p>
        </div>
      ) : (
        <div className={styles.list}>
          {items.map((item) => {
            const expanded = Boolean(expandedIds[item.id]);
            const voteErrorId = voteErrors[item.id] ? `vote-error-${item.id}` : undefined;
            return (
              <article key={item.id} className={styles.card}>
                <div className={styles.upvoteCol}>
                  <button
                    type="button"
                    className={`${styles.upvoteBtn} ${item.upvoted ? styles.upvoteBtnActive : ''}`}
                    aria-pressed={item.upvoted}
                    aria-label={`${item.upvoted ? 'Remove interest from' : 'Show interest in'} writeup (${item.upvoteCount})`}
                    title="Show interest in this writeup, even before unlocking it"
                    aria-describedby={voteErrorId}
                    aria-busy={votingId === item.id}
                    disabled={votingId !== null}
                    onClick={() => void handleToggleUpvote(item)}
                  >
                    <span aria-hidden="true">▲</span>
                    <span>{item.upvoteCount}</span>
                  </button>
                </div>

                <div className={styles.cardMain}>
                  <div className={styles.metaRow}>
                    <Link href={`/labs/${item.labId}`} className={styles.labPill}>
                      {item.labTitle}
                    </Link>
                    <span className={`${styles.diffBadge} ${diffClass(item.difficulty)}`}>
                      {formatDifficulty(item.difficulty)}
                    </span>
                    <span className="muted small">{item.topicTitle}</span>
                    <span className="muted small">· {item.readingTimeMin} min read</span>
                  </div>

                  <h2 className={styles.cardTitle}>{item.title}</h2>
                  {voteErrorId && (
                    <p id={voteErrorId} className="form-err small" role="alert">
                      Could not save your vote. Select the vote button to try again.
                    </p>
                  )}

                  <div className={styles.authorRow}>
                    <span>
                      By{' '}
                      {item.authorHandle ? (
                        <Link
                          href={`/u/${encodeURIComponent(item.authorHandle)}`}
                          className={styles.authorLink}
                        >
                          {item.authorName} (@{item.authorHandle})
                        </Link>
                      ) : (
                        <strong>{item.authorName}</strong>
                      )}
                    </span>
                    <span>· {formatDate(item.createdAt)}</span>
                  </div>

                  {item.locked ? (
                    <div className={styles.lockedBox}>
                      <div className={styles.lockedText}>
                        <span className={styles.lockedBadge}>🔒 Anti-Spoiler Protected</span>
                        <span className="muted small">
                          {item.lockReason ?? 'Solve this lab first to unlock community writeups.'}
                        </span>
                      </div>
                      <Link href={`/labs/${item.labId}`} className="btn btn-primary btn-sm">
                        Solve {item.labTitle} to unlock writeup →
                      </Link>
                    </div>
                  ) : (
                    <>
                      {item.summary && <p className={styles.summary}>{item.summary}</p>}
                      <div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            setExpandedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                          }
                        >
                          {expanded ? 'Hide methodology writeup ▲' : 'Read full methodology ▼'}
                        </button>
                      </div>
                      {expanded && item.body && <WriteupBodyRenderer body={item.body} />}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={publishOpen}
        title="Publish Methodology Writeup"
        onClose={() => setPublishOpen(false)}
      >
        {solvedLabs.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <p className="muted small" style={{ margin: 0 }}>
              To preserve high-signal community discussions and prevent guesswork spoilers, you can
              only publish writeups for live labs you have already solved.
            </p>
            <Link href="/labs" className="btn btn-primary" onClick={() => setPublishOpen(false)}>
              Browse Live Labs →
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void handlePublish(e)}>
            {formError && (
              <div className="notice err" role="alert" style={{ marginBottom: '0.85rem' }}>
                {formError}
              </div>
            )}

            <div className={styles.formGroup}>
              <label htmlFor="cw-lab" className={styles.formLabel}>
                <span>Solved Lab</span>
                <span className="muted">{solvedLabs.length} eligible</span>
              </label>
              <select
                id="cw-lab"
                className={styles.select}
                style={{ width: '100%' }}
                value={selectedLabId}
                onChange={(e) => setSelectedLabId(e.target.value)}
                required
              >
                {solvedLabs.map((lab) => (
                  <option key={lab.id} value={lab.id}>
                    ✓ {lab.title} ({lab.id})
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="cw-title" className={styles.formLabel}>
                <span>Writeup Title</span>
                <span className="muted">{title.trim().length}/120</span>
              </label>
              <input
                id="cw-title"
                type="text"
                className={styles.searchInput}
                placeholder="e.g., Auditing Ownership Checks in Customer Order Routes"
                minLength={8}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="cw-summary" className={styles.formLabel}>
                <span>Short Summary (optional)</span>
                <span className="muted">{summary.trim().length}/300</span>
              </label>
              <input
                id="cw-summary"
                type="text"
                className={styles.searchInput}
                placeholder="One-sentence takeaway covering root cause and fix"
                maxLength={300}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="cw-body" className={styles.formLabel}>
                <span>Methodology &amp; Remediation Notes</span>
                <span className="muted">{body.trim().length}/12000 (min 120)</span>
              </label>
              <textarea
                id="cw-body"
                className={styles.textarea}
                placeholder="Explain your analysis steps, root cause, and remediation checklist. Any raw flag tokens are automatically stripped on publish."
                minLength={120}
                maxLength={12000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
              />
            </div>

            <div className="row" style={{ justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button type="button" className="btn btn-ghost" onClick={() => setPublishOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Publishing…' : 'Publish Writeup'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
