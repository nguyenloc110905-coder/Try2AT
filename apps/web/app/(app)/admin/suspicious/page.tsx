'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import Badge from '../../../../components/Badge';
import Button from '../../../../components/Button';
import EmptyState from '../../../../components/EmptyState';
import InlineError from '../../../../components/InlineError';
import Modal from '../../../../components/Modal';
import Pagination from '../../../../components/Pagination';
import Select from '../../../../components/Select';
import Skeleton from '../../../../components/Skeleton';
import TextArea from '../../../../components/TextArea';
import type {
  AdminSuspiciousDetailResponse,
  AdminSuspiciousItem,
} from '../../../../lib/admin-types';
import { ApiError, api } from '../../../../lib/api';
import { useApi } from '../../../../lib/use-api';

type StatusFilter = 'all' | 'open' | 'reviewed' | 'dismissed' | 'confirmed';
const PAGE_SIZE = 15;

const STATUS_META: Record<
  NonNullable<AdminSuspiciousItem['status']>,
  { label: string; tone: 'warning' | 'success' | 'neutral' }
> = {
  pending: { label: 'Open (needs verification)', tone: 'warning' },
  reviewed: { label: 'Reviewed', tone: 'success' },
  dismissed: { label: 'Dismissed (verified benign)', tone: 'neutral' },
  confirmed: { label: 'Confirmed follow-up', tone: 'warning' },
};

/**
 * SCR-12 / ADM-024..ADM-028:
 * Neutral Verification & Integrity Review Queue.
 * - Uses strictly neutral, non-accusatory wording everywhere (ADM-027).
 * - Never executes any automated punitive action (ADM-028).
 * - Side-by-side context modal shows both accounts' submission history (ADM-025).
 * - Resolve modal requires a neutral resolution note and persists to reviewQueue & audit_logs (ADM-026).
 */
export default function AdminSuspiciousPage() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);

  const queryPath =
    statusFilter === 'all'
      ? '/admin/suspicious'
      : `/admin/suspicious?status=${encodeURIComponent(statusFilter)}`;
  const queue = useApi<AdminSuspiciousItem[]>(queryPath);

  const [detailData, setDetailData] = useState<AdminSuspiciousDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);

  const [resolveTarget, setResolveTarget] = useState<AdminSuspiciousItem | null>(null);
  const [resolveStatus, setResolveStatus] = useState<'reviewed' | 'dismissed' | 'confirmed'>(
    'reviewed',
  );
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolveBusy, setResolveBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const rows = useMemo(() => queue.data ?? [], [queue.data]);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  async function openDetail(item: AdminSuspiciousItem) {
    if (!item.id) return;
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailData(null);
    try {
      const res = await api<AdminSuspiciousDetailResponse>(
        `/admin/suspicious/${encodeURIComponent(item.id)}`,
      );
      setDetailData(res);
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  function openResolveModal(item: AdminSuspiciousItem) {
    setResolveTarget(item);
    setResolveStatus('reviewed');
    setResolutionNote(item.resolutionNote ?? '');
    setNotice(null);
  }

  async function handleResolveSubmit() {
    if (!resolveTarget?.id || !resolutionNote.trim()) return;
    setResolveBusy(true);
    setNotice(null);
    try {
      await api(`/admin/suspicious/${encodeURIComponent(resolveTarget.id)}`, {
        method: 'PATCH',
        body: {
          status: resolveStatus,
          resolutionNote: resolutionNote.trim(),
        },
      });
      setResolveTarget(null);
      setResolutionNote('');
      setNotice({
        tone: 'ok',
        text: 'Review item updated with your neutral resolution note and logged to audit trail.',
      });
      await queue.reload();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setResolveBusy(false);
    }
  }

  if (queue.loading && !queue.data) return <Skeleton lines={5} />;
  if (queue.error) {
    return (
      <InlineError
        message={queue.error.message}
        onRetry={() => void queue.reload()}
        retryLabel="Retry"
      />
    );
  }

  return (
    <section aria-labelledby="adm-review-title" className="stack">
      <div className="page-head">
        <div>
          <PageTitle id="adm-review-title" className="h-page" text="Verification Review Queue" />
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            Neutral technical signals requiring instructor context review.
          </p>
        </div>
      </div>

      {/* ADM-027 & ADM-028: Explicit neutral wording & zero automated penalty invariant */}
      <div className="notice" role="note">
        <strong>Human review only — no automatic penalties:</strong> Signals listed here (such as
        cross-account flag matches or unusual solve velocity) are purely informational. Learners
        working in pairs or sharing classroom workstations frequently trigger similar signals.
        Review the timeline and speak directly with learners before drawing conclusions.
      </div>

      {notice && (
        <div className={notice.tone === 'err' ? 'notice err' : 'notice'} role="status">
          {notice.text}
        </div>
      )}

      <div className="filters">
        <Select
          id="review-status-filter"
          label="Status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as StatusFilter);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'open', label: 'Open (needs verification)' },
            { value: 'reviewed', label: 'Reviewed' },
            { value: 'dismissed', label: 'Dismissed' },
            { value: 'confirmed', label: 'Confirmed follow-up' },
          ]}
        />
      </div>

      {pageRows.length === 0 ? (
        <EmptyState
          title="No items in this view"
          description="There are no verification signals matching the selected status filter."
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Timestamp</th>
                <th scope="col">Lab</th>
                <th scope="col">Submitter</th>
                <th scope="col">Related account</th>
                <th scope="col">Signal summary</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((item, idx) => {
                const st = item.status ?? 'pending';
                const meta = STATUS_META[st] ?? STATUS_META.pending;
                const key = item.id ?? `${item.uid}_${item.labId}_${item.ts}_${idx}`;
                return (
                  <tr key={key}>
                    <td className="small muted">{new Date(item.ts).toLocaleString()}</td>
                    <td className="mono small">{item.labId}</td>
                    <td>
                      <Link href={`/admin/users/${encodeURIComponent(item.uid)}`} className="link">
                        {item.submitter}
                      </Link>
                      <div className="small muted mono">{item.uid}</div>
                    </td>
                    <td>
                      {item.ownerUid ? (
                        <>
                          <Link
                            href={`/admin/users/${encodeURIComponent(item.ownerUid)}`}
                            className="link"
                          >
                            {item.owner || item.ownerUid}
                          </Link>
                          <div className="small muted mono">{item.ownerUid}</div>
                        </>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      <div>{item.summary ?? 'Technical signal — needs verification'}</div>
                      {item.signals && item.signals.length > 1 && (
                        <span className="small muted">
                          {item.signals.length} consolidated signals
                        </span>
                      )}
                      {item.resolutionNote && (
                        <div className="small muted" style={{ marginTop: 4 }}>
                          Note: {item.resolutionNote}
                        </div>
                      )}
                    </td>
                    <td>
                      <Badge label={meta.label} tone={meta.tone} />
                      {item.resolvedBy && (
                        <div className="small muted" style={{ marginTop: 4 }}>
                          By {item.resolvedBy}
                          {item.resolvedAt
                            ? ` · ${new Date(item.resolvedAt).toLocaleString()}`
                            : ''}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        {item.id && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => void openDetail(item)}
                          >
                            Inspect context
                          </button>
                        )}
                        {item.id && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => openResolveModal(item)}
                          >
                            {st === 'pending' ? 'Resolve' : 'Update note'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />

      {/* ADM-025: Side-by-side metadata & submission timeline modal */}
      <Modal
        open={detailOpen}
        title="Side-by-side verification context"
        onClose={() => setDetailOpen(false)}
      >
        {detailLoading ? (
          <Skeleton lines={4} />
        ) : detailData ? (
          <div className="stack" style={{ gap: 12 }}>
            <div className="notice">
              <strong>Signal:</strong> {detailData.review.summary}
              <div className="small muted" style={{ marginTop: 4 }}>
                Lab: <code>{detailData.review.labId}</code> · Recorded:{' '}
                {new Date(detailData.review.ts).toLocaleString()}
              </div>
            </div>

            <div className="side-by-side">
              <div className="panel" style={{ padding: 12 }}>
                <h3 style={{ margin: '0 0 6px', fontSize: '0.95rem' }}>
                  Submitter: {detailData.review.submitter}
                </h3>
                <div className="small muted mono" style={{ marginBottom: 8 }}>
                  {detailData.review.uid}
                </div>
                {detailData.submitterSubmissions.length === 0 ? (
                  <p className="small muted">No submissions recorded for this lab.</p>
                ) : (
                  <ul className="stack" style={{ gap: 4 }}>
                    {detailData.submitterSubmissions.slice(0, 8).map((s, i) => (
                      <li key={i} className="small">
                        <Badge
                          label={s.correct ? 'Correct' : 'Incorrect'}
                          tone={s.correct ? 'success' : 'neutral'}
                        />{' '}
                        <span className="muted">{new Date(s.ts).toLocaleString()}</span>
                        {s.mismatchReason ? ` (${s.mismatchReason})` : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="panel" style={{ padding: 12 }}>
                <h3 style={{ margin: '0 0 6px', fontSize: '0.95rem' }}>
                  Flag owner: {detailData.review.owner || 'N/A'}
                </h3>
                <div className="small muted mono" style={{ marginBottom: 8 }}>
                  {detailData.review.ownerUid || '—'}
                </div>
                {!detailData.review.ownerUid ? (
                  <p className="small muted">Single-account signal (no peer account involved).</p>
                ) : detailData.ownerSubmissions.length === 0 ? (
                  <p className="small muted">No submissions recorded for this lab.</p>
                ) : (
                  <ul className="stack" style={{ gap: 4 }}>
                    {detailData.ownerSubmissions.slice(0, 8).map((s, i) => (
                      <li key={i} className="small">
                        <Badge
                          label={s.correct ? 'Correct' : 'Incorrect'}
                          tone={s.correct ? 'success' : 'neutral'}
                        />{' '}
                        <span className="muted">{new Date(s.ts).toLocaleString()}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="modal-foot">
              <Button variant="secondary" onClick={() => setDetailOpen(false)}>
                Close
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  const rev = detailData.review;
                  setDetailOpen(false);
                  openResolveModal(rev);
                }}
              >
                Record resolution note
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* ADM-026: Resolve modal with required neutral resolution note */}
      <Modal
        open={Boolean(resolveTarget)}
        title="Record verification review outcome"
        onClose={() => setResolveTarget(null)}
      >
        <p className="small muted" style={{ margin: 0 }}>
          Lab: <code>{resolveTarget?.labId}</code> · Submitter:{' '}
          <strong>{resolveTarget?.submitter}</strong>
        </p>
        <Select
          id="resolve-status-select"
          label="Outcome status"
          value={resolveStatus}
          onChange={(e) =>
            setResolveStatus(e.target.value as 'reviewed' | 'dismissed' | 'confirmed')
          }
          options={[
            { value: 'reviewed', label: 'Reviewed — context noted' },
            {
              value: 'dismissed',
              label: 'Dismissed — verified benign (e.g. pair work / shared PC)',
            },
            { value: 'confirmed', label: 'Confirmed — instructor follow-up conversation logged' },
          ]}
        />
        <TextArea
          id="resolve-note-input"
          label="Neutral resolution note (required)"
          rows={4}
          placeholder="Document objective observations and any follow-up conversation with the learner(s)…"
          value={resolutionNote}
          onChange={(e) => setResolutionNote(e.target.value)}
        />
        <div className="modal-foot">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setResolveTarget(null)}
            disabled={resolveBusy}
          >
            Cancel
          </button>
          <Button
            variant="primary"
            disabled={resolveBusy || resolutionNote.trim().length < 3}
            onClick={() => void handleResolveSubmit()}
          >
            {resolveBusy ? 'Saving…' : 'Save resolution'}
          </Button>
        </div>
      </Modal>
    </section>
  );
}
