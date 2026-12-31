'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import InlineError from '@/components/InlineError';
import Markdown from '@/components/Markdown';
import Skeleton from '@/components/Skeleton';
import { ApiError, fetchCommunityWriteups, submitCommunityWriteup } from '@/lib/api';
import { formatActionableError } from '@/lib/error-messages';
import type { CommunityWriteupItem, Me } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { useLabDraft } from '@/lib/use-lab-draft';
import { parseMarkdownBlocks, type InlineToken } from '@/lib/markdown';
import styles from './writeup.module.css';

interface WriteupResponse {
  labId: string;
  title: string;
  writeup: string;
}

function inlineText(tokens: InlineToken[]): string {
  return tokens
    .map((token) => {
      if (token.type === 'text' || token.type === 'code') return token.value;
      if (token.type === 'link') return token.label;
      return inlineText(token.children);
    })
    .join('');
}

function extractHeadings(md: string): { id: string; title: string }[] {
  return parseMarkdownBlocks(md).flatMap((block, index) =>
    block.type === 'heading'
      ? [{ id: `writeup-heading-${index}`, title: inlineText(block.children) }]
      : [],
  );
}

/**
 * PAG-042 / HNT-041 / UXP-032 / UXP-033: Official Solution (L4) writeup reader
 * (strictly gated server-side) + optional community writeup submission.
 */
export default function LabWriteupPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, reload } = useApi<WriteupResponse>(`/labs/${id}/writeup`);
  const { data: me } = useApi<Me>('/me', true);

  const [community, setCommunity] = useState<CommunityWriteupItem[]>([]);
  const [communityLoad, setCommunityLoad] = useState<'loading' | 'ready' | 'error'>('loading');
  const [communityRetry, setCommunityRetry] = useState(0);
  const [showComposer, setShowComposer] = useState(false);
  const [
    title,
    setTitle,
    titleReady,
    titleStorageError,
    titleConflict,
    resolveTitleConflict,
    titleResolving,
    titleCoordinationError,
  ] = useLabDraft('writeup-title', me?.id, id);
  const [
    content,
    setContent,
    contentReady,
    contentStorageError,
    contentConflict,
    resolveContentConflict,
    contentResolving,
    contentCoordinationError,
  ] = useLabDraft('writeup-content', me?.id, id);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setCommunity([]);
  }, [id]);

  useEffect(() => {
    if (!data) return;
    let active = true;
    setCommunityLoad('loading');
    void fetchCommunityWriteups(id)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : (res.items ?? res.writeups ?? []);
        setCommunity(list);
        setCommunityLoad('ready');
      })
      .catch(() => {
        if (active) setCommunityLoad('error');
      });
    return () => {
      active = false;
    };
  }, [data, id, communityRetry]);

  async function handleCommunitySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (titleConflict || contentConflict || titleResolving || contentResolving) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const created = await submitCommunityWriteup(id, {
        title: title.trim(),
        content: content.trim(),
      });
      setCommunity((prev) => [created, ...prev]);
      setShowComposer(false);
      setStatusMsg({
        kind: 'ok',
        text: 'Your writeup was submitted for instructor moderation. Your draft is still in the editor; clear or revise it before submitting another writeup.',
      });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: (err as ApiError).message || 'Unable to submit writeup.',
      });
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <section aria-busy="true" aria-label="Loading writeup">
        <Skeleton lines={6} />
      </section>
    );
  }

  if (error) {
    const actionable = formatActionableError({
      status: error.status,
      code: error.code,
      message: error.message,
      traceId: error.traceId,
    });
    return (
      <section aria-labelledby="wu-title">
        <div className="page-head">
          <h1 id="wu-title" className="h-page">
            Writeup: <code>{id}</code>
          </h1>
          <Link href={`/labs/${id}`} className="btn btn-secondary">
            ← Back to lab
          </Link>
        </div>
        <InlineError message={actionable.what} actionable={actionable} onRetry={reload} />
      </section>
    );
  }
  if (!data) return null;

  const headings = extractHeadings(data.writeup);

  return (
    <section aria-labelledby="wu-title" className="stack">
      <div className="page-head">
        <div>
          <p className="crumb">
            <Link href="/labs">All labs</Link> /{' '}
            <Link href={`/labs/${id}`}>{data.title || id}</Link> / Writeup
          </p>
          <h1 id="wu-title" className="h-page">
            Official Writeup: {data.title || <code>{id}</code>}
          </h1>
        </div>
        <Link href={`/labs/${id}`} className="btn btn-secondary">
          ← Back to lab
        </Link>
      </div>

      <div className={headings.length >= 2 ? styles.layout : styles.layoutSingle}>
        {headings.length >= 2 && (
          <nav aria-label="Writeup table of contents" className={styles.tocCard}>
            <span className={styles.tocLabel}>On this page</span>
            <ul className={styles.tocList}>
              {headings.map((h) => (
                <li key={h.id} className={styles.tocItem}>
                  <a href={`#${h.id}`}>{h.title}</a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <article className={styles.readingSheet}>
          <div className={styles.readingProse}>
            <Markdown text={data.writeup} headingIdPrefix="writeup-heading" />
          </div>
        </article>
      </div>

      {/* UXP-033: Optional invitation to share learner writeup */}
      <section className="panel" aria-labelledby="community-wu-heading">
        <div className="row between" style={{ marginTop: 0 }}>
          <div>
            <h2 id="community-wu-heading" className="h-panel" style={{ marginBottom: 4 }}>
              Community writeups (optional)
            </h2>
            <p className="muted small" style={{ margin: 0 }}>
              Explaining a vulnerability in your own words deepens retention. Sharing is completely
              optional and moderated before appearing to other solved learners.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setShowComposer((v) => !v)}
          >
            {showComposer ? 'Close editor' : 'Write your own writeup'}
          </button>
        </div>

        {statusMsg && (
          <p
            className={statusMsg.kind === 'ok' ? 'form-ok' : 'form-err'}
            role="status"
            aria-live="polite"
          >
            {statusMsg.text}
          </p>
        )}

        {(titleStorageError || contentStorageError) && (
          <p className="form-err" role="alert">
            This browser could not save your draft locally. Copy your work before leaving this page.
          </p>
        )}
        {(titleCoordinationError || contentCoordinationError) && (
          <p className="form-err" role="alert">
            This browser could not coordinate draft edits between tabs. Use one tab to avoid
            overwriting changes.
          </p>
        )}

        {showComposer && (
          <form
            onSubmit={handleCommunitySubmit}
            style={{ marginTop: 16, display: 'grid', gap: 10 }}
          >
            {(
              [
                {
                  name: 'Title',
                  conflict: titleConflict,
                  resolve: resolveTitleConflict,
                  resolving: titleResolving,
                },
                {
                  name: 'Content',
                  conflict: contentConflict,
                  resolve: resolveContentConflict,
                  resolving: contentResolving,
                },
              ] as const
            ).map(
              ({ name, conflict, resolve, resolving }) =>
                conflict && (
                  <div key={name} role="alert" className="notice err">
                    <p>
                      {name} was changed in another tab. Choose which draft to keep
                      {name === 'Content' ? ', or keep both' : ''} before submitting.
                    </p>
                    <p>
                      <strong>Other tab:</strong>
                    </p>
                    <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                      {conflict.other || '(empty)'}
                    </pre>
                    <p>
                      <strong>Your draft:</strong>
                    </p>
                    <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                      {conflict.mine || '(empty)'}
                    </pre>
                    <div className="row">
                      {name === 'Content' && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={resolving}
                          onClick={() => void resolve('combine')}
                        >
                          Keep both drafts
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={resolving}
                        onClick={() => void resolve('mine')}
                      >
                        Use my draft
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={resolving}
                        onClick={() => void resolve('other')}
                      >
                        Use other draft
                      </button>
                    </div>
                  </div>
                ),
            )}
            <label htmlFor="cw-title" className="small muted">
              Writeup title (min 3 characters)
            </label>
            <input
              id="cw-title"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={!titleReady || busy}
              placeholder="e.g. How I spotted the missing ownership check in MiniMart"
              minLength={3}
              maxLength={160}
              required
            />
            <label htmlFor="cw-body" className="small muted">
              Analysis &amp; remediation (min 40 characters)
            </label>
            <textarea
              id="cw-body"
              className="input"
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              disabled={!contentReady || busy}
              placeholder="Walk through your recon steps, root cause, exploit chain, and how to fix it in production…"
              minLength={40}
              maxLength={32768}
              required
            />
            <div className="row">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={
                  busy ||
                  !titleReady ||
                  !contentReady ||
                  Boolean(titleConflict || contentConflict) ||
                  titleResolving ||
                  contentResolving
                }
              >
                {busy ? 'Submitting…' : 'Submit writeup'}
              </button>
            </div>
          </form>
        )}

        {communityLoad === 'loading' && <p role="status">Loading community writeups…</p>}
        {communityLoad === 'error' && (
          <div role="alert" style={{ marginTop: 16 }}>
            <p>Could not load community writeups. Please try again.</p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCommunityRetry((n) => n + 1)}
            >
              Retry loading community writeups
            </button>
          </div>
        )}
        {communityLoad === 'ready' && community.length === 0 && (
          <p className="muted small">No community writeups yet.</p>
        )}
        {community.length > 0 && (
          <ul className="hints" style={{ marginTop: 16 }}>
            {community.map((item) => (
              <li key={item.id} className="hint">
                <div className="row between" style={{ marginTop: 0, marginBottom: 6 }}>
                  <strong>{item.title}</strong>
                  <span className="pill">{item.status}</span>
                </div>
                <Markdown text={item.content} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
