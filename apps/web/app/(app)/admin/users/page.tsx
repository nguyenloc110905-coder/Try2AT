'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import Notice from '../../../../components/admin/Notice';
import PlanModal from '../../../../components/admin/PlanModal';
import { useAdminAction } from '../../../../components/admin/use-admin-action';
import Badge from '../../../../components/Badge';
import Button from '../../../../components/Button';
import ConfirmDialog from '../../../../components/ConfirmDialog';
import EmptyState from '../../../../components/EmptyState';
import InlineError from '../../../../components/InlineError';
import Pagination from '../../../../components/Pagination';
import Select from '../../../../components/Select';
import Skeleton from '../../../../components/Skeleton';
import TextInput from '../../../../components/TextInput';
import type { AdminAccountsResponse, AdminPlan } from '../../../../lib/admin-control-types';
import type { AdminUserRow } from '../../../../lib/admin-types';
import { vi } from '../../../../lib/admin-vi';
import { api } from '../../../../lib/api';
import type { Me } from '../../../../lib/types';
import { useApi } from '../../../../lib/use-api';

type SortKey =
  'name' | 'role' | 'status' | 'plan' | 'solvedCount' | 'activeMinutes' | 'lastLoginAt';
const PAGE_SIZE = 15;
const planRank = (p?: AdminPlan) =>
  ['free', 'pro', 'enterprise'].indexOf(p?.effectivePlan ?? 'free');

function PlanCell({ plan }: { plan: AdminPlan }) {
  const late = plan.status === 'expired' || plan.status === 'past_due';
  return (
    <>
      <Badge
        label={vi(plan.plan)}
        tone={late ? 'warning' : plan.effectivePlan === 'free' ? 'neutral' : 'success'}
      />
      {plan.plan !== 'free' && (
        <div className="small muted">
          {late
            ? vi(plan.status)
            : plan.currentPeriodEnd
              ? `đến ${new Date(plan.currentPeriodEnd).toLocaleDateString('vi-VN')}`
              : 'không hết hạn'}
        </div>
      )}
    </>
  );
}

/**
 * SCR-11 / ADM-007 / ADM-008 / ADM-009 / ADM-018:
 * Searchable, filterable, sortable, paginated learner management table with CSV export.
 */
export default function AdminUsersPage() {
  const { data, loading, error, reload } = useApi<AdminUserRow[]>('/admin/users');
  const accounts = useApi<AdminAccountsResponse>('/admin/accounts');
  const me = useApi<Me>('/me');
  const action = useAdminAction(() => Promise.all([reload(), accounts.reload()]));
  const [planFor, setPlanFor] = useState<{ name: string; plan: AdminPlan } | null>(null);
  const [lockFor, setLockFor] = useState<AdminUserRow | null>(null);
  const [recoveryId, setRecoveryId] = useState('');
  const [recoveryTarget, setRecoveryTarget] = useState<string | null>(null);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');
  const [recoveryNotice, setRecoveryNotice] = useState('');
  const [methodFilter, setMethodFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'student' | 'staff'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('solvedCount');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byUid = new Map((accounts.data?.accounts ?? []).map((a) => [a.uid, a]));
    const all = (data ?? []).map((u) => ({ ...u, account: byUid.get(u.id) }));
    const list = all.filter((u) => {
      if (methodFilter !== 'all') {
        const methods = u.account?.signInMethods ?? [];
        if (methodFilter === 'invite' ? methods.length : !methods.includes(methodFilter))
          return false;
      }
      if (planFilter !== 'all' && u.account?.plan.effectivePlan !== planFilter) return false;
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter === 'disabled' && !u.disabled) return false;
      if (statusFilter === 'active' && u.disabled) return false;
      if (q) {
        const hay =
          `${u.name} ${u.id} ${u.handle ?? ''} ${u.organization ?? ''} ${u.account?.email ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortKey) {
        case 'name':
          return a.name.localeCompare(b.name) * dir;
        case 'role':
          return a.role.localeCompare(b.role) * dir;
        case 'status':
          return (Number(Boolean(a.disabled)) - Number(Boolean(b.disabled))) * dir;
        case 'plan':
          return (planRank(a.account?.plan) - planRank(b.account?.plan)) * dir;
        case 'solvedCount':
          return (a.solvedCount - b.solvedCount) * dir;
        case 'activeMinutes':
          return ((a.activeMinutes ?? 0) - (b.activeMinutes ?? 0)) * dir;
        case 'lastLoginAt':
          return ((a.lastLoginAt ?? 0) - (b.lastLoginAt ?? 0)) * dir;
        default:
          return 0;
      }
    });
  }, [
    data,
    accounts.data,
    query,
    methodFilter,
    planFilter,
    roleFilter,
    statusFilter,
    sortKey,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  async function toggleLock() {
    if (!lockFor) return;
    const { id, name, disabled } = lockFor;
    await action.run(
      () =>
        api(`/admin/users/${encodeURIComponent(id)}/disable`, {
          method: 'POST',
          body: { disabled: !disabled },
        }),
      disabled ? `Đã mở khóa ${name}.` : `Đã khóa ${name} và đăng xuất ở mọi nơi.`,
    );
    setLockFor(null);
  }

  async function completeDeletion() {
    if (!recoveryTarget || recoveryBusy) return;
    setRecoveryBusy(true);
    setRecoveryError('');
    try {
      await api(`/admin/users/${encodeURIComponent(recoveryTarget)}/complete-deletion`, {
        method: 'POST',
        body: {},
      });
      setRecoveryNotice(`Đã hoàn tất xóa tài khoản ${recoveryTarget}.`);
      setRecoveryId('');
      setRecoveryTarget(null);
      await Promise.all([reload(), accounts.reload()]);
    } catch (error) {
      setRecoveryError(error instanceof Error ? error.message : 'Không thể hoàn tất xóa.');
    } finally {
      setRecoveryBusy(false);
    }
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
    setPage(1);
  }

  const arrow = (key: SortKey) => (sortKey === key ? (sortDir === 'asc' ? '↑' : '↓') : '');

  if (loading && !data) return <Skeleton lines={6} />;
  if (error) {
    return (
      <InlineError message={error.message} onRetry={() => void reload()} retryLabel="Thử lại" />
    );
  }

  return (
    <section aria-labelledby="adm-users-title" className="stack">
      <div className="page-head">
        <div>
          <PageTitle id="adm-users-title" className="h-page" text="Học viên và tài khoản" />
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            {filtered.length} tài khoản khớp trên tổng số {(data ?? []).length} tài khoản
          </p>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <a href="/api/admin/users/export.csv" className="btn btn-secondary" download>
            Xuất tiến độ (CSV)
          </a>
          <Link href="/admin/invites" className="btn btn-primary">
            + Mời học viên
          </Link>
        </div>
      </div>

      {!planFor && <Notice notice={action.notice} />}
      <details className="panel">
        <summary>Hoàn tất yêu cầu xóa bị gián đoạn</summary>
        <p className="muted small">
          Nhập ID tài khoản do người dùng cung cấp. Chỉ yêu cầu xóa đang dang dở hoặc đã lỗi và chưa
          được khôi phục mới có thể tiếp tục. Thao tác sẽ xóa dữ liệu còn lại.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!recoveryId.trim()) return;
            setRecoveryError('');
            setRecoveryNotice('');
            setRecoveryTarget(recoveryId.trim());
          }}
        >
          <TextInput
            id="deletion-recovery-id"
            label="ID tài khoản"
            value={recoveryId}
            onChange={(event) => setRecoveryId(event.target.value)}
            maxLength={128}
            required
          />
          <button type="submit" className="btn btn-secondary" disabled={recoveryBusy}>
            Tiếp tục yêu cầu xóa
          </button>
        </form>
        {recoveryNotice && <p role="status">{recoveryNotice}</p>}
      </details>
      {accounts.error && (
        <InlineError
          message={`Không tải được gói và cách đăng nhập: ${accounts.error.message}`}
          onRetry={() => void accounts.reload()}
        />
      )}

      <div className="filters">
        <TextInput
          id="user-search"
          label="Tìm học viên"
          placeholder="Tên, email, ID, biệt danh hoặc tổ chức…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
        <Select
          id="user-role"
          label="Vai trò"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value as 'all' | 'student' | 'staff');
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'Tất cả vai trò' },
            { value: 'student', label: 'Học viên' },
            { value: 'staff', label: 'Quản trị (staff)' },
          ]}
        />
        <Select
          id="user-status"
          label="Trạng thái tài khoản"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | 'active' | 'disabled');
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'Tất cả trạng thái' },
            { value: 'active', label: 'Đang hoạt động' },
            { value: 'disabled', label: 'Bị khóa' },
          ]}
        />
        <Select
          id="user-method"
          label="Cách đăng nhập"
          value={methodFilter}
          onChange={(e) => {
            setMethodFilter(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'Tất cả cách' },
            ...['google.com', 'github.com', 'facebook.com', 'password'].map((value) => ({
              value,
              label: vi(value),
            })),
            { value: 'invite', label: 'Mã mời' },
          ]}
        />
        <Select
          id="user-plan"
          label="Gói"
          value={planFilter}
          onChange={(e) => {
            setPlanFilter(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'Tất cả gói' },
            ...['free', 'pro', 'enterprise'].map((value) => ({ value, label: vi(value) })),
          ]}
        />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Không có tài khoản nào khớp"
          description="Hãy xóa bộ lọc hoặc mời học viên mới."
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">
                  <button type="button" className="sort-btn" onClick={() => toggleSort('name')}>
                    Học viên {arrow('name')}
                  </button>
                </th>
                <th scope="col">
                  <button type="button" className="sort-btn" onClick={() => toggleSort('role')}>
                    Vai trò {arrow('role')}
                  </button>
                  <br />
                  <button type="button" className="sort-btn" onClick={() => toggleSort('status')}>
                    Trạng thái {arrow('status')}
                  </button>
                </th>
                <th scope="col">
                  Cách đăng nhập
                  <br />
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort('lastLoginAt')}
                  >
                    Gần nhất {arrow('lastLoginAt')}
                  </button>
                </th>
                <th scope="col">
                  <button type="button" className="sort-btn" onClick={() => toggleSort('plan')}>
                    Gói {arrow('plan')}
                  </button>
                </th>
                <th scope="col">
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort('solvedCount')}
                  >
                    Đã giải {arrow('solvedCount')}
                  </button>
                  <br />
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort('activeMinutes')}
                  >
                    Phút học {arrow('activeMinutes')}
                  </button>
                </th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td>
                    <Link href={`/admin/users/${encodeURIComponent(u.id)}`} className="link">
                      <strong>{u.name}</strong>
                    </Link>
                    <div className="small muted">{u.account?.email ?? u.id}</div>
                    {u.handle && <div className="small muted">@{u.handle}</div>}
                    {u.organization && <div className="small muted">{u.organization}</div>}
                  </td>
                  <td>
                    <Badge
                      label={u.role === 'staff' ? 'Quản trị' : 'Học viên'}
                      tone={u.role === 'staff' ? 'warning' : 'neutral'}
                    />
                    <br />
                    <Badge
                      label={u.disabled ? 'Bị khóa' : 'Đang hoạt động'}
                      tone={u.disabled ? 'danger' : 'success'}
                    />
                  </td>
                  <td className="small">
                    {u.account ? u.account.signInMethods.map(vi).join(', ') || 'Mã mời' : '—'}
                    <div className="muted">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('vi-VN') : '—'}
                    </div>
                  </td>
                  <td>{u.account ? <PlanCell plan={u.account.plan} /> : '—'}</td>
                  <td>
                    <strong>{u.solvedCount}</strong> lab
                    <div className="small muted">{u.activeMinutes ?? 0} phút</div>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <Button
                        variant="secondary"
                        className="btn-sm"
                        disabled={action.busy || !u.account}
                        aria-label={`Đổi gói của ${u.name}`}
                        onClick={() => {
                          action.clear();
                          setPlanFor({ name: u.name, plan: u.account!.plan });
                        }}
                      >
                        Đổi gói
                      </Button>
                      <Button
                        variant={u.disabled ? 'secondary' : 'danger'}
                        className="btn-sm"
                        disabled={action.busy || !me.data || me.data.id === u.id}
                        title={
                          me.data?.id === u.id ? 'Không thể tự khóa tài khoản của mình' : undefined
                        }
                        aria-label={`${u.disabled ? 'Mở khóa' : 'Khóa'} ${u.name}`}
                        onClick={() => setLockFor(u)}
                      >
                        {u.disabled ? 'Mở khóa' : 'Khóa'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />

      <PlanModal target={planFor} action={action} onClose={() => setPlanFor(null)} />
      <ConfirmDialog
        open={Boolean(recoveryTarget)}
        title="Hoàn tất xóa tài khoản?"
        description={`Tiếp tục xóa dữ liệu và danh tính còn lại của tài khoản ${recoveryTarget ?? ''}. Thao tác không thể hoàn tác.`}
        confirmLabel="Hoàn tất xóa"
        tone="danger"
        busy={recoveryBusy}
        errorMessage={recoveryError}
        onConfirm={() => void completeDeletion()}
        onCancel={() => {
          if (!recoveryBusy) setRecoveryTarget(null);
        }}
      />
      <ConfirmDialog
        open={Boolean(lockFor)}
        title={`${lockFor?.disabled ? 'Mở khóa' : 'Khóa'} ${lockFor?.name ?? ''}?`}
        description={
          lockFor?.disabled
            ? 'Học viên đăng nhập lại được. Tiến độ và ghi chú vẫn còn nguyên.'
            : 'Học viên bị đăng xuất ở mọi nơi và không đăng nhập lại được cho đến khi bạn mở khóa. Tiến độ vẫn được giữ.'
        }
        confirmLabel={lockFor?.disabled ? 'Mở khóa' : 'Khóa tài khoản'}
        tone={lockFor?.disabled ? 'primary' : 'danger'}
        busy={action.busy}
        onConfirm={() => void toggleLock()}
        onCancel={() => setLockFor(null)}
      />
    </section>
  );
}
