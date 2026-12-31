/**
 * @module apps/portal/billing
 *
 * Commercial SaaS Billing Plans, Exam Voucher SKUs, Server-Side Entitlements Engine,
 * timing-safe Stripe & PayOS HMAC-SHA256 webhook verification, and atomic idempotent fulfillment.
 */
import { createHmac, randomBytes } from 'node:crypto';
import { safeEqual } from '../../core/crypto.ts';
import type {
  BillingPlanId,
  BillingProvider,
  BillingReceiptRecord,
  EntitlementRecord,
  ExamTierId,
  PortalStore,
} from '../../core/store.ts';
import { effectivePlanFor } from './entitlements.ts';
import { HttpError } from './http.ts';

export type EntitlementFeature =
  | 'topic_guides'
  | 'core_labs'
  | 'split_screen_burp'
  | 'community_hub'
  | 'practitioner_expert_labs'
  | 'class_b_containers'
  | 'intruder_lite'
  | 'repeater_history'
  | 'pdf_certificates'
  | 'priority_queue'
  | 'b2b_organizations'
  | 'ciso_reports'
  | 'enterprise_sso_scim'
  | 'immutable_audit_export';

export interface BillingPlanSpec {
  id: BillingPlanId;
  name: string;
  tagline: string;
  priceUsdMonthly: number | null;
  priceVndMonthly: number | null;
  priceLabel: string;
  priceLabelVnd: string;
  billingCycle: 'free' | 'monthly' | 'custom';
  highlighted: boolean;
  features: EntitlementFeature[];
  highlights: string[];
}

export interface ExamVoucherSku {
  tierId: ExamTierId;
  code: 'TCWA' | 'TCWP' | 'TCAE';
  title: string;
  priceUsd: number;
  priceVnd: number;
  retakeCooldownHours: number;
  description: string;
}

const FREE_FEATURES: EntitlementFeature[] = [
  'topic_guides',
  'core_labs',
  'split_screen_burp',
  'community_hub',
  'practitioner_expert_labs',
  'class_b_containers',
];

const PRO_FEATURES: EntitlementFeature[] = [
  ...FREE_FEATURES,
  'intruder_lite',
  'repeater_history',
  'pdf_certificates',
  'priority_queue',
];

const ENTERPRISE_FEATURES: EntitlementFeature[] = [
  ...PRO_FEATURES,
  'b2b_organizations',
  'ciso_reports',
  'enterprise_sso_scim',
  'immutable_audit_export',
];

export const BILLING_PLANS: readonly BillingPlanSpec[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Essential web security academy fundamentals for individual learners.',
    priceUsdMonthly: 0,
    priceVndMonthly: 0,
    priceLabel: '$0',
    priceLabelVnd: '₫0',
    billingCycle: 'free',
    highlighted: false,
    features: FREE_FEATURES,
    highlights: [
      '31 OWASP & Web Security Topic Guides',
      'Every interactive lab, Spark to Phantom',
      'Split-Screen Burp-Lite Workspace',
      'Community Hub & Verified Writeups',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Full offensive engineering toolkit with Volley, Forge history, and certificates.',
    priceUsdMonthly: 29,
    priceVndMonthly: 729_000,
    priceLabel: '$29 / mo',
    priceLabelVnd: '₫729,000 / mo',
    billingCycle: 'monthly',
    highlighted: true,
    features: PRO_FEATURES,
    highlights: [
      'Everything in Free, including every lab',
      'Volley & batch testing',
      'Persistent Forge history & traffic inspection',
      'Verifiable Learning Path Certificates',
      'Priority lab queue & instant state resets',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    tagline: 'Organization-wide security training, cohorts, CISO reporting, and SSO/SCIM.',
    priceUsdMonthly: null,
    priceVndMonthly: 2_490_000,
    priceLabel: 'Custom / seat',
    priceLabelVnd: '₫2,490,000 / mo',
    billingCycle: 'custom',
    highlighted: false,
    features: ENTERPRISE_FEATURES,
    highlights: [
      'Everything in Pro for every seat',
      'B2B Organizations, Cohorts & Lab Assignments',
      'CISO OWASP Skill Matrix & CSV Reports',
      'SAML 2.0 / OIDC SSO & SCIM 2.0 Provisioning',
      'Immutable Compliance Audit Trail Export',
    ],
  },
] as const;

export const EXAM_VOUCHER_SKUS: readonly ExamVoucherSku[] = [
  {
    tierId: 'tcwa',
    code: 'TCWA',
    title: 'Try2AT Certified Web Associate Voucher',
    priceUsd: 99,
    priceVnd: 2_490_000,
    retakeCooldownHours: 24,
    description:
      '1 practical 2-stage Associate certification exam attempt with verified credential.',
  },
  {
    tierId: 'tcwp',
    code: 'TCWP',
    title: 'Try2AT Certified Web Practitioner Voucher',
    priceUsd: 199,
    priceVnd: 4_990_000,
    retakeCooldownHours: 48,
    description:
      '1 practical 3-stage Practitioner certification exam attempt covering multi-step exploits.',
  },
  {
    tierId: 'tcae',
    code: 'TCAE',
    title: 'Try2AT Certified AppSec Expert Voucher',
    priceUsd: 299,
    priceVnd: 7_490_000,
    retakeCooldownHours: 72,
    description:
      '1 practical 4-stage Expert certification exam attempt including advanced chained vulns.',
  },
] as const;

const PLAN_MAP = new Map<BillingPlanId, BillingPlanSpec>(BILLING_PLANS.map((p) => [p.id, p]));
const VOUCHER_MAP = new Map<ExamTierId, ExamVoucherSku>(
  EXAM_VOUCHER_SKUS.map((v) => [v.tierId, v]),
);

export function getPlanSpec(planId: BillingPlanId): BillingPlanSpec {
  return PLAN_MAP.get(planId) ?? BILLING_PLANS[0];
}

export function getVoucherSku(tierId: ExamTierId): ExamVoucherSku | undefined {
  return VOUCHER_MAP.get(tierId);
}

export function featuresForPlan(plan: BillingPlanId): EntitlementFeature[] {
  return [...getPlanSpec(plan).features];
}

export function defaultEntitlement(uid: string, now = Date.now()): EntitlementRecord {
  return {
    uid,
    plan: 'free',
    status: 'active',
    vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
    receipts: [],
    updatedAt: now,
  };
}

export async function getEffectiveEntitlement(
  store: PortalStore,
  uid: string,
): Promise<EntitlementRecord> {
  const existing = await store.getEntitlement(uid);
  return existing ?? defaultEntitlement(uid);
}

/** Check whether an entitlement grants a given commercial feature. */
export function hasEntitlementFeature(
  entitlement: EntitlementRecord | null | undefined,
  feature: EntitlementFeature,
): boolean {
  return getPlanSpec(effectivePlanFor(entitlement)).features.includes(feature);
}

/**
 * Server-side entitlement gate. Throws `403 entitlement_required` when the caller's active plan
 * does not include `feature`.
 */
export function assertEntitlement(
  entitlement: EntitlementRecord | null | undefined,
  feature: EntitlementFeature,
): void {
  if (hasEntitlementFeature(entitlement, feature)) return;
  const currentPlan = entitlement?.plan ?? 'free';
  const requiredPlan: BillingPlanId = PRO_FEATURES.includes(feature) ? 'pro' : 'enterprise';
  throw new HttpError(
    403,
    `Feature "${feature}" requires the ${requiredPlan.toUpperCase()} plan (current plan: ${currentPlan.toUpperCase()}).`,
    'entitlement_required',
    { requiredFeature: feature, requiredPlan, currentPlan },
  );
}

/** Generate a Stripe-compatible `Stripe-Signature` header (`t=<sec>,v1=<hmacHex>`). */
export function signStripeWebhook(
  rawBody: string,
  secret: string,
  timestampSec = Math.floor(Date.now() / 1000),
): string {
  const digest = createHmac('sha256', secret).update(`${timestampSec}.${rawBody}`).digest('hex');
  return `t=${timestampSec},v1=${digest}`;
}

/** Timing-safe verification of Stripe `Stripe-Signature` (`t=...,v1=...`) with replay timestamp window. */
export function verifyStripeWebhookSignature(
  rawBody: string,
  headerValue: string | undefined,
  secret: string | undefined,
  toleranceSec = 300,
  nowSec = Math.floor(Date.now() / 1000),
): boolean {
  if (!secret || !headerValue || !rawBody) return false;
  let timestamp = '';
  const v1Sigs: string[] = [];
  for (const part of headerValue.split(',')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key === 't' && /^\d+$/.test(val)) {
      timestamp = val;
    } else if (key === 'v1' && /^[0-9a-f]{64}$/i.test(val)) {
      v1Sigs.push(val.toLowerCase());
    }
  }
  if (!timestamp || v1Sigs.length === 0) return false;
  const tsNum = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > toleranceSec) {
    return false;
  }
  const expected = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  let matched = false;
  for (const sig of v1Sigs) {
    if (safeEqual(sig, expected)) matched = true;
  }
  return matched;
}

/** Generate a PayOS HMAC-SHA256 hex webhook signature. */
export function signPayosWebhook(rawBody: string, secret: string): string {
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}

/**
 * Compute PayOS v2 `/v2/payment-requests` HMAC-SHA256 checksum over canonically sorted keys:
 * `amount`, `cancelUrl`, `description`, `orderCode`, `returnUrl`.
 */
export function computePayosPaymentRequestSignature(
  params: {
    amount: number;
    cancelUrl: string;
    description: string;
    orderCode: number;
    returnUrl: string;
  },
  checksumKey: string,
): string {
  const canonical = [
    `amount=${params.amount}`,
    `cancelUrl=${params.cancelUrl}`,
    `description=${params.description}`,
    `orderCode=${params.orderCode}`,
    `returnUrl=${params.returnUrl}`,
  ].join('&');
  return createHmac('sha256', checksumKey).update(canonical).digest('hex');
}

/** Timing-safe verification of PayOS `X-PayOS-Signature` HMAC-SHA256 digest. */
export function verifyPayosWebhookSignature(
  rawBody: string,
  headerValue: string | undefined,
  secret: string | undefined,
): boolean {
  if (!secret || !headerValue || !rawBody) return false;
  const normalized = headerValue
    .trim()
    .replace(/^sha256=/i, '')
    .toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalized)) return false;
  const expected = signPayosWebhook(rawBody, secret).toLowerCase();
  return safeEqual(normalized, expected);
}

export interface BillingFulfillmentInput {
  eventId: string;
  provider: BillingProvider;
  uid: string;
  planId?: BillingPlanId;
  voucherTier?: ExamTierId;
  voucherQty?: number;
  amountUsd?: number;
  amountVnd?: number;
  currency?: string;
  customerId?: string;
  subscriptionId?: string;
  eventCreatedAt?: number;
  currentPeriodEnd?: number;
  now?: number;
}

export interface BillingFulfillmentResult {
  duplicate: boolean;
  eventId: string;
  entitlement: EntitlementRecord;
}

/**
 * Idempotently fulfill a verified billing event (plan upgrade or exam voucher credit).
 * Replayed `eventId`s return `{ duplicate: true }` without mutating vouchers or receipts.
 */
export async function applyBillingFulfillment(
  store: PortalStore,
  input: BillingFulfillmentInput,
): Promise<BillingFulfillmentResult> {
  const now = input.now ?? Date.now();
  const receiptId = `rcpt_${randomBytes(8).toString('hex')}`;
  const result = await store.fulfillBillingEvent(
    input.uid,
    input.eventId,
    input.provider,
    now,
    (saved) => {
      const current = saved ?? defaultEntitlement(input.uid);
      const next: EntitlementRecord = {
        ...current,
        vouchers: { ...current.vouchers },
        receipts: [...(current.receipts ?? [])],
        updatedAt: now,
      };

      let receiptKind: 'plan' | 'voucher' = 'plan';
      let itemId: string = current.plan;
      let computedAmountUsd = input.amountUsd ?? 0;

      if (
        input.planId &&
        (!input.eventCreatedAt ||
          !current.subscriptionEventAt ||
          input.eventCreatedAt >= current.subscriptionEventAt)
      ) {
        next.provider = input.provider;
        if (input.customerId) next.customerId = input.customerId;
        if (input.subscriptionId) next.subscriptionId = input.subscriptionId;
        next.plan = input.planId;
        next.status = 'active';
        if (input.eventCreatedAt) next.subscriptionEventAt = input.eventCreatedAt;
        next.currentPeriodEnd =
          input.currentPeriodEnd ??
          (input.planId === 'free' ? undefined : now + 30 * 24 * 60 * 60 * 1000);
        if (input.planId === 'enterprise') {
          next.seatLimit = Math.max(next.seatLimit ?? 0, 25);
        }
        receiptKind = 'plan';
        itemId = input.planId;
        if (input.amountUsd === undefined) {
          computedAmountUsd =
            getPlanSpec(input.planId).priceUsdMonthly ?? (input.planId === 'enterprise' ? 99 : 0);
        }
      }

      if (input.voucherTier) {
        const qty = Math.max(1, Math.min(50, Math.floor(input.voucherQty ?? 1)));
        next.vouchers[input.voucherTier] = (next.vouchers[input.voucherTier] ?? 0) + qty;
        receiptKind = 'voucher';
        itemId = input.voucherTier;
        if (input.amountUsd === undefined) {
          computedAmountUsd = (getVoucherSku(input.voucherTier)?.priceUsd ?? 0) * qty;
        }
      }

      const receipt: BillingReceiptRecord = {
        id: receiptId,
        provider: input.provider,
        eventId: input.eventId,
        kind: receiptKind,
        itemId,
        amountUsd: computedAmountUsd,
        ...(input.amountVnd === undefined ? {} : { amountVnd: input.amountVnd }),
        currency: (input.currency ?? 'USD').toUpperCase().slice(0, 12),
        status: 'paid',
        createdAt: now,
      };
      next.receipts = [receipt, ...(next.receipts ?? [])].slice(0, 100);

      return next;
    },
  );
  const next = result.entitlement ?? defaultEntitlement(input.uid);
  if (result.duplicate) return { duplicate: true, eventId: input.eventId, entitlement: next };
  await store.addAuditLog?.({
    uid: input.uid,
    action: input.voucherTier ? 'billing_voucher_credited' : 'billing_plan_updated',
    targetId: receiptId,
    metadata: {
      provider: input.provider,
      eventId: input.eventId,
      plan: next.plan,
      ...(input.voucherTier
        ? { voucherTier: input.voucherTier, voucherQty: input.voucherQty ?? 1 }
        : {}),
    },
    createdAt: now,
  });

  return { duplicate: false, eventId: input.eventId, entitlement: next };
}

export interface SubscriptionLifecycleInput {
  eventId: string;
  provider: BillingProvider;
  uid: string;
  eventType: 'customer.subscription.deleted' | 'invoice.payment_failed';
  customerId?: string;
  subscriptionId?: string;
  eventCreatedAt?: number;
  now?: number;
}

/**
 * Idempotently handle Stripe subscription lifecycle downgrade (`customer.subscription.deleted`)
 * and failed invoice renewal (`invoice.payment_failed`) webhooks with replay protection & audit logging.
 */
export async function applySubscriptionLifecycleEvent(
  store: PortalStore,
  input: SubscriptionLifecycleInput,
): Promise<BillingFulfillmentResult> {
  const now = input.now ?? Date.now();
  let applied = false;
  const result = await store.fulfillBillingEvent(
    input.uid,
    input.eventId,
    input.provider,
    now,
    (saved) => {
      applied = false;
      const current = saved ?? defaultEntitlement(input.uid);
      if (
        !input.subscriptionId ||
        current.provider !== input.provider ||
        current.subscriptionId !== input.subscriptionId ||
        current.status === 'canceled' ||
        (input.eventCreatedAt !== undefined &&
          current.subscriptionEventAt !== undefined &&
          input.eventCreatedAt < current.subscriptionEventAt)
      ) {
        return current;
      }
      applied = true;
      return input.eventType === 'customer.subscription.deleted'
        ? {
            ...current,
            plan: 'free',
            status: 'canceled',
            currentPeriodEnd: undefined,
            subscriptionEventAt: input.eventCreatedAt ?? current.subscriptionEventAt,
            updatedAt: now,
          }
        : {
            ...current,
            status: 'past_due',
            subscriptionEventAt: input.eventCreatedAt ?? current.subscriptionEventAt,
            updatedAt: now,
          };
    },
  );
  const next = result.entitlement ?? defaultEntitlement(input.uid);
  if (result.duplicate) return { duplicate: true, eventId: input.eventId, entitlement: next };
  if (!applied) return { duplicate: false, eventId: input.eventId, entitlement: next };
  await store.addAuditLog?.({
    uid: input.uid,
    action:
      input.eventType === 'customer.subscription.deleted'
        ? 'billing_subscription_canceled'
        : 'billing_payment_failed',
    targetId: input.subscriptionId ?? input.eventId,
    metadata: {
      provider: input.provider,
      eventId: input.eventId,
      eventType: input.eventType,
      plan: next.plan,
      status: next.status,
    },
    createdAt: now,
  });

  return { duplicate: false, eventId: input.eventId, entitlement: next };
}
