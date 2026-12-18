'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import InlineError from '@/components/InlineError';
import Markdown from '@/components/Markdown';
import Skeleton from '@/components/Skeleton';
import { ApiError, fetchCommunityWriteups, submitCommunityWriteup } from '@/lib/api';
import { formatActionableError } from '@/lib/error-messages';
import type { CommunityWriteupItem } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import styles from './writeup.module.css';

interface WriteupResponse {
  labId: string;
  title: string;
  writeup: string;
}

function extractHeadings(md: string): string[] {
  return md
    .split(/\r?\n/)
    .map((line) => line.match(/^#{1,3}\s+(.+)$/)?.[1]?.trim() ?? '')
    .filter(Boolean);
}

/**
 * PAG-042 / HNT-041 / UXP-032 / UXP-033: Official Solution (L4) writeup reader
 * (strictly gated server-side) + optional community writeup submission.
 */
export default function LabWriteupPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, reload } = useApi<WriteupResponse>(`/labs/${id}/writeup`);

  const [community, setCommunity] = useState<CommunityWriteupItem[]>([]);
  const [showComposer, setShowComposer] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    void fetchCommunityWriteups(id)
      .then((res) => {
        const list = Array.isArray(res) ? res : (res.items ?? res.writeups ?? []);
        setCommunity(list);
      })
      .catch(() => {});
  }, [data, id]);

  async function handleCommunitySubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      const created = await submitCommunityWriteup(id, {
        title: title.trim(),
        content: content.trim(),
      });
      setCommunity((prev) => [created, ...prev]);
      setTitle('');
      setContent('');
      setShowComposer(false);
      setStatusMsg({
        kind: 'ok',
        text: 'Your writeup has been submitted for instructor moderation. Thank you for contributing.',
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
              {headings.map((h, i) => (
                <li key={i} className={styles.tocItem}>
                  {h}
                </li>
              ))}
            </ul>
          </nav>
        )}

        <article className={styles.readingSheet}>
          <div className={styles.readingProse}>
            <Markdown text={data.writeup} />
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

        {showComposer && (
          <form
            onSubmit={handleCommunitySubmit}
            style={{ marginTop: 16, display: 'grid', gap: 10 }}
          >
            <label htmlFor="cw-title" className="small muted">
              Writeup title (min 3 characters)
            </label>
            <input
              id="cw-title"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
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
              placeholder="Walk through your recon steps, root cause, exploit chain, and how to fix it in production…"
              minLength={40}
              maxLength={32768}
              required
            />
            <div className="row">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Submitting…' : 'Submit writeup'}
              </button>
            </div>
          </form>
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
