/**
 * @module apps/portal/entitlements
 *
 * Centralized server-side commercial entitlement & exam access enforcement helpers.
 */
import type { BillingPlanId, EntitlementRecord, ExamTierId } from '../../core/store.ts';
import { HttpError } from './http.ts';

export type PlanCheckResult =
  | { ok: true }
  | {
      ok: false;
      status: 403;
      code: 'pro_required' | 'enterprise_required';
      error: string;
    };

export type ExamAccessResult =
  | { ok: true; bypassed: boolean }
  | {
      ok: false;
      status: 402 | 429;
      code: 'voucher_required' | 'retake_cooldown';
      error: string;
      retryAfterSeconds?: number;
    };

export const PLAN_RANK: Record<BillingPlanId, number> = {
  free: 0,
  pro: 1,
  enterprise: 2,
};

/**
 * Determine whether commercial plan/voucher entitlements should be enforced.
 * - `staff` accounts always bypass commercial gates.
 * - In `NODE_ENV === 'production'`, enforcement is ALWAYS active for non-staff users.
 * - In non-production environments, enforcement is active by default unless `DEV_BYPASS_ENTITLEMENTS === '1'`.
 */
export function shouldEnforceEntitlements(
  userRole: 'student' | 'staff' | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (userRole === 'staff') return false;
  if (env.NODE_ENV === 'production') return true;
  return env.DEV_BYPASS_ENTITLEMENTS !== '1';
}

/**
 * A paid period that has ended. Stripe subscriptions are left to Stripe's own lifecycle webhooks,
 * because renewals do not move `currentPeriodEnd` here.
 */
export function isPlanExpired(
  entitlement: EntitlementRecord | null | undefined,
  now = Date.now(),
): boolean {
  return Boolean(
    entitlement &&
    entitlement.plan !== 'free' &&
    entitlement.provider !== 'stripe' &&
    entitlement.currentPeriodEnd &&
    entitlement.currentPeriodEnd <= now,
  );
}

export function effectivePlanFor(
  entitlement: EntitlementRecord | null | undefined,
  now = Date.now(),
): BillingPlanId {
  if (!entitlement || isPlanExpired(entitlement, now)) return 'free';
  if (entitlement.status === 'active' || entitlement.status === 'trialing') {
    return entitlement.plan;
  }
  return 'free';
}

export function requirePlan(
  entitlement: EntitlementRecord | null | undefined,
  minPlan: BillingPlanId,
  ctx: {
    userRole?: 'student' | 'staff';
    env?: NodeJS.ProcessEnv;
    featureLabel?: string;
  } = {},
): PlanCheckResult {
  if (minPlan === 'free') return { ok: true };
  if (!shouldEnforceEntitlements(ctx.userRole, ctx.env)) return { ok: true };

  const current = effectivePlanFor(entitlement);
  if (PLAN_RANK[current] >= PLAN_RANK[minPlan]) {
    return { ok: true };
  }

  const label = ctx.featureLabel ? ` to access ${ctx.featureLabel}` : '';
  if (minPlan === 'enterprise') {
    return {
      ok: false,
      status: 403,
      code: 'enterprise_required',
      error: `Enterprise plan required${label}.`,
    };
  }
  return {
    ok: false,
    status: 403,
    code: 'pro_required',
    error: `Pro plan required${label}.`,
  };
}

export function assertPlan(
  entitlement: EntitlementRecord | null | undefined,
  minPlan: BillingPlanId,
  ctx: {
    userRole?: 'student' | 'staff';
    env?: NodeJS.ProcessEnv;
    featureLabel?: string;
    errorMessage?: string;
  } = {},
): void {
  const res = requirePlan(entitlement, minPlan, ctx);
  if (!res.ok) {
    throw new HttpError(res.status, ctx.errorMessage ?? res.error, res.code, {
      requiredPlan: minPlan,
      currentPlan: effectivePlanFor(entitlement),
      upgradeUrl: '/billing',
    });
  }
}

export function checkExamAccess(
  entitlement: EntitlementRecord | null | undefined,
  tier: ExamTierId,
  now = Date.now(),
  ctx: {
    userRole?: 'student' | 'staff';
    env?: NodeJS.ProcessEnv;
  } = {},
): ExamAccessResult {
  if (!shouldEnforceEntitlements(ctx.userRole, ctx.env)) {
    return { ok: true, bypassed: true };
  }

  if (entitlement?.retakeCooldownUntil && entitlement.retakeCooldownUntil > now) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((entitlement.retakeCooldownUntil - now) / 1000),
    );
    return {
      ok: false,
      status: 429,
      code: 'retake_cooldown',
      error: `Exam retake cooldown is active. Please wait before starting another ${tier.toUpperCase()} exam attempt.`,
      retryAfterSeconds,
    };
  }

  const count = entitlement?.vouchers?.[tier] ?? 0;
  if (count < 1) {
    return {
      ok: false,
      status: 402,
      code: 'voucher_required',
      error: `A valid ${tier.toUpperCase()} exam voucher is required to start this certification exam. Purchase a voucher on /billing.`,
    };
  }

  return { ok: true, bypassed: false };
}
