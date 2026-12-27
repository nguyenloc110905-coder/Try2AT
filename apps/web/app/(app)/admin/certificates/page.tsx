'use client';
import { useState } from 'react';
import CertificateTable from '@/components/admin/CertificateTable';
import Notice from '@/components/admin/Notice';
import { useAdminAction } from '@/components/admin/use-admin-action';
import EmptyState from '@/components/EmptyState';
import InlineError from '@/components/InlineError';
import PageTitle from '@/components/PageTitle';
import Pagination from '@/components/Pagination';
import Select from '@/components/Select';
import Skeleton from '@/components/Skeleton';
import TextInput from '@/components/TextInput';
import type { AdminCertificate } from '@/lib/admin-control-types';
import { useApi } from '@/lib/use-api';

const PAGE_SIZE = 25;

export default function AdminCertificatesPage() {
  const { data, loading, error, reload } = useApi<{ certificates: AdminCertificate[] }>(
    '/admin/certificates',
  );
  const { busy, notice, run } = useAdminAction(reload);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);

  if (loading && !data) return <Skeleton lines={6} />;
  if (error) return <InlineError message={error.message} onRetry={() => void reload()} />;
  if (!data) return null;

  const q = query.trim().toLowerCase();
  const rows = data.certificates.filter(
    (c) =>
      (status === 'all' || c.revoked === (status === 'revoked')) &&
      (!q || `${c.id} ${c.userName ?? ''} ${c.uid} ${c.pathTitle}`.toLowerCase().includes(q)),
  );
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages);

  return (
    <section aria-labelledby="cert-title" className="stack">
      <div className="page-head">
        <PageTitle id="cert-title" className="h-page" text="Chứng chỉ" />
      </div>
      <Notice notice={notice} />
      <div className="filters">
        <TextInput
          id="cert-q"
          label="Tìm kiếm"
          placeholder="Mã, người nhận hoặc lộ trình"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select
          id="cert-status"
          label="Hiển thị"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: 'all', label: 'Tất cả' },
            { value: 'valid', label: 'Còn hiệu lực' },
            { value: 'revoked', label: 'Đã thu hồi' },
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          title="Không có chứng chỉ nào"
          description="Muốn cấp chứng chỉ, hãy mở một học viên và vào mục Chứng chỉ."
        />
      ) : (
        <>
          <CertificateTable
            certificates={rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)}
            busy={busy}
            run={run}
            showHolder
          />
          <Pagination page={current} totalPages={pages} onPageChange={setPage} />
        </>
      )}
    </section>
  );
}
