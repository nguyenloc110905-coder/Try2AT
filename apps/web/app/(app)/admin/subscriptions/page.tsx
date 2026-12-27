'use client';
import Link from 'next/link';
import { useState } from 'react';
import Notice from '@/components/admin/Notice';
import PlanModal from '@/components/admin/PlanModal';
import { useAdminAction } from '@/components/admin/use-admin-action';
import Badge from '@/components/Badge';
import Button from '@/components/Button';
import Card from '@/components/Card';
import EmptyState from '@/components/EmptyState';
import InlineError from '@/components/InlineError';
import PageTitle from '@/components/PageTitle';
import Select from '@/components/Select';
import Skeleton from '@/components/Skeleton';
import TextInput from '@/components/TextInput';
import type { AdminPlan, AdminSubscriptionsResponse } from '@/lib/admin-control-types';
import { useApi } from '@/lib/use-api';
import { vi } from '../../../../lib/admin-vi';

export default function AdminSubscriptionsPage() {
  const { data, loading, error, reload } =
    useApi<AdminSubscriptionsResponse>('/admin/subscriptions');
  const action = useAdminAction(reload);
  const [planFor, setPlanFor] = useState<{ name: string; plan: AdminPlan } | null>(null);
  const [query, setQuery] = useState('');
  const [plan, setPlan] = useState('all');

  if (loading && !data) return <Skeleton lines={6} />;
  if (error) return <InlineError message={error.message} onRetry={() => void reload()} />;
  if (!data) return null;

  const q = query.trim().toLowerCase();
  const rows = data.rows.filter(
    (r) =>
      (plan === 'all' ||
        (plan === 'attention'
          ? r.status === 'expired' || r.status === 'past_due'
          : r.effectivePlan === plan)) &&
      (!q || `${r.userName} ${r.uid} ${r.email ?? ''}`.toLowerCase().includes(q)),
  );

  return (
    <section aria-labelledby="sub-title" className="stack">
      <div className="page-head">
        <PageTitle id="sub-title" className="h-page" text="Gói nâng cấp" />
      </div>
      {!planFor && <Notice notice={action.notice} />}
      <div className="grid-4">
        <Card>
          <div className="muted small">Pro</div>
          <strong>{data.summary.pro}</strong>
        </Card>
        <Card>
          <div className="muted small">Enterprise</div>
          <strong>{data.summary.enterprise}</strong>
        </Card>
        <Card>
          <div className="muted small">Hết hạn trong 7 ngày</div>
          <strong>{data.summary.expiringSoon}</strong>
        </Card>
        <Card>
          <div className="muted small">Hết hạn hoặc chưa trả</div>
          <strong>{data.summary.needsAttention}</strong>
        </Card>
      </div>
      <div className="filters">
        <TextInput
          id="sub-q"
          label="Tìm kiếm"
          placeholder="Tên, email hoặc ID"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select
          id="sub-plan"
          label="Hiển thị"
          value={plan}
          onChange={(e) => setPlan(e.target.value)}
          options={[
            { value: 'all', label: 'Tất cả' },
            { value: 'pro', label: 'Pro' },
            { value: 'enterprise', label: 'Enterprise' },
            { value: 'free', label: 'Miễn phí' },
            { value: 'attention', label: 'Hết hạn hoặc chưa trả' },
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          title="Không có gói nào"
          description="Tài khoản chưa từng có gói hay lượt thi không hiện ở đây. Mở một học viên để cấp."
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Học viên</th>
                <th scope="col">Gói</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Hết hạn</th>
                <th scope="col">Nguồn</th>
                <th scope="col">Lượt thi</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.uid}>
                  <td>
                    <Link
                      className="link"
                      href={`/admin/users/${encodeURIComponent(r.uid)}?tab=plan`}
                    >
                      {r.userName}
                    </Link>
                    <div className="small muted">{r.email ?? r.uid}</div>
                  </td>
                  <td>{vi(r.plan)}</td>
                  <td>
                    <Badge
                      label={vi(r.status)}
                      tone={r.status === 'active' ? 'success' : 'warning'}
                    />
                  </td>
                  <td className="small muted">
                    {r.currentPeriodEnd
                      ? new Date(r.currentPeriodEnd).toLocaleDateString('vi-VN')
                      : '—'}
                  </td>
                  <td className="small">{r.provider ? vi(r.provider) : '—'}</td>
                  <td className="small">
                    {r.vouchers.tcwa} / {r.vouchers.tcwp} / {r.vouchers.tcae}
                  </td>
                  <td>
                    <Button
                      variant="secondary"
                      className="btn-sm"
                      disabled={action.busy}
                      aria-label={`Đổi gói của ${r.userName}`}
                      onClick={() => {
                        action.clear();
                        setPlanFor({ name: r.userName, plan: r });
                      }}
                    >
                      Đổi gói
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <PlanModal target={planFor} action={action} onClose={() => setPlanFor(null)} />
    </section>
  );
}
