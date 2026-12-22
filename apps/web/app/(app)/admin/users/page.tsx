'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import Badge from '../../../../components/Badge';
import EmptyState from '../../../../components/EmptyState';
import InlineError from '../../../../components/InlineError';
import Pagination from '../../../../components/Pagination';
import Select from '../../../../components/Select';
import Skeleton from '../../../../components/Skeleton';
import TextInput from '../../../../components/TextInput';
import type { AdminUserRow } from '../../../../lib/admin-types';
import { useApi } from '../../../../lib/use-api';

type SortKey = 'name' | 'role' | 'status' | 'solvedCount' | 'activeMinutes' | 'lastLoginAt';
const PAGE_SIZE = 15;

/**
 * SCR-11 / ADM-007 / ADM-008 / ADM-009 / ADM-018:
 * Searchable, filterable, sortable, paginated learner management table with CSV export.
 */
export default function AdminUsersPage() {
  const { data, loading, error, reload } = useApi<AdminUserRow[]>('/admin/users');
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'student' | 'staff'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('solvedCount');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (data ?? []).filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter === 'disabled' && !u.disabled) return false;
      if (statusFilter === 'active' && u.disabled) return false;
      if (q) {
        const hay = `${u.name} ${u.id} ${u.handle ?? ''} ${u.organization ?? ''}`.toLowerCase();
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
  }, [data, query, roleFilter, statusFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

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
    return <InlineError message={error.message} onRetry={() => void reload()} retryLabel="Retry" />;
  }

  return (
    <section aria-labelledby="adm-users-title" className="stack">
      <div className="page-head">
        <div>
          <PageTitle id="adm-users-title" className="h-page" text="Learners &amp; Accounts" />
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            {filtered.length} matching account(s) out of {(data ?? []).length} total
          </p>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <a href="/api/admin/users/export.csv" className="btn btn-secondary" download>
            Export progress CSV
          </a>
          <Link href="/admin/invites" className="btn btn-primary">
            + Invite learners
          </Link>
        </div>
      </div>

      <div className="filters">
        <TextInput
          id="user-search"
          label="Search learner"
          placeholder="Name, ID, handle, or org…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
        <Select
          id="user-role"
          label="Role"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value as 'all' | 'student' | 'staff');
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All roles' },
            { value: 'student', label: 'Student' },
            { value: 'staff', label: 'Instructor / Staff' },
          ]}
        />
        <Select
          id="user-status"
          label="Account status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | 'active' | 'disabled');
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'active', label: 'Active' },
            { value: 'disabled', label: 'Disabled' },
          ]}
        />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No matching accounts"
          description="Try clearing search filters or invite new learners to the cohort."
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">
                  <button type="button" className="sort-btn" onClick={() => toggleSort('name')}>
                    Learner {arrow('name')}
                  </button>
                </th>
                <th scope="col">UID / Handle</th>
                <th scope="col">
                  <button type="button" className="sort-btn" onClick={() => toggleSort('role')}>
                    Role {arrow('role')}
                  </button>
                </th>
                <th scope="col">
                  <button type="button" className="sort-btn" onClick={() => toggleSort('status')}>
                    Status {arrow('status')}
                  </button>
                </th>
                <th scope="col">
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort('solvedCount')}
                  >
                    Solved {arrow('solvedCount')}
                  </button>
                </th>
                <th scope="col">
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort('activeMinutes')}
                  >
                    Active min {arrow('activeMinutes')}
                  </button>
                </th>
                <th scope="col">
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort('lastLoginAt')}
                  >
                    Last login {arrow('lastLoginAt')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td>
                    <Link href={`/admin/users/${encodeURIComponent(u.id)}`} className="link">
                      <strong>{u.name}</strong>
                    </Link>
                    {u.organization && <div className="small muted">{u.organization}</div>}
                  </td>
                  <td>
                    <code className="small">{u.id}</code>
                    {u.handle && <div className="small muted">@{u.handle}</div>}
                  </td>
                  <td>
                    <Badge
                      label={u.role === 'staff' ? 'Instructor' : 'Student'}
                      tone={u.role === 'staff' ? 'warning' : 'neutral'}
                    />
                  </td>
                  <td>
                    <Badge
                      label={u.disabled ? 'Disabled' : 'Active'}
                      tone={u.disabled ? 'danger' : 'success'}
                    />
                  </td>
                  <td>
                    <strong>{u.solvedCount}</strong>
                  </td>
                  <td>{u.activeMinutes ?? 0}m</td>
                  <td className="small muted">
                    {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />
    </section>
  );
}
