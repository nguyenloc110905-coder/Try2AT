'use client';
import type { AdminUserControl, ExamTier } from '../../lib/admin-control-types';
import { api } from '../../lib/api';
import Badge from '../Badge';
import Button from '../Button';
import Notice from './Notice';
import PlanForm, { isStripeRunning } from './PlanForm';
import { useAdminAction } from './use-admin-action';
import { vi } from '../../lib/admin-vi';

const TIERS: ExamTier[] = ['tcwa', 'tcwp', 'tcae'];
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
  const stripeRunning = isStripeRunning(plan);

  return (
    <div className="stack">
      <Notice notice={notice} />
      <div className="admin-grid-2">
        <section className="panel" aria-labelledby="pl-plan">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 id="pl-plan" className="h-panel" style={{ margin: 0 }}>
              Gói: {vi(plan.plan)}
            </h2>
            <Badge
              label={vi(plan.status)}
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
              ? 'Không có gói trả phí.'
              : plan.currentPeriodEnd
                ? `${stripeRunning ? 'Kỳ hiện tại kết thúc' : 'Hết hạn'} ${new Date(plan.currentPeriodEnd).toLocaleString('vi-VN')}.`
                : 'Không có ngày hết hạn.'}{' '}
            {plan.provider ? `Nguồn: ${vi(plan.provider)}.` : ''}
          </p>
          <PlanForm plan={plan} busy={busy} run={run} />
        </section>

        <section className="panel" aria-labelledby="pl-vouchers">
          <h2 id="pl-vouchers" className="h-panel">
            Lượt thi
          </h2>
          <ul className="labs">
            {TIERS.map((tier) => (
              <li key={tier} className="lab-row">
                <span>
                  <strong>{tier.toUpperCase()}</strong> · {plan.vouchers[tier]} còn lại
                </span>
                <span className="row" style={{ gap: 6 }}>
                  {([-1, 1] as const).map((delta) => (
                    <Button
                      key={delta}
                      variant="secondary"
                      aria-label={`${delta > 0 ? 'Thêm' : 'Bớt'} một lượt thi ${tier.toUpperCase()}`}
                      disabled={busy || plan.vouchers[tier] + delta < 0}
                      onClick={() =>
                        void run(
                          () => api(`${base}/vouchers`, { method: 'POST', body: { tier, delta } }),
                          `${delta > 0 ? 'Đã thêm' : 'Đã bớt'} một lượt thi ${tier.toUpperCase()}.`,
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
                Chưa được thi lại cho đến{' '}
                {new Date(plan.retakeCooldownUntil).toLocaleString('vi-VN')}.
              </p>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() =>
                  void run(
                    () => api(`${base}/cooldown/clear`, { method: 'POST', body: {} }),
                    'Đã bỏ thời gian chờ thi lại.',
                  )
                }
              >
                Cho thi lại ngay
              </Button>
            </div>
          )}
          <h3 className="h-panel" style={{ marginTop: 20 }}>
            Lần thi ({data.exams.length})
          </h3>
          {data.exams.length === 0 ? (
            <p className="muted small">Chưa thi lần nào.</p>
          ) : (
            <ul className="labs">
              {data.exams.map((x) => (
                <li key={x.id} className="lab-row">
                  <div>
                    <strong>{x.tierTitle}</strong>
                    <div className="small muted">
                      {new Date(x.startedAt).toLocaleString('vi-VN')}
                    </div>
                  </div>
                  <Badge
                    label={`${vi(x.status)} · ${x.scorePct}%`}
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
