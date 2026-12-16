'use client';
import Link from 'next/link';
import { useState } from 'react';
import Badge from '../../../../components/Badge';
import DataTable, { type DataColumn } from '../../../../components/DataTable';
import InlineError from '../../../../components/InlineError';
import Select from '../../../../components/Select';
import Skeleton from '../../../../components/Skeleton';
import TextInput from '../../../../components/TextInput';
import { useApi } from '../../../../lib/use-api';
import { formatRoleLabel } from '../../../../lib/ux-copy';

interface AdminUser {
  id: string;
  name: string;
  role: 'student' | 'staff';
  solvedCount: number;
  lastLoginAt?: number;
}

/** ADM-007/008/009: Danh sách người học kèm tìm kiếm và lọc vai trò. */
export default function AdminUsersPage() {
  const { data, loading, error, reload } = useApi<AdminUser[]>('/admin/users');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<'all' | 'student' | 'staff'>('all');

  if (loading) return <Skeleton lines={5} />;
  if (error)
    return <InlineError message={error.message} onRetry={reload} retryLabel="Tải lại danh sách" />;

  const q = query.trim().toLowerCase();
  const filtered = (data ?? []).filter((u) => {
    if (role !== 'all' && u.role !== role) return false;
    if (q && !u.name.toLowerCase().includes(q) && !u.id.toLowerCase().includes(q)) return false;
    return true;
  });

  const columns: DataColumn<AdminUser>[] = [
    {
      key: 'name',
      header: 'Người học',
      render: (u) => <Link href={`/admin/users/${u.id}`}>{u.name}</Link>,
    },
    { key: 'id', header: 'ID', render: (u) => <code>{u.id}</code> },
    {
      key: 'role',
      header: 'Vai trò',
      render: (u) => (
        <Badge label={formatRoleLabel(u.role)} tone={u.role === 'staff' ? 'warning' : 'neutral'} />
      ),
    },
    { key: 'solved', header: 'Đã giải', render: (u) => u.solvedCount },
    {
      key: 'lastLogin',
      header: 'Đăng nhập cuối',
      render: (u) => (u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('vi-VN') : '—'),
    },
  ];

  return (
    <section aria-labelledby="adm-users-title">
      <h1 id="adm-users-title" className="h-page">
        Danh sách người học
      </h1>
      <div className="filters">
        <TextInput
          id="user-search"
          label="Tìm kiếm"
          placeholder="Tên hoặc ID…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select
          id="user-role"
          label="Vai trò"
          value={role}
          onChange={(e) => setRole(e.target.value as 'all' | 'student' | 'staff')}
          options={[
            { value: 'all', label: 'Tất cả' },
            { value: 'student', label: 'Người học' },
            { value: 'staff', label: 'Giảng viên' },
          ]}
        />
      </div>
      <DataTable
        columns={columns}
        rows={filtered}
        keyOf={(u) => u.id}
        emptyTitle="Không có người học phù hợp"
        emptyDescription="Thử đổi từ khoá tìm kiếm hoặc chọn bộ lọc vai trò khác."
      />
    </section>
  );
}
