'use client';
import { useState, type FormEvent } from 'react';
import type { AdminUserControl, ExamTier } from '../../lib/admin-control-types';
import { api } from '../../lib/api';
import type { BillingPlanId } from '../../lib/types';
import Badge from '../Badge';
import Button from '../Button';
import Select from '../Select';
import TextInput from '../TextInput';
import Notice from './Notice';
import { useAdminAction } from './use-admin-action';

const TIERS: ExamTier[] = ['tcwa', 'tcwp', 'tcae'];
const DAY = 86_400_000;

const toDateInput = (ts: number) => {
  const d = new Date(ts);
  return new Date(ts - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

/** Upgrade plan with its end date, exam vouchers and exam history of one account. */
export default function PlanPanel({
  data,
  reload,
}: {
  data: AdminUserControl;
  reload: () => unknown;
}) {
  const { plan } = data;
  const base = `/admin/users/${encodeURIComponent(data.profile.id)}`;
  const { busy, notice, run } = useAdminAction(reload);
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

  const stripeRunning =
    plan.provider === 'stripe' && plan.hasSubscription && plan.status !== 'canceled';

  function savePlan(e: FormEvent) {
    e.preventDefault();
    void run(
      () =>
        api(`${base}/plan`, {
          method: 'PUT',
          body: {
            plan: next,
            // The chosen day is included in full, in the operator's own time zone.
            until: next === 'free' || forever ? null : new Date(`${until}T23:59:59`).getTime(),
            ...(next === 'enterprise' ? { seatLimit: Number(seats) } : {}),
            ...(override ? { overrideStripe: true } : {}),
          },
        }),
      `Plan is now ${next}.`,
    );
  }

  return (
    <div className="stack">
      <Notice notice={notice} />
      <div className="admin-grid-2">
        <section className="panel" aria-labelledby="pl-plan">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 id="pl-plan" className="h-panel" style={{ margin: 0 }}>
              Plan: {plan.plan}
            </h2>
            <Badge
              label={plan.status}
              tone={
                plan.status === 'expired' || plan.status === 'past_due'
                  ? 'warning'
                  : plan.plan === 'free'
                    ? 'neutral'
                    : 'success'
              }
            />
          </div>
          <p className="muted small">
            {plan.plan === 'free'
              ? 'No paid access.'
              : plan.currentPeriodEnd
                ? `${stripeRunning ? 'Current period ends' : 'Ends'} ${new Date(plan.currentPeriodEnd).toLocaleString()}.`
                : 'No end date.'}{' '}
            {plan.provider ? `Source: ${plan.provider}.` : ''}
          </p>
          <form onSubmit={savePlan} className="stack">
            <Select
              id="pl-next"
              label="Set plan"
              required
              value={next}
              onChange={(e) => setNext(e.target.value as BillingPlanId)}
              options={[
                { value: 'free', label: 'Free' },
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
                  No end date
                </label>
                {!forever && (
                  <TextInput
                    id="pl-until"
                    label="Last day"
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
                label="Seats"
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
                Stripe still charges this learner. Change the plan here anyway.
              </label>
            )}
            <div>
              <Button type="submit" disabled={busy || (stripeRunning && !override)}>
                Save plan
              </Button>
            </div>
          </form>
        </section>

        <section className="panel" aria-labelledby="pl-vouchers">
          <h2 id="pl-vouchers" className="h-panel">
            Exam vouchers
          </h2>
          <ul className="labs">
            {TIERS.map((tier) => (
              <li key={tier} className="lab-row">
                <span>
                  <strong>{tier.toUpperCase()}</strong> · {plan.vouchers[tier]} left
                </span>
                <span className="row" style={{ gap: 6 }}>
                  {([-1, 1] as const).map((delta) => (
                    <Button
                      key={delta}
                      variant="secondary"
                      aria-label={`${delta > 0 ? 'Add' : 'Remove'} one ${tier.toUpperCase()} voucher`}
                      disabled={busy || plan.vouchers[tier] + delta < 0}
                      onClick={() =>
                        void run(
                          () => api(`${base}/vouchers`, { method: 'POST', body: { tier, delta } }),
                          `${tier.toUpperCase()} voucher ${delta > 0 ? 'added' : 'removed'}.`,
                        )
                      }
                    >
                      {delta > 0 ? '+1' : '−1'}
                    </Button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          {plan.retakeCooldownUntil && plan.retakeCooldownUntil > Date.now() && (
            <div className="stack" style={{ marginTop: 12 }}>
              <p className="small muted" style={{ margin: 0 }}>
                Cannot retake an exam until {new Date(plan.retakeCooldownUntil).toLocaleString()}.
              </p>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() =>
                  void run(
                    () => api(`${base}/cooldown/clear`, { method: 'POST', body: {} }),
                    'Retake wait removed.',
                  )
                }
              >
                Allow retake now
              </Button>
            </div>
          )}
          <h3 className="h-panel" style={{ marginTop: 20 }}>
            Exam attempts ({data.exams.length})
          </h3>
          {data.exams.length === 0 ? (
            <p className="muted small">No attempts yet.</p>
          ) : (
            <ul className="labs">
              {data.exams.map((x) => (
                <li key={x.id} className="lab-row">
                  <div>
                    <strong>{x.tierTitle}</strong>
                    <div className="small muted">{new Date(x.startedAt).toLocaleString()}</div>
                  </div>
                  <Badge
                    label={`${x.status.replace('_', ' ')} · ${x.scorePct}%`}
                    tone={x.status === 'passed' ? 'success' : 'neutral'}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
