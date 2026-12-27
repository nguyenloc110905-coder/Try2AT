'use client';
import PageTitle from '@/components/PageTitle';
import { useState } from 'react';
import Badge from '../../../../components/Badge';
import Button from '../../../../components/Button';
import EmptyState from '../../../../components/EmptyState';
import InlineError from '../../../../components/InlineError';
import Select from '../../../../components/Select';
import Skeleton from '../../../../components/Skeleton';
import TextInput from '../../../../components/TextInput';
import type { AuditLogPage } from '../../../../lib/admin-types';
import { useApi } from '../../../../lib/use-api';

const ACTION_OPTIONS = [
  { value: 'all', label: 'All actions' },
  { value: 'admin_update_role', label: 'Role changed' },
  { value: 'admin_disable_user', label: 'User disabled' },
  { value: 'admin_enable_user', label: 'User re-enabled' },
  { value: 'admin_delete_user', label: 'User deleted' },
  { value: 'admin_profile_updated', label: 'Profile changed' },
  { value: 'admin_sessions_revoked', label: 'Sessions ended' },
  { value: 'admin_token_revoked', label: 'API token revoked' },
  { value: 'admin_mfa_reset', label: 'Two-factor reset' },
  { value: 'admin_plan_changed', label: 'Plan changed' },
  { value: 'admin_vouchers_changed', label: 'Vouchers changed' },
  { value: 'admin_exam_cooldown_cleared', label: 'Exam retake allowed' },
  { value: 'admin_progress_solve', label: 'Lab marked solved' },
  { value: 'admin_progress_unsolve', label: 'Lab marked not solved' },
  { value: 'admin_progress_reset', label: 'Lab progress reset' },
  { value: 'admin_progress_reset_all', label: 'All progress reset' },
  { value: 'admin_certificate_issued', label: 'Certificate issued' },
  { value: 'admin_certificate_revoked', label: 'Certificate revoked' },
  { value: 'admin_certificate_restored', label: 'Certificate restored' },
  { value: 'admin_feature_paused', label: 'Feature paused' },
  { value: 'admin_feature_resumed', label: 'Feature resumed' },
  { value: 'admin_unlocked', label: 'Console unlocked' },
  { value: 'admin_unlock_failed', label: 'Console unlock failed' },
  { value: 'admin_maintenance_toggled', label: 'Maintenance mode toggled' },
  { value: 'admin_stop_all_labs', label: 'Emergency stop-all labs' },
  { value: 'admin_lab_publish_toggled', label: 'Lab publish toggled' },
  { value: 'admin_lab_verify_triggered', label: 'Lab verifier triggered' },
  { value: 'admin_instance_stopped', label: 'Instance stopped' },
  { value: 'admin_instance_extended', label: 'Instance extended' },
  { value: 'review_resolved', label: 'Review queue resolved' },
  { value: 'admin_invite_created', label: 'Invite created' },
  { value: 'admin_invite_bulk_created', label: 'Bulk invites created' },
  { value: 'admin_invite_revoked', label: 'Invite revoked' },
  { value: 'admin_invite_resent', label: 'Invite resent' },
  { value: 'community_writeup_moderated', label: 'Writeup moderated' },
  { value: 'admin_feedback_resolved', label: 'Feedback resolved' },
];

function toneForAction(action: string): 'danger' | 'warning' | 'success' | 'neutral' {
  if (
    action.includes('delete') ||
    action.includes('disable') ||
    action.includes('stop_all') ||
    action.includes('revoked')
  ) {
    return 'danger';
  }
  if (action.includes('role') || action.includes('maintenance') || action.includes('publish')) {
    return 'warning';
  }
  if (action.includes('resolved') || action.includes('enable') || action.includes('created')) {
    return 'success';
  }
  return 'neutral';
}

/**
 * Admin Audit Trail Console (/admin/audit):
 * Paginated, filterable view of all security & administrative actions recorded in audit_logs.
 */
export default function AdminAuditPage() {
  const [action, setAction] = useState('all');
  const [uidFilter, setUidFilter] = useState('');
  const [cursorHistory, setCursorHistory] = useState<(string | null)[]>([null]);
  const [pageIdx, setPageIdx] = useState(0);

  const currentCursor = cursorHistory[pageIdx] ?? null;
  const qs = new URLSearchParams();
  qs.set('limit', '20');
  if (action !== 'all') qs.set('action', action);
  if (uidFilter.trim()) qs.set('uid', uidFilter.trim());
  if (currentCursor) qs.set('cursor', currentCursor);

  const audit = useApi<AuditLogPage>(`/admin/audit-logs?${qs.toString()}`);

  function resetPagination() {
    setCursorHistory([null]);
    setPageIdx(0);
  }

  function goNext() {
    const nextCursor = audit.data?.nextCursor;
    if (!nextCursor) return;
    setCursorHistory((prev) => [...prev.slice(0, pageIdx + 1), nextCursor]);
    setPageIdx((i) => i + 1);
  }

  function goPrev() {
    if (pageIdx <= 0) return;
    setPageIdx((i) => i - 1);
  }

  return (
    <section aria-labelledby="adm-audit-title" className="stack">
      <div className="page-head">
        <div>
          <PageTitle id="adm-audit-title" className="h-page" text="Admin Audit Trail" />
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            Immutable record of role updates, account actions, maintenance toggles, lab ops, and
            review resolutions.
          </p>
        </div>
        <Button variant="secondary" onClick={() => void audit.reload()}>
          Refresh
        </Button>
      </div>

      <div className="filters">
        <Select
          id="audit-action-filter"
          label="Action type"
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            resetPagination();
          }}
          options={ACTION_OPTIONS}
        />
        <TextInput
          id="audit-uid-filter"
          label="Actor or target ID"
          placeholder="Filter by UID or target…"
          value={uidFilter}
          onChange={(e) => {
            setUidFilter(e.target.value);
            resetPagination();
          }}
        />
      </div>

      {audit.loading && !audit.data ? (
        <Skeleton lines={5} />
      ) : audit.error ? (
        <InlineError
          message={audit.error.message}
          onRetry={() => void audit.reload()}
          retryLabel="Retry"
        />
      ) : (audit.data?.items ?? []).length === 0 ? (
        <EmptyState
          title="No audit events match this filter"
          description="Administrative and security actions will appear here as soon as they occur."
        />
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Timestamp</th>
                  <th scope="col">Action</th>
                  <th scope="col">Actor</th>
                  <th scope="col">Target</th>
                  <th scope="col">Reason</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {audit.data!.items.map((row, idx) => (
                  <tr key={row.id ?? `${row.createdAt}_${row.action}_${idx}`}>
                    <td className="small muted">{new Date(row.createdAt).toLocaleString()}</td>
                    <td>
                      <Badge label={row.action} tone={toneForAction(row.action)} />
                    </td>
                    <td className="mono small">{row.uid}</td>
                    <td className="mono small">{row.targetId ?? '—'}</td>
                    <td className="small">{String(row.metadata?.reason ?? '—')}</td>
                    <td className="small mono muted">
                      {row.metadata ? JSON.stringify(row.metadata) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="row between">
            <span className="small muted">
              Showing {audit.data!.items.length} of {audit.data!.total} matching log(s) · Page{' '}
              {pageIdx + 1}
            </span>
            <div className="row" style={{ gap: 8 }}>
              <Button variant="secondary" disabled={pageIdx <= 0} onClick={goPrev}>
                Previous
              </Button>
              <Button
                variant="secondary"
                disabled={!audit.data!.hasMore || !audit.data!.nextCursor}
                onClick={goNext}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
