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
import { vi } from '../../../../lib/admin-vi';

const ACTIONS = [
  'admin_update_role',
  'admin_disable_user',
  'admin_enable_user',
  'admin_delete_user',
  'admin_profile_updated',
  'admin_sessions_revoked',
  'admin_token_revoked',
  'admin_mfa_reset',
  'admin_plan_changed',
  'admin_vouchers_changed',
  'admin_exam_cooldown_cleared',
  'admin_progress_solve',
  'admin_progress_unsolve',
  'admin_progress_reset',
  'admin_progress_reset_all',
  'admin_certificate_issued',
  'admin_certificate_revoked',
  'admin_certificate_restored',
  'admin_feature_paused',
  'admin_feature_resumed',
  'admin_unlocked',
  'admin_unlock_failed',
  'admin_maintenance_toggled',
  'admin_stop_all_labs',
  'admin_lab_publish_toggled',
  'admin_lab_verify_triggered',
  'admin_instance_stopped',
  'admin_instance_extended',
  'review_resolved',
  'admin_invite_created',
  'admin_invite_bulk_created',
  'admin_invite_revoked',
  'admin_invite_resent',
  'community_writeup_moderated',
  'admin_feedback_resolved',
];
const ACTION_OPTIONS = [
  { value: 'all', label: 'Tất cả thao tác' },
  ...ACTIONS.map((value) => ({ value, label: vi(value) })),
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
          <PageTitle id="adm-audit-title" className="h-page" text="Nhật ký quản trị" />
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            Ghi lại mọi thay đổi về vai trò, tài khoản, bảo trì, lab và kết quả xem xét. Không sửa
            được.
          </p>
        </div>
        <Button variant="secondary" onClick={() => void audit.reload()}>
          Tải lại
        </Button>
      </div>

      <div className="filters">
        <Select
          id="audit-action-filter"
          label="Loại thao tác"
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            resetPagination();
          }}
          options={ACTION_OPTIONS}
        />
        <TextInput
          id="audit-uid-filter"
          label="ID người làm hoặc đối tượng"
          placeholder="Lọc theo ID…"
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
          retryLabel="Thử lại"
        />
      ) : (audit.data?.items ?? []).length === 0 ? (
        <EmptyState
          title="Không có mục nào khớp bộ lọc"
          description="Các thao tác quản trị và bảo mật sẽ hiện ở đây."
        />
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Thời gian</th>
                  <th scope="col">Thao tác</th>
                  <th scope="col">Người làm</th>
                  <th scope="col">Đối tượng</th>
                  <th scope="col">Lý do</th>
                  <th scope="col">Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {audit.data!.items.map((row, idx) => (
                  <tr key={row.id ?? `${row.createdAt}_${row.action}_${idx}`}>
                    <td className="small muted">
                      {new Date(row.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td>
                      <Badge label={vi(row.action)} tone={toneForAction(row.action)} />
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
              Hiện {audit.data!.items.length} trên {audit.data!.total} mục khớp · Trang{' '}
              {pageIdx + 1}
            </span>
            <div className="row" style={{ gap: 8 }}>
              <Button variant="secondary" disabled={pageIdx <= 0} onClick={goPrev}>
                Trước
              </Button>
              <Button
                variant="secondary"
                disabled={!audit.data!.hasMore || !audit.data!.nextCursor}
                onClick={goNext}
              >
                Sau
              </Button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
