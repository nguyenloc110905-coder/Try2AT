'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { useState } from 'react';
import { ApiError, api } from '@/lib/api';
import type { EventRow, Me, Review, SubmissionRow } from '@/lib/types';
import { useApi } from '@/lib/use-api';

const when = (ts: number) => new Date(ts).toLocaleString('en-US');
const EVT: Record<EventRow['type'], string> = {
  login: 'Sign in',
  launch: 'Lab launch',
  solve: 'Lab solved',
};

const STATUS_LABEL: Record<NonNullable<Review['status']>, string> = {
  pending: 'Needs review',
  reviewed: 'Reviewed',
  dismissed: 'Dismissed (valid)',
  confirmed: 'Confirmed for follow-up',
};

export default function StaffPage() {
  const me = useApi<Me>('/me');
  const isStaff = me.data?.role === 'staff';
  const reviews = useApi<Review[]>(isStaff ? '/staff/reviews' : null);
  const subs = useApi<SubmissionRow[]>(isStaff ? '/staff/submissions' : null);
  const events = useApi<EventRow[]>(isStaff ? '/staff/events' : null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [actionErr, setActionErr] = useState('');

  if (me.loading) {
    return (
      <p className="muted" role="status">
        Loading…
      </p>
    );
  }
  if (!isStaff) {
    notFound();
  }

  async function resolveReview(reviewId: string, status: 'reviewed' | 'dismissed' | 'confirmed') {
    setBusyId(reviewId);
    setActionErr('');
    try {
      await api(`/staff/reviews/${encodeURIComponent(reviewId)}/resolve`, {
        method: 'POST',
        body: {
          status,
          resolutionNote: noteById[reviewId]?.trim() || undefined,
        },
      });
      await reviews.reload();
    } catch (e) {
      setActionErr((e as ApiError).message);
    } finally {
      setBusyId(null);
    }
  }

  if (reviews.loading)
    return (
      <p className="muted" role="status">
        Loading…
      </p>
    );
  if (reviews.error)
    return (
      <div className="notice err" role="alert">
        {reviews.error.status === 403
          ? 'This page is restricted to academy instructors.'
          : reviews.error.message}
      </div>
    );
  const rows = reviews.data ?? [];

  return (
    <>
      <div className="page-head">
        <PageTitle className="h-page" text="Instructor Review Panel" />
        <Link href="/admin/suspicious" className="btn btn-secondary">
          Open Command Center →
        </Link>
      </div>

      <section className="chap" aria-labelledby="hc">
        <h2 id="hc" className="h-chap">
          Review Queue
        </h2>
        <p className="muted lead-sm">
          Technical integrity signals flagged for instructor verification (for example,
          cross-account flag matches or unusual solve velocity). The platform never applies
          automatic penalties — pair programming or shared workstations can produce similar signals.
          Follow up directly before drawing conclusions.
        </p>
        {actionErr && (
          <div className="notice err" role="alert">
            {actionErr}
          </div>
        )}
        {rows.length === 0 ? (
          <div className="notice">No items currently require review.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Lab</th>
                  <th scope="col">Submitter</th>
                  <th scope="col">Signal</th>
                  <th scope="col">Related</th>
                  <th scope="col">Status</th>
                  <th scope="col">Resolution</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const status = r.status ?? 'pending';
                  const rowId = r.id ?? String(i);
                  return (
                    <tr key={rowId}>
                      <td>{when(r.ts)}</td>
                      <td className="mono">{r.labId}</td>
                      <td>{r.submitter}</td>
                      <td>
                        {r.summary ?? 'Flag match across accounts — needs verification'}
                        {r.signals && r.signals.length > 1 ? ` (${r.signals.length} signals)` : ''}
                      </td>
                      <td>{r.owner || '—'}</td>
                      <td>
                        <span className={status === 'pending' ? 'pill' : 'pill on'}>
                          {STATUS_LABEL[status]}
                        </span>
                        {r.resolutionNote && <div className="small muted">{r.resolutionNote}</div>}
                      </td>
                      <td>
                        {r.id && status === 'pending' ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <input
                              type="text"
                              className="input"
                              placeholder="Neutral verification note…"
                              value={noteById[r.id] ?? ''}
                              onChange={(e) =>
                                setNoteById((prev) => ({ ...prev, [r.id!]: e.target.value }))
                              }
                            />
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                disabled={busyId === r.id}
                                onClick={() => void resolveReview(r.id!, 'reviewed')}
                              >
                                Reviewed
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                disabled={busyId === r.id}
                                onClick={() => void resolveReview(r.id!, 'dismissed')}
                              >
                                Dismiss
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={busyId === r.id}
                                onClick={() => void resolveReview(r.id!, 'confirmed')}
                              >
                                Confirm
                              </button>
                            </div>
                          </div>
                        ) : (
                          <span className="small muted">
                            {r.resolvedBy ? `By ${r.resolvedBy}` : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="chap" aria-labelledby="ln">
        <h2 id="ln" className="h-chap">
          Recent Submissions
        </h2>
        {subs.loading ? (
          <p className="muted">Loading…</p>
        ) : (subs.data ?? []).length === 0 ? (
          <div className="notice">No submissions recorded yet.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Learner</th>
                  <th scope="col">Lab</th>
                  <th scope="col">Submitted Value</th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {subs.data!.map((x, i) => (
                  <tr key={i}>
                    <td>{when(x.ts)}</td>
                    <td>{x.user}</td>
                    <td className="mono">{x.labId}</td>
                    <td className="mono clip">{x.value}</td>
                    <td>
                      <span className={x.correct ? 'pill on' : 'pill'}>
                        {x.correct ? 'Correct' : 'Incorrect'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="chap" aria-labelledby="hd">
        <h2 id="hd" className="h-chap">
          Recent Activity
        </h2>
        {events.loading ? (
          <p className="muted">Loading…</p>
        ) : (events.data ?? []).length === 0 ? (
          <div className="notice">No recent activity yet.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Learner</th>
                  <th scope="col">Event</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {events.data!.map((e, i) => (
                  <tr key={i}>
                    <td>{when(e.ts)}</td>
                    <td>{e.user}</td>
                    <td>{EVT[e.type]}</td>
                    <td className="mono">{e.labId ?? e.provider ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
