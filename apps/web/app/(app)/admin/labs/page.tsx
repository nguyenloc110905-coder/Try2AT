'use client';
import PageTitle from '@/components/PageTitle';
import { useMemo, useState } from 'react';
import Badge from '../../../../components/Badge';
import Button from '../../../../components/Button';
import Card from '../../../../components/Card';
import ConfirmDialog from '../../../../components/ConfirmDialog';
import EmptyState from '../../../../components/EmptyState';
import InlineError from '../../../../components/InlineError';
import Modal from '../../../../components/Modal';
import Select from '../../../../components/Select';
import Skeleton from '../../../../components/Skeleton';
import TextArea from '../../../../components/TextArea';
import type {
  AdminFeedbackItem,
  AdminInstanceItem,
  AdminInstancesResponse,
  AdminLabItem,
  AdminLabsResponse,
  AdminWriteupItem,
} from '../../../../lib/admin-types';
import { IS_LOCAL_ADMIN } from '../../../../lib/admin-surface';
import { ApiError, api } from '../../../../lib/api';
import { useApi } from '../../../../lib/use-api';

type OpsTab = 'catalog' | 'instances' | 'writeups' | 'feedback';
type LabSortKey =
  'chapter' | 'title' | 'verifierStatus' | 'solveRate' | 'medianActiveMinutes' | 'l3Rate';

function formatSeconds(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

/**
 * SCR-13 / ADM-029..040 / ADM-043..046:
 * Lab Operations, Verifier Health, Difficulty & Distribution Analytics,
 * Active Instances & Queue, Community Writeup Moderation, and Learner Feedback Queue.
 */
export default function AdminLabsOpsPage() {
  const [tab, setTab] = useState<OpsTab>('catalog');
  const labsApi = useApi<AdminLabsResponse>('/admin/labs');
  const instancesApi = useApi<AdminInstancesResponse>('/admin/instances');
  const [writeupFilter, setWriteupFilter] = useState<'pending' | 'approved' | 'rejected'>(
    'pending',
  );
  const writeupsApi = useApi<AdminWriteupItem[]>(`/admin/writeups?status=${writeupFilter}`);
  const [feedbackFilter, setFeedbackFilter] = useState<'false' | 'true' | 'all'>('false');
  const feedbackPath =
    feedbackFilter === 'all' ? '/admin/feedback' : `/admin/feedback?resolved=${feedbackFilter}`;
  const feedbackApi = useApi<AdminFeedbackItem[]>(feedbackPath);

  // Sorting for catalog
  const [sortKey, setSortKey] = useState<LabSortKey>('chapter');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Modals & busy states
  const [inspectLab, setInspectLab] = useState<AdminLabItem | null>(null);
  const [publishTarget, setPublishTarget] = useState<AdminLabItem | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [stopInstTarget, setStopInstTarget] = useState<AdminInstanceItem | null>(null);
  const [stopAllOpen, setStopAllOpen] = useState(false);
  const [rejectWriteupTarget, setRejectWriteupTarget] = useState<AdminWriteupItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const sortedLabs = useMemo(() => {
    const items = labsApi.data?.labs ?? [];
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...items].sort((a, b) => {
      switch (sortKey) {
        case 'chapter':
          return (a.chapter - b.chapter || a.id.localeCompare(b.id)) * dir;
        case 'title':
          return a.title.localeCompare(b.title) * dir;
        case 'verifierStatus':
          return a.verifierStatus.localeCompare(b.verifierStatus) * dir;
        case 'solveRate':
          return (a.solveRate - b.solveRate) * dir;
        case 'medianActiveMinutes':
          return ((a.medianActiveMinutes ?? -1) - (b.medianActiveMinutes ?? -1)) * dir;
        case 'l3Rate':
          return (a.l3Rate - b.l3Rate) * dir;
        default:
          return 0;
      }
    });
  }, [labsApi.data, sortKey, sortDir]);

  function toggleSort(key: LabSortKey) {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'chapter' || key === 'title' ? 'asc' : 'desc');
    }
  }
  const arrow = (k: LabSortKey) => (sortKey === k ? (sortDir === 'asc' ? '↑' : '↓') : '');

  async function confirmPublishToggle() {
    if (!publishTarget) return;
    setBusy(true);
    setNotice(null);
    try {
      const nextPublished = !publishTarget.published;
      await api(`/admin/labs/${encodeURIComponent(publishTarget.id)}/publish`, {
        method: 'PATCH',
        body: { published: nextPublished },
      });
      setNotice({
        tone: 'ok',
        text: `Lab "${publishTarget.title}" is now ${nextPublished ? 'Published' : 'Unpublished'}.`,
      });
      setPublishTarget(null);
      await labsApi.reload();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleRunVerify(lab: AdminLabItem) {
    setVerifyingId(lab.id);
    setNotice(null);
    try {
      const res = await api<{ verifierStatus: string; durationMs: number; error: string | null }>(
        `/admin/labs/${encodeURIComponent(lab.id)}/verify`,
        { method: 'POST', body: {} },
      );
      setNotice({
        tone: res.verifierStatus === 'healthy' ? 'ok' : 'err',
        text: `Health check for ${lab.id}: ${res.verifierStatus.toUpperCase()} (${res.durationMs}ms)${res.error ? ` — ${res.error}` : ''}`,
      });
      await labsApi.reload();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleStopInstance() {
    if (!stopInstTarget) return;
    setBusy(true);
    setNotice(null);
    try {
      await api(`/admin/instances/${encodeURIComponent(stopInstTarget.instanceId)}/stop`, {
        method: 'POST',
        body: {},
      });
      setNotice({
        tone: 'ok',
        text: `Stopped instance ${stopInstTarget.instanceId} (${stopInstTarget.labId}).`,
      });
      setStopInstTarget(null);
      await instancesApi.reload();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleExtendInstance(inst: AdminInstanceItem) {
    setBusy(true);
    setNotice(null);
    try {
      await api(`/admin/instances/${encodeURIComponent(inst.instanceId)}/extend`, {
        method: 'POST',
        body: { minutes: 15 },
      });
      setNotice({
        tone: 'ok',
        text: `Extended instance ${inst.instanceId} by +15 minutes (within TTL cap).`,
      });
      await instancesApi.reload();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleStopAll() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await api<{ stoppedCount: number }>('/admin/labs/stop-all', {
        method: 'POST',
        body: {},
      });
      setStopAllOpen(false);
      setNotice({ tone: 'ok', text: `Stopped ${res.stoppedCount} active/queued instance(s).` });
      await instancesApi.reload();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleModerateWriteup(
    item: AdminWriteupItem,
    status: 'approved' | 'rejected',
    note?: string,
  ) {
    setBusy(true);
    setNotice(null);
    try {
      await api(`/admin/writeups/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: { status, ...(note ? { reviewNote: note } : {}) },
      });
      setRejectWriteupTarget(null);
      setRejectReason('');
      setNotice({
        tone: 'ok',
        text: `Writeup "${item.title}" marked as ${status}.`,
      });
      await writeupsApi.reload();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleFeedback(item: AdminFeedbackItem) {
    setBusy(true);
    setNotice(null);
    try {
      await api(`/admin/feedback/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: { resolved: !item.resolved },
      });
      setNotice({
        tone: 'ok',
        text: `Feedback item marked as ${!item.resolved ? 'resolved' : 'open'}.`,
      });
      await feedbackApi.reload();
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setBusy(false);
    }
  }

  if (labsApi.loading && !labsApi.data) return <Skeleton lines={6} />;
  if (labsApi.error) {
    return (
      <InlineError
        message={labsApi.error.message}
        onRetry={() => void labsApi.reload()}
        retryLabel="Retry"
      />
    );
  }
  const summary = labsApi.data!.summary;
  const chapters = labsApi.data!.chapters;

  return (
    <section aria-labelledby="adm-labs-title" className="stack">
      <div className="page-head">
        <div>
          <PageTitle
            id="adm-labs-title"
            className="h-page"
            text="Lab Operations &amp; Verifier Health"
          />
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            Publish controls, verifier diagnostics, difficulty telemetry, active instances, and
            learner content queues.
          </p>
        </div>
        {!IS_LOCAL_ADMIN && (
          <button type="button" className="btn btn-danger" onClick={() => setStopAllOpen(true)}>
            Stop all running labs (
            {(instancesApi.data?.totalRunning ?? 0) + (instancesApi.data?.totalQueued ?? 0)})
          </button>
        )}
      </div>

      {notice && (
        <div className={notice.tone === 'err' ? 'notice err' : 'notice'} role="status">
          {notice.text}
        </div>
      )}

      <div className="grid-4">
        <Card>
          <div className="muted small">Published labs</div>
          <strong>
            {summary.published}/{summary.total}
          </strong>
        </Card>
        <Card>
          <div className="muted small">Verifier healthy</div>
          <strong>{summary.healthy}</strong>
          <span className="small muted">{summary.untested} untested</span>
        </Card>
        <Card>
          <div className="muted small">Verifier failing</div>
          <strong>{summary.failing}</strong>
        </Card>
        <Card>
          <div className="muted small">High-L3 hint alerts</div>
          <strong>{summary.highL3Count}</strong>
        </Card>
      </div>

      <div className="admin-tabs" role="tablist" aria-label="Lab operations sections">
        {(
          [
            ['catalog', `Labs & verifiers (${summary.total})`],
            // Running labs exist only in the hosted server's memory.
            ...(IS_LOCAL_ADMIN
              ? []
              : ([
                  [
                    'instances',
                    `Instances & queue (${(instancesApi.data?.totalRunning ?? 0) + (instancesApi.data?.totalQueued ?? 0)})`,
                  ],
                ] as const)),
            ['writeups', `Writeup moderation (${writeupsApi.data?.length ?? 0})`],
            ['feedback', `Learner feedback (${feedbackApi.data?.length ?? 0})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`btn ${tab === id ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Catalog, Verifier Health, Publish Override, Distribution & Chapter Comparison */}
      {tab === 'catalog' && (
        <div className="stack">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">
                    <button
                      type="button"
                      className="sort-btn"
                      onClick={() => toggleSort('chapter')}
                    >
                      Ch {arrow('chapter')}
                    </button>
                  </th>
                  <th scope="col">
                    <button type="button" className="sort-btn" onClick={() => toggleSort('title')}>
                      Lab {arrow('title')}
                    </button>
                  </th>
                  <th scope="col">Visibility</th>
                  <th scope="col">
                    <button
                      type="button"
                      className="sort-btn"
                      onClick={() => toggleSort('verifierStatus')}
                    >
                      Verifier {arrow('verifierStatus')}
                    </button>
                  </th>
                  <th scope="col">
                    <button
                      type="button"
                      className="sort-btn"
                      onClick={() => toggleSort('solveRate')}
                    >
                      Solve rate {arrow('solveRate')}
                    </button>
                  </th>
                  <th scope="col">
                    <button
                      type="button"
                      className="sort-btn"
                      onClick={() => toggleSort('medianActiveMinutes')}
                    >
                      Median TTS {arrow('medianActiveMinutes')}
                    </button>
                  </th>
                  <th scope="col">
                    <button type="button" className="sort-btn" onClick={() => toggleSort('l3Rate')}>
                      L3 hint rate {arrow('l3Rate')}
                    </button>
                  </th>
                  <th scope="col">Controls</th>
                </tr>
              </thead>
              <tbody>
                {sortedLabs.map((lab) => (
                  <tr key={lab.id}>
                    <td>C{lab.chapter}</td>
                    <td>
                      <strong>{lab.title}</strong>
                      <div className="small muted mono">
                        {lab.id} · Class {lab.class}
                        {lab.mode === 'capstone' ? ' · Capstone' : ''}
                      </div>
                    </td>
                    <td>
                      <Badge
                        label={lab.published ? 'Published' : 'Unpublished'}
                        tone={lab.published ? 'success' : 'neutral'}
                      />
                      {lab.publishOverride !== null && (
                        <div className="small muted">Manual override</div>
                      )}
                    </td>
                    <td>
                      <Badge
                        label={lab.verifierStatus}
                        tone={
                          lab.verifierStatus === 'healthy'
                            ? 'success'
                            : lab.verifierStatus === 'failing'
                              ? 'danger'
                              : 'neutral'
                        }
                      />
                      {lab.failedStep && (
                        <div className="small form-err">Failed: {lab.failedStep}</div>
                      )}
                    </td>
                    <td>
                      <strong>{Math.round(lab.solveRate * 100)}%</strong>
                      <div className="small muted">
                        {lab.solved}/{lab.started}
                      </div>
                    </td>
                    <td>
                      {lab.medianActiveMinutes !== null ? `${lab.medianActiveMinutes}m` : '—'}
                      <div className="small muted">avg {lab.avgActiveMinutes}m</div>
                    </td>
                    <td>
                      <Badge
                        label={`${Math.round(lab.l3Rate * 100)}%`}
                        tone={lab.highL3Alert ? 'warning' : 'neutral'}
                      />
                      {lab.highL3Alert && <div className="small muted">High L3 signal</div>}
                    </td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setInspectLab(lab)}
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={verifyingId === lab.id}
                          onClick={() => void handleRunVerify(lab)}
                        >
                          {verifyingId === lab.id ? 'Checking…' : 'Run check'}
                        </button>
                        <button
                          type="button"
                          className={lab.published ? 'btn btn-ghost' : 'btn btn-primary'}
                          onClick={() => setPublishTarget(lab)}
                        >
                          {lab.published ? 'Unpublish' : 'Publish'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* ADM-036: Chapter-level difficulty comparison */}
          <section className="panel" aria-labelledby="adm-chap-compare">
            <h2 id="adm-chap-compare" className="h-panel" style={{ marginTop: 0 }}>
              Chapter difficulty comparison
            </h2>
            <p className="muted small" style={{ marginTop: 0 }}>
              Compare average solve rate and L3 hint usage across chapters to identify outlier labs.
            </p>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Chapter</th>
                    <th scope="col">Published / Total</th>
                    <th scope="col">Avg solve rate</th>
                    <th scope="col">Avg L3 rate</th>
                    <th scope="col">Outlier labs</th>
                  </tr>
                </thead>
                <tbody>
                  {chapters.map((ch) => (
                    <tr key={ch.chapter}>
                      <td>
                        <strong>Chapter {ch.chapter}</strong>
                      </td>
                      <td>
                        {ch.publishedCount}/{ch.labCount}
                      </td>
                      <td>{Math.round(ch.avgSolveRate * 100)}%</td>
                      <td>{Math.round(ch.avgL3Rate * 100)}%</td>
                      <td>
                        {ch.outlierLabs.length === 0 ? (
                          <span className="muted small">Balanced</span>
                        ) : (
                          ch.outlierLabs.map((id) => (
                            <code key={id} className="small" style={{ marginRight: 6 }}>
                              {id}
                            </code>
                          ))
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: ADM-037..040 Active Instances & Queue */}
      {tab === 'instances' && (
        <div className="stack">
          <section className="panel">
            <h2 className="h-panel" style={{ marginTop: 0 }}>
              Running instances ({instancesApi.data?.totalRunning ?? 0})
            </h2>
            {(instancesApi.data?.running ?? []).length === 0 ? (
              <EmptyState
                title="No active instances"
                description="Live learner lab containers and sandbox sessions will appear here."
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Instance ID</th>
                      <th scope="col">Learner</th>
                      <th scope="col">Lab</th>
                      <th scope="col">State</th>
                      <th scope="col">Remaining TTL</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {instancesApi.data!.running.map((inst) => (
                      <tr key={inst.instanceId}>
                        <td className="mono small">{inst.instanceId}</td>
                        <td>
                          <strong>{inst.userName ?? inst.uid}</strong>
                          <div className="small muted mono">{inst.uid}</div>
                        </td>
                        <td>
                          {inst.labTitle}
                          <div className="small muted mono">{inst.labId}</div>
                        </td>
                        <td>
                          <Badge label={inst.state} tone="success" />
                        </td>
                        <td className="mono small">{formatSeconds(inst.remainingSeconds)}</td>
                        <td>
                          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              disabled={busy}
                              onClick={() => void handleExtendInstance(inst)}
                            >
                              +15m TTL
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger"
                              disabled={busy}
                              onClick={() => setStopInstTarget(inst)}
                            >
                              Stop
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="panel">
            <h2 className="h-panel" style={{ marginTop: 0 }}>
              Waiting queue ({instancesApi.data?.totalQueued ?? 0})
            </h2>
            {(instancesApi.data?.queued ?? []).length === 0 ? (
              <EmptyState
                title="Queue is empty"
                description="No learners are currently waiting for a lab sandbox slot."
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Learner</th>
                      <th scope="col">Lab</th>
                      <th scope="col">Waiting duration</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {instancesApi.data!.queued.map((inst) => (
                      <tr key={inst.instanceId}>
                        <td>{inst.userName ?? inst.uid}</td>
                        <td className="mono small">{inst.labId}</td>
                        <td className="mono small">{formatSeconds(inst.waitSeconds)}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => setStopInstTarget(inst)}
                          >
                            Cancel
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: ADM-043 / ADM-044 Community Writeup Moderation */}
      {tab === 'writeups' && (
        <div className="stack">
          <div className="filters">
            <Select
              id="writeup-status-filter"
              label="Moderation status"
              value={writeupFilter}
              onChange={(e) =>
                setWriteupFilter(e.target.value as 'pending' | 'approved' | 'rejected')
              }
              options={[
                { value: 'pending', label: 'Pending review' },
                { value: 'approved', label: 'Approved' },
                { value: 'rejected', label: 'Rejected' },
              ]}
            />
          </div>
          {(writeupsApi.data ?? []).length === 0 ? (
            <EmptyState
              title="No writeups in this queue"
              description="Learner-submitted writeups waiting for moderation appear here."
            />
          ) : (
            <div className="stack">
              {writeupsApi.data!.map((wu) => (
                <article key={wu.id} className="panel stack" style={{ gap: 10 }}>
                  <div className="row between">
                    <div>
                      <strong>{wu.title}</strong>
                      <div className="small muted">
                        By {wu.authorName ?? wu.uid} · <code>{wu.labId}</code> ·{' '}
                        {new Date(wu.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <Badge
                      label={wu.status}
                      tone={
                        wu.status === 'approved'
                          ? 'success'
                          : wu.status === 'rejected'
                            ? 'danger'
                            : 'warning'
                      }
                    />
                  </div>
                  <pre
                    style={{
                      margin: 0,
                      padding: 12,
                      background: 'var(--bg2)',
                      borderRadius: 8,
                      whiteSpace: 'pre-wrap',
                      maxHeight: 260,
                      overflowY: 'auto',
                    }}
                  >
                    {wu.content}
                  </pre>
                  {wu.reviewNote && (
                    <div className="small muted">Instructor note: {wu.reviewNote}</div>
                  )}
                  {wu.status === 'pending' && (
                    <div className="row" style={{ gap: 8 }}>
                      <Button
                        variant="primary"
                        disabled={busy}
                        onClick={() => void handleModerateWriteup(wu, 'approved')}
                      >
                        Approve for cohort
                      </Button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={busy}
                        onClick={() => {
                          setRejectWriteupTarget(wu);
                          setRejectReason('');
                        }}
                      >
                        Reject with reason
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ADM-045 / ADM-046 Learner Feedback Queue */}
      {tab === 'feedback' && (
        <div className="stack">
          <div className="filters">
            <Select
              id="fb-filter"
              label="Resolution filter"
              value={feedbackFilter}
              onChange={(e) => setFeedbackFilter(e.target.value as 'false' | 'true' | 'all')}
              options={[
                { value: 'false', label: 'Unresolved' },
                { value: 'true', label: 'Resolved' },
                { value: 'all', label: 'All feedback' },
              ]}
            />
          </div>
          {(feedbackApi.data ?? []).length === 0 ? (
            <EmptyState
              title="No learner feedback items"
              description="Feedback submitted by learners from lab pages appears here."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Lab</th>
                    <th scope="col">Learner</th>
                    <th scope="col">Category</th>
                    <th scope="col">Message</th>
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {feedbackApi.data!.map((fb) => (
                    <tr key={fb.id}>
                      <td className="small muted">{new Date(fb.createdAt).toLocaleString()}</td>
                      <td>
                        <strong>{fb.labTitle ?? fb.labId}</strong>
                        <div className="small muted mono">{fb.labId}</div>
                      </td>
                      <td>{fb.userName ?? fb.uid}</td>
                      <td>
                        <Badge label={fb.category} tone="neutral" />
                        {fb.rating ? <div className="small muted">{fb.rating}/5 ★</div> : null}
                      </td>
                      <td style={{ whiteSpace: 'pre-wrap' }}>{fb.message}</td>
                      <td>
                        <Badge
                          label={fb.resolved ? 'Resolved' : 'Open'}
                          tone={fb.resolved ? 'success' : 'warning'}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={busy}
                          onClick={() => void handleToggleFeedback(fb)}
                        >
                          {fb.resolved ? 'Reopen' : 'Mark resolved'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ADM-032 & ADM-035: Lab Verifier Error Report + Solve-Time Distribution Modal */}
      <Modal
        open={Boolean(inspectLab)}
        title={inspectLab ? `${inspectLab.title} (${inspectLab.id})` : 'Lab details'}
        onClose={() => setInspectLab(null)}
      >
        {inspectLab && (
          <div className="stack" style={{ gap: 14 }}>
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: '0.95rem' }}>Verifier report</h3>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <Badge
                  label={`Status: ${inspectLab.verifierStatus}`}
                  tone={
                    inspectLab.verifierStatus === 'healthy'
                      ? 'success'
                      : inspectLab.verifierStatus === 'failing'
                        ? 'danger'
                        : 'neutral'
                  }
                />
                <Badge
                  label={`intended: ${inspectLab.steps.intended ?? 'unknown'}`}
                  tone={inspectLab.steps.intended === 'pass' ? 'success' : 'neutral'}
                />
                <Badge
                  label={`negative: ${inspectLab.steps.negative ?? 'unknown'}`}
                  tone={inspectLab.steps.negative === 'pass' ? 'success' : 'neutral'}
                />
              </div>
              {inspectLab.checkedAt && (
                <div className="small muted">
                  Last checked: {new Date(inspectLab.checkedAt).toLocaleString()}
                  {inspectLab.durationMs ? ` (${inspectLab.durationMs}ms)` : ''}
                </div>
              )}
              {inspectLab.error ? (
                <div className="notice err" style={{ marginTop: 8 }}>
                  {inspectLab.failedStep && (
                    <div>
                      <strong>Failed step:</strong> {inspectLab.failedStep}
                    </div>
                  )}
                  <code style={{ whiteSpace: 'pre-wrap' }}>{inspectLab.error}</code>
                </div>
              ) : (
                <p className="small muted">No verifier failure details recorded.</p>
              )}
            </div>

            {/* ADM-035: Solve-time distribution histogram */}
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: '0.95rem' }}>
                Solve-time distribution ({inspectLab.solved} solved)
              </h3>
              <p className="small muted" style={{ margin: '0 0 8px' }}>
                Median: {inspectLab.medianActiveMinutes ?? '—'}m · Average:{' '}
                {inspectLab.avgActiveMinutes}m · Avg wrong submits: {inspectLab.avgWrongSubmits}
              </p>
              <div className="dist-bars">
                {inspectLab.solveDurationBuckets.map((b) => {
                  const maxCount = Math.max(
                    1,
                    ...inspectLab.solveDurationBuckets.map((x) => x.count),
                  );
                  const pct = Math.round((b.count / maxCount) * 100);
                  return (
                    <div key={b.label} className="dist-row">
                      <span className="muted">{b.label}</span>
                      <div className="dist-track">
                        <div
                          className="dist-fill"
                          style={{ width: `${b.count > 0 ? Math.max(6, pct) : 0}%` }}
                        />
                      </div>
                      <span className="mono">{b.count}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ADM-030: Publish/Unpublish confirmation */}
      <ConfirmDialog
        open={Boolean(publishTarget)}
        title={
          publishTarget?.published
            ? `Unpublish "${publishTarget.title}"?`
            : `Publish "${publishTarget?.title}"?`
        }
        description={
          publishTarget?.published
            ? 'Unpublishing hides this lab immediately from learners (returns 404). Existing learner progress is preserved.'
            : 'Publishing overrides verifier gating and makes this lab immediately visible to learners.'
        }
        confirmLabel={publishTarget?.published ? 'Unpublish lab' : 'Publish lab'}
        tone={publishTarget?.published ? 'danger' : 'primary'}
        busy={busy}
        onConfirm={() => void confirmPublishToggle()}
        onCancel={() => setPublishTarget(null)}
      />

      {/* ADM-039: Stop single instance confirmation */}
      <ConfirmDialog
        open={Boolean(stopInstTarget)}
        title={`Stop instance ${stopInstTarget?.instanceId ?? ''}?`}
        description={`This stops ${stopInstTarget?.userName ?? stopInstTarget?.uid}'s session on ${stopInstTarget?.labId}. Learner solved progress remains intact.`}
        confirmLabel="Stop instance"
        tone="danger"
        busy={busy}
        onConfirm={() => void handleStopInstance()}
        onCancel={() => setStopInstTarget(null)}
      />

      {/* Emergency Stop All confirmation */}
      <ConfirmDialog
        open={stopAllOpen}
        title="Stop all running and queued lab instances?"
        description="Immediately terminates every active and queued lab container across all learners."
        confirmLabel="Stop all labs"
        tone="danger"
        busy={busy}
        onConfirm={() => void handleStopAll()}
        onCancel={() => setStopAllOpen(false)}
      />

      {/* ADM-044: Reject writeup modal with required reason */}
      <Modal
        open={Boolean(rejectWriteupTarget)}
        title="Reject learner writeup"
        onClose={() => setRejectWriteupTarget(null)}
      >
        <p className="small muted" style={{ margin: 0 }}>
          Provide a constructive reason explaining why &ldquo;{rejectWriteupTarget?.title}&rdquo;
          was not published to the cohort.
        </p>
        <TextArea
          id="reject-writeup-reason"
          label="Rejection reason (required)"
          rows={3}
          placeholder="e.g. Please redact full exploit payloads or clarify the remediation steps."
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
        />
        <div className="modal-foot">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setRejectWriteupTarget(null)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy || rejectReason.trim().length < 3}
            onClick={() =>
              rejectWriteupTarget &&
              void handleModerateWriteup(rejectWriteupTarget, 'rejected', rejectReason.trim())
            }
          >
            Reject writeup
          </button>
        </div>
      </Modal>
    </section>
  );
}
