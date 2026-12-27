'use client';
import Link from 'next/link';
import { useState } from 'react';
import Badge from '@/components/Badge';
import Card from '@/components/Card';
import EmptyState from '@/components/EmptyState';
import InlineError from '@/components/InlineError';
import PageTitle from '@/components/PageTitle';
import Select from '@/components/Select';
import Skeleton from '@/components/Skeleton';
import TextInput from '@/components/TextInput';
import type { AdminSubscriptionsResponse } from '@/lib/admin-control-types';
import { useApi } from '@/lib/use-api';

export default function AdminSubscriptionsPage() {
  const { data, loading, error, reload } =
    useApi<AdminSubscriptionsResponse>('/admin/subscriptions');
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
        <PageTitle id="sub-title" className="h-page" text="Plans" />
      </div>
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
          <div className="muted small">Ending within 7 days</div>
          <strong>{data.summary.expiringSoon}</strong>
        </Card>
        <Card>
          <div className="muted small">Expired or unpaid</div>
          <strong>{data.summary.needsAttention}</strong>
        </Card>
      </div>
      <div className="filters">
        <TextInput
          id="sub-q"
          label="Search"
          placeholder="Name, email or ID"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select
          id="sub-plan"
          label="Show"
          value={plan}
          onChange={(e) => setPlan(e.target.value)}
          options={[
            { value: 'all', label: 'All' },
            { value: 'pro', label: 'Pro' },
            { value: 'enterprise', label: 'Enterprise' },
            { value: 'free', label: 'Free' },
            { value: 'attention', label: 'Expired or unpaid' },
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          title="No plans to show"
          description="Accounts that never had a plan or voucher are not listed. Open a learner to give one."
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Learner</th>
                <th scope="col">Plan</th>
                <th scope="col">Status</th>
                <th scope="col">Ends</th>
                <th scope="col">Source</th>
                <th scope="col">Vouchers</th>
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
                  <td>{r.plan}</td>
                  <td>
                    <Badge label={r.status} tone={r.status === 'active' ? 'success' : 'warning'} />
                  </td>
                  <td className="small muted">
                    {r.currentPeriodEnd ? new Date(r.currentPeriodEnd).toLocaleDateString() : '—'}
                  </td>
                  <td className="small">{r.provider ?? '—'}</td>
                  <td className="small">
                    {r.vouchers.tcwa} / {r.vouchers.tcwp} / {r.vouchers.tcae}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
