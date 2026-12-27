'use client';
import { useState, type FormEvent } from 'react';
import type { AdminPlan } from '../../lib/admin-control-types';
import { vi } from '../../lib/admin-vi';
import { api } from '../../lib/api';
import type { BillingPlanId } from '../../lib/types';
import Button from '../Button';
import Select from '../Select';
import TextInput from '../TextInput';
import type { useAdminAction } from './use-admin-action';

const DAY = 86_400_000;

const toDateInput = (ts: number) => {
  const d = new Date(ts);
  return new Date(ts - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

export const isStripeRunning = (plan: AdminPlan) =>
  plan.provider === 'stripe' && plan.hasSubscription && plan.status !== 'canceled';

/** Changes one account's plan and end date. */
export default function PlanForm({
  plan,
  busy,
  run,
}: {
  plan: AdminPlan;
} & Pick<ReturnType<typeof useAdminAction>, 'busy' | 'run'>) {
  const [next, setNext] = useState<BillingPlanId>(plan.plan);
  const [forever, setForever] = useState(plan.plan !== 'free' && !plan.currentPeriodEnd);
  const [until, setUntil] = useState(
    toDateInput(
      plan.currentPeriodEnd && plan.currentPeriodEnd > Date.now()
        ? plan.currentPeriodEnd
        : Date.now() + 30 * DAY,
    ),
  );
  const [seats, setSeats] = useState(String(plan.seatLimit ?? 25));
  const [override, setOverride] = useState(false);

  const stripeRunning = isStripeRunning(plan);

  function savePlan(e: FormEvent) {
    e.preventDefault();
    void run(
      () =>
        api(`/admin/users/${encodeURIComponent(plan.uid)}/plan`, {
          method: 'PUT',
          body: {
            plan: next,
            // The chosen day is included in full, in the operator's own time zone.
            until: next === 'free' || forever ? null : new Date(`${until}T23:59:59`).getTime(),
            ...(next === 'enterprise' ? { seatLimit: Number(seats) } : {}),
            ...(override ? { overrideStripe: true } : {}),
          },
        }),
      `Gói hiện tại: ${vi(next)}.`,
    );
  }

  return (
    <form onSubmit={savePlan} className="stack">
      <Select
        id="pl-next"
        label="Gói mới"
        required
        value={next}
        onChange={(e) => setNext(e.target.value as BillingPlanId)}
        options={[
          { value: 'free', label: 'Miễn phí' },
          { value: 'pro', label: 'Pro' },
          { value: 'enterprise', label: 'Enterprise' },
        ]}
      />
      {next !== 'free' && (
        <>
          <label className="row" style={{ gap: 8 }}>
            <input
              type="checkbox"
              checked={forever}
              onChange={(e) => setForever(e.target.checked)}
            />
            Không có ngày hết hạn
          </label>
          {!forever && (
            <TextInput
              id="pl-until"
              label="Ngày cuối"
              type="date"
              required
              min={toDateInput(Date.now())}
              value={until}
              onChange={(e) => setUntil(e.target.value)}
            />
          )}
        </>
      )}
      {next === 'enterprise' && (
        <TextInput
          id="pl-seats"
          label="Số chỗ"
          type="number"
          required
          min={1}
          max={500}
          value={seats}
          onChange={(e) => setSeats(e.target.value)}
        />
      )}
      {stripeRunning && (
        <label className="row small" style={{ gap: 8 }}>
          <input
            type="checkbox"
            checked={override}
            onChange={(e) => setOverride(e.target.checked)}
          />
          Stripe vẫn đang thu tiền học viên này. Vẫn đổi gói tại đây.
        </label>
      )}
      <div>
        <Button type="submit" disabled={busy || (stripeRunning && !override)}>
          Lưu gói
        </Button>
      </div>
    </form>
  );
}
