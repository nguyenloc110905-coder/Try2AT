'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import ConfirmDialog from '../../../components/ConfirmDialog';
import EmptyState from '../../../components/EmptyState';
import FailingLabsList from '../../../components/FailingLabsList';
import InlineError from '../../../components/InlineError';
import Skeleton from '../../../components/Skeleton';
import TextInput from '../../../components/TextInput';
import type { AdminOverviewResponse } from '../../../lib/admin-types';
import { ApiError, api } from '../../../lib/api';
import { useApi } from '../../../lib/use-api';

const STATUS_BADGE: Record<string, { label: string; tone: 'warning' | 'success' | 'neutral' }> = {
  pending: { label: 'Needs review', tone: 'warning' },
  reviewed: { label: 'Reviewed', tone: 'success' },
  dismissed: { label: 'Dismissed', tone: 'neutral' },
  confirmed: { label: 'Confirmed', tone: 'warning' },
};

/**
 * SCR-10 / ADM-002 / ADM-004 / ADM-005 / ADM-006:
 * Admin & Instructor Command Center Overview Dashboard.
 */
export default function AdminOverviewPage() {
  const overview = useApi<AdminOverviewResponse>('/admin/overview');
  const [maintEnabled, setMaintEnabled] = useState(false);
  const [maintMessage, setMaintMessage] = useState('');
  const [maintEta, setMaintEta] = useState('');
  const [maintBusy, setMaintBusy] = useState(false);
  const [stopAllOpen, setStopAllOpen] = useState(false);
  const [stopAllBusy, setStopAllBusy] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!overview.data) return;
    setMaintEnabled(overview.data.maintenance.enabled);
    setMaintMessage(overview.data.maintenance.message);
    setMaintEta(overview.data.maintenance.eta ?? '');
  }, [overview.data]);

  async function saveMaintenance(nextEnabled: boolean) {
    setMaintBusy(true);
    setFeedbackBanner(null);
    try {
      await api('/admin/maintenance', {
        method: 'POST',
        body: {
          enabled: nextEnabled,
          message: maintMessage.trim(),
          eta: maintEta.trim() || null,
        },
      });
      setMaintEnabled(nextEnabled);
      setFeedbackBanner({
        tone: 'ok',
        text: nextEnabled
          ? 'Maintenance mode enabled. Notice is now visible to learners and recorded in audit logs.'
          : 'Maintenance mode disabled and recorded in audit logs.',
      });
      await overview.reload();
    } catch (e) {
      setFeedbackBanner({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setMaintBusy(false);
    }
  }

  async function handleStopAllLabs() {
    setStopAllBusy(true);
    setFeedbackBanner(null);
    try {
      const res = await api<{ ok: boolean; stoppedCount: number }>('/admin/labs/stop-all', {
        method: 'POST',
        body: {},
      });
      setStopAllOpen(false);
      setFeedbackBanner({
        tone: 'ok',
        text: `Emergency stop completed: ${res.stoppedCount} active/queued lab instance(s) stopped.`,
      });
      await overview.reload();
    } catch (e) {
      setFeedbackBanner({ tone: 'err', text: (e as ApiError).message });
    } finally {
      setStopAllBusy(false);
    }
  }

  if (overview.loading && !overview.data) return <Skeleton lines={6} />;
  if (overview.error) {
    return (
      <InlineError
        message={overview.error.message}
        onRetry={() => void overview.reload()}
        retryLabel="Retry"
      />
    );
  }
  const data = overview.data!;
  const m = data.metrics;
  const maxDaySolves = Math.max(1, ...data.cohortTimeline.map((d) => d.solves));

  return (
    <section aria-labelledby="adm-title" className="stack">
      <div className="page-head">
        <div>
          <p className="eyebrow">Instructor &amp; Admin Command Center</p>
          <PageTitle id="adm-title" className="h-page" text="Platform Overview" />
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Link href="/admin/invites" className="btn btn-secondary">
            Invite learners
          </Link>
          <Link href="/admin/labs" className="btn btn-secondary">
            Lab operations
          </Link>
          <Link href="/admin/audit" className="btn btn-ghost">
            Audit trail →
          </Link>
        </div>
      </div>

      {feedbackBanner && (
        <div
          className={feedbackBanner.tone === 'err' ? 'notice err' : 'notice'}
          role="status"
          aria-live="polite"
        >
          {feedbackBanner.text}
        </div>
      )}

      {/* ADM-002: Platform health KPI cards */}
      <div className="grid-4" aria-label="Platform health summary">
        <Card href="/admin/users">
          <div className="muted small">Active learners</div>
          <strong>{m.activeStudents}</strong>
          <span className="muted small">
            {m.totalStudents} students · {m.disabledUsers} disabled
          </span>
        </Card>
        <Card href="/admin/labs">
          <div className="muted small">Published labs &amp; solve rate</div>
          <strong>
            {m.publishedLabs}/{m.totalLabs}
          </strong>
          <span className="muted small">
            {Math.round(m.overallSolveRate * 100)}% solve rate · {m.totalSolves} solves
          </span>
        </Card>
        <Card href="/admin/labs">
          <div className="muted small">Running instances</div>
          <strong>{m.runningInstances}</strong>
          <span className="muted small">
            {m.queuedInstances} queued · {m.failingVerifiers} failing verifier(s)
          </span>
        </Card>
        <Card href="/admin/suspicious">
          <div className="muted small">Pending verification queue</div>
          <strong>{m.pendingSuspicious}</strong>
          <span className="muted small">
            {m.pendingWriteups} writeups · {m.unresolvedFeedback} feedback open
          </span>
        </Card>
      </div>

      {/* Platform Emergency & Maintenance Controls */}
      <div className="admin-grid-2">
        <section className="panel" aria-labelledby="adm-maint-title">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 id="adm-maint-title" className="h-panel" style={{ margin: 0 }}>
              Maintenance mode
            </h2>
            <Badge
              label={maintEnabled ? 'Active' : 'Normal operation'}
              tone={maintEnabled ? 'warning' : 'success'}
            />
          </div>
          <p className="muted small" style={{ marginTop: 0 }}>
            Display a platform-wide scheduled maintenance notice with optional ETA. All changes are
            logged in the security audit trail.
          </p>
          <div className="stack" style={{ gap: 10 }}>
            <TextInput
              id="maint-msg"
              label="Maintenance notice message"
              placeholder="e.g. Lab cluster upgrade in progress. Progress is safely preserved."
              value={maintMessage}
              onChange={(e) => setMaintMessage(e.target.value)}
            />
            <TextInput
              id="maint-eta"
              label="Estimated completion (ETA)"
              placeholder="e.g. 14:30 UTC (20 mins)"
              value={maintEta}
              onChange={(e) => setMaintEta(e.target.value)}
            />
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <Button
                variant={maintEnabled ? 'secondary' : 'primary'}
                disabled={maintBusy}
                onClick={() => void saveMaintenance(!maintEnabled)}
              >
                {maintEnabled ? 'Disable maintenance mode' : 'Enable maintenance mode'}
              </Button>
              {maintEnabled && (
                <Button
                  variant="primary"
                  disabled={maintBusy}
                  onClick={() => void saveMaintenance(true)}
                >
                  Update notice
                </Button>
              )}
            </div>
          </div>
        </section>

        <section className="panel" aria-labelledby="adm-ops-title">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 id="adm-ops-title" className="h-panel" style={{ margin: 0 }}>
              Emergency operations &amp; quick links
            </h2>
            <Badge
              label={m.failingVerifiers > 0 ? `${m.failingVerifiers} failing` : 'Verifiers OK'}
              tone={m.failingVerifiers > 0 ? 'danger' : 'success'}
            />
          </div>
          <p className="muted small" style={{ marginTop: 0 }}>
            Immediately terminate all running and queued learner lab instances during incidents or
            exam windows. Learner solved progress and reflection notes are never affected.
          </p>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            <button type="button" className="btn btn-danger" onClick={() => setStopAllOpen(true)}>
              Stop all running labs ({m.runningInstances + m.queuedInstances})
            </button>
            <Link href="/admin/labs" className="btn btn-secondary">
              Inspect active instances
            </Link>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <Link href="/admin/users" className="link small">
              Manage learners →
            </Link>
            <Link href="/admin/suspicious" className="link small">
              Review queue →
            </Link>
            <Link href="/admin/lab-checks" className="link small">
              Verifier checks →
            </Link>
            <Link href="/admin/stats" className="link small">
              Difficulty stats →
            </Link>
          </div>
        </section>
      </div>

      {/* ADM-006: Cohort Progress Over Time Chart */}
      <section className="panel" aria-labelledby="adm-cohort-title">
        <div className="row between" style={{ marginBottom: 8 }}>
          <div>
            <h2 id="adm-cohort-title" className="h-panel" style={{ margin: 0 }}>
              Cohort solve velocity (last 14 days)
            </h2>
            <p className="muted small" style={{ margin: '4px 0 0' }}>
              Daily solved labs across the cohort to spot momentum or slowdowns early.
            </p>
          </div>
          <span className="muted small">
            Total solves in window:{' '}
            <strong>{data.cohortTimeline.reduce((s, d) => s + d.solves, 0)}</strong>
          </span>
        </div>
        <div className="cohort-chart" role="img" aria-label="14-day cohort solve velocity chart">
          {data.cohortTimeline.map((pt) => {
            const pct = Math.round((pt.solves / maxDaySolves) * 100);
            return (
              <div
                key={pt.date}
                className="cohort-col"
                title={`${pt.date}: ${pt.solves} solves, ${pt.launches} launches, ${pt.activeLearners} active learners`}
              >
                <span className="cohort-label">{pt.solves > 0 ? pt.solves : ''}</span>
                <div className="cohort-bar-track">
                  <div
                    className="cohort-bar-fill"
                    style={{ height: `${pt.solves > 0 ? Math.max(8, pct) : 2}%` }}
                  />
                </div>
                <span className="cohort-label">{pt.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="admin-grid-2">
        {/* ADM-004: Latest 5 items in neutral verification queue */}
        <section className="panel" aria-labelledby="adm-recent-review-title">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 id="adm-recent-review-title" className="h-panel" style={{ margin: 0 }}>
              Recent verification queue items
            </h2>
            <Link href="/admin/suspicious" className="link small">
              Open queue →
            </Link>
          </div>
          {data.recentSuspicious.length === 0 ? (
            <EmptyState
              title="No verification items"
              description="All technical verification signals are currently clear."
            />
          ) : (
            <ul className="labs">
              {data.recentSuspicious.map((item) => {
                const badge = STATUS_BADGE[item.status] ?? STATUS_BADGE.pending;
                return (
                  <li key={item.id} className="lab-row">
                    <div>
                      <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                        <strong>{item.submitter}</strong>
                        <code className="small muted">{item.labId}</code>
                        <Badge label={badge.label} tone={badge.tone} />
                      </div>
                      <p className="small muted" style={{ margin: '4px 0 0' }}>
                        {item.summary}
                      </p>
                      <span className="small muted">
                        {new Date(item.ts).toLocaleString()}
                        {item.owner ? ` · Related account: ${item.owner}` : ''}
                      </span>
                    </div>
                    <Link href="/admin/suspicious" className="link-arrow">
                      Inspect →
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* ADM-005: Labs with highest L3 hint unlock rate */}
        <section className="panel" aria-labelledby="adm-l3-title">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 id="adm-l3-title" className="h-panel" style={{ margin: 0 }}>
              Highest L3 hint unlock rates
            </h2>
            <Link href="/admin/labs" className="link small">
              All labs →
            </Link>
          </div>
          <p className="muted small" style={{ marginTop: 0 }}>
            High L3 rates signal a lab brief may be unclear or steeper than intended.
          </p>
          {data.highL3Labs.length === 0 ? (
            <EmptyState
              title="No hint telemetry yet"
              description="Hint progression rates appear once learners open guided labs."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Lab</th>
                    <th scope="col">Started</th>
                    <th scope="col">Avg level</th>
                    <th scope="col">L3 rate</th>
                  </tr>
                </thead>
                <tbody>
                  {data.highL3Labs.slice(0, 6).map((lab) => (
                    <tr key={lab.labId}>
                      <td>
                        <strong>C{lab.chapter}</strong> · {lab.title}
                      </td>
                      <td>{lab.startedCount}</td>
                      <td>L{lab.avgHintLevel}</td>
                      <td>
                        <Badge
                          label={`${Math.round(lab.l3Rate * 100)}%`}
                          tone={lab.highL3Alert ? 'warning' : 'neutral'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* ADM-003: Failing verifiers list */}
      <FailingLabsList />

      <ConfirmDialog
        open={stopAllOpen}
        title="Stop all running lab instances?"
        description="This emergency action stops every active and queued lab container across all learners immediately."
        bullets={[
          `Active running instances: ${m.runningInstances}`,
          `Queued instances: ${m.queuedInstances}`,
          'Learner solved flags, progress, and reflection notes remain safely stored.',
          'This action is recorded in the platform audit log.',
        ]}
        confirmLabel="Stop all labs"
        cancelLabel="Cancel"
        tone="danger"
        busy={stopAllBusy}
        onConfirm={() => void handleStopAllLabs()}
        onCancel={() => setStopAllOpen(false)}
      />
    </section>
  );
}
