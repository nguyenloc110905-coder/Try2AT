import { randomBytes } from 'node:crypto';
import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import type { BillingPlanId, ExamTierId, PortalStore } from '@core/store.ts';
import type { Config } from '../config.ts';
import {
  BILLING_PLANS,
  EXAM_VOUCHER_SKUS,
  applyBillingFulfillment,
  featuresForPlan,
  getEffectiveEntitlement,
  getPlanSpec,
  getVoucherSku,
  verifyPayosWebhookSignature,
  verifyStripeWebhookSignature,
} from '../billing.ts';
import { type Authed, HttpError, parse, wrap } from '../http.ts';

const CheckoutBody = z
  .object({
    planId: z.enum(['free', 'pro', 'enterprise']).optional(),
    voucherTier: z.enum(['tcwa', 'tcwp', 'tcae']).optional(),
    quantity: z.number().int().min(1).max(20).optional(),
    provider: z.enum(['stripe', 'payos']).default('stripe'),
  })
  .refine((v) => Boolean(v.planId) || Boolean(v.voucherTier), {
    message: 'Either planId or voucherTier is required.',
  });

const WebhookPayloadSchema = z.object({
  id: z.string().min(1).max(200).optional(),
  eventId: z.string().min(1).max(200).optional(),
  type: z.string().max(128).optional(),
  uid: z.string().min(1).max(128).optional(),
  planId: z.enum(['free', 'pro', 'enterprise']).optional(),
  voucherTier: z.enum(['tcwa', 'tcwp', 'tcae']).optional(),
  voucherQty: z.number().int().min(1).max(50).optional(),
  amountUsd: z.number().finite().nonnegative().max(1_000_000).optional(),
  currency: z.string().min(3).max(12).optional(),
  customerId: z.string().max(128).optional(),
  subscriptionId: z.string().max(128).optional(),
  data: z
    .object({
      object: z
        .object({
          customer: z.string().max(128).optional(),
          subscription: z.string().max(128).optional(),
          amount_total: z.number().finite().nonnegative().optional(),
          currency: z.string().max(12).optional(),
          metadata: z
            .object({
              uid: z.string().min(1).max(128).optional(),
              planId: z.enum(['free', 'pro', 'enterprise']).optional(),
              voucherTier: z.enum(['tcwa', 'tcwp', 'tcae']).optional(),
              voucherQty: z.union([z.number(), z.string()]).optional(),
            })
            .optional(),
        })
        .optional(),
      uid: z.string().min(1).max(128).optional(),
      planId: z.enum(['free', 'pro', 'enterprise']).optional(),
      voucherTier: z.enum(['tcwa', 'tcwp', 'tcae']).optional(),
      voucherQty: z.union([z.number(), z.string()]).optional(),
      amount: z.number().finite().nonnegative().optional(),
      currency: z.string().max(12).optional(),
      orderCode: z.union([z.string(), z.number()]).optional(),
    })
    .optional(),
});

function extractRawBody(req: Request): string {
  const raw = (req as Partial<Authed>).rawBody;
  if (typeof raw === 'string' && raw.length > 0) return raw;
  if (typeof req.body === 'string') return req.body;
  return JSON.stringify(req.body ?? {});
}

function normalizeWebhookEvent(body: z.infer<typeof WebhookPayloadSchema>): {
  eventId: string;
  uid: string;
  planId?: BillingPlanId;
  voucherTier?: ExamTierId;
  voucherQty?: number;
  amountUsd?: number;
  currency?: string;
  customerId?: string;
  subscriptionId?: string;
} {
  const meta = body.data?.object?.metadata;
  const eventId =
    body.eventId ??
    body.id ??
    (body.data?.orderCode !== undefined ? `payos_${String(body.data.orderCode)}` : '');
  if (!eventId) {
    throw new HttpError(400, 'Webhook payload missing eventId / id.', 'bad_request');
  }
  const uid = body.uid ?? meta?.uid ?? body.data?.uid ?? '';
  if (!uid) {
    throw new HttpError(400, 'Webhook payload missing target user uid.', 'bad_request');
  }
  const planId = body.planId ?? meta?.planId ?? body.data?.planId;
  const voucherTier = body.voucherTier ?? meta?.voucherTier ?? body.data?.voucherTier;
  const rawQty = body.voucherQty ?? meta?.voucherQty ?? body.data?.voucherQty;
  const parsedQty =
    typeof rawQty === 'number'
      ? rawQty
      : typeof rawQty === 'string' && /^\d+$/.test(rawQty)
        ? Number.parseInt(rawQty, 10)
        : undefined;
  const amountUsd =
    body.amountUsd ??
    (typeof body.data?.object?.amount_total === 'number'
      ? Math.round(body.data.object.amount_total) / 100
      : typeof body.data?.amount === 'number'
        ? body.data.amount
        : undefined);
  const currency = body.currency ?? body.data?.object?.currency ?? body.data?.currency ?? 'USD';

  return {
    eventId,
    uid,
    planId,
    voucherTier,
    voucherQty: parsedQty,
    amountUsd,
    currency,
    customerId: body.customerId ?? body.data?.object?.customer,
    subscriptionId: body.subscriptionId ?? body.data?.object?.subscription,
  };
}

export function billingRoutes(cfg: Config, store: PortalStore, auth: RequestHandler) {
  const r = Router();

  const isSandboxEnabled = () =>
    process.env.NODE_ENV !== 'production' &&
    (cfg.billingSandbox === true || process.env.BILLING_SANDBOX === '1');

  /** Public catalog of commercial subscription tiers & practical exam voucher SKUs. */
  r.get('/plans', (_req, res) => {
    res.json({
      plans: BILLING_PLANS,
      voucherSkus: EXAM_VOUCHER_SKUS,
      providers: ['stripe', 'payos'],
      sandboxEnabled: isSandboxEnabled(),
    });
  });

  /** Authenticated learner's active plan, feature entitlements, exam vouchers, and receipts. */
  r.get(
    '/me',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const entitlement = await getEffectiveEntitlement(store, uid);
      res.json({
        uid,
        plan: entitlement.plan,
        planSpec: getPlanSpec(entitlement.plan),
        status: entitlement.status,
        provider: entitlement.provider ?? null,
        currentPeriodEnd: entitlement.currentPeriodEnd ?? null,
        features: featuresForPlan(entitlement.plan),
        vouchers: entitlement.vouchers,
        retakeCooldownUntil: entitlement.retakeCooldownUntil ?? null,
        receipts: entitlement.receipts ?? [],
        updatedAt: entitlement.updatedAt,
        sandboxEnabled: isSandboxEnabled(),
      });
    }),
  );

  /** Initiate Stripe or PayOS checkout (or instant dev sandbox activation when BILLING_SANDBOX=1). */
  r.post(
    '/checkout',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const body = parse(CheckoutBody, req.body);
      const checkoutId = `chk_${randomBytes(10).toString('hex')}`;
      const qty = body.quantity ?? 1;

      let amountUsd = 0;
      let itemType: 'plan' | 'voucher' = 'plan';
      let itemId: string = body.planId ?? 'pro';
      if (body.voucherTier) {
        const sku = getVoucherSku(body.voucherTier);
        if (!sku) throw new HttpError(400, 'Unknown exam voucher tier.', 'bad_request');
        amountUsd = sku.priceUsd * qty;
        itemType = 'voucher';
        itemId = sku.tierId;
      } else if (body.planId) {
        const spec = getPlanSpec(body.planId);
        amountUsd = spec.priceUsdMonthly ?? 0;
        itemType = 'plan';
        itemId = spec.id;
      }

      if (isSandboxEnabled()) {
        const fulfilled = await applyBillingFulfillment(store, {
          eventId: `sandbox_${checkoutId}`,
          provider: 'sandbox',
          uid,
          planId: body.planId,
          voucherTier: body.voucherTier,
          voucherQty: qty,
          amountUsd,
          currency: 'USD',
        });
        return void res.status(200).json({
          ok: true,
          mode: 'sandbox',
          activated: true,
          checkoutId,
          provider: body.provider,
          itemType,
          itemId,
          amountUsd,
          currency: 'USD',
          entitlement: {
            ...fulfilled.entitlement,
            features: featuresForPlan(fulfilled.entitlement.plan),
          },
        });
      }

      const baseOrigin = cfg.webOrigin.replace(/\/+$/, '');
      const checkoutUrl =
        body.provider === 'payos'
          ? `https://pay.payos.vn/web/${checkoutId}?returnUrl=${encodeURIComponent(`${baseOrigin}/billing?session=${checkoutId}`)}`
          : `https://checkout.stripe.com/c/pay/${checkoutId}?return_url=${encodeURIComponent(`${baseOrigin}/billing?session=${checkoutId}`)}`;

      res.status(201).json({
        ok: true,
        mode: 'checkout',
        activated: false,
        checkoutId,
        provider: body.provider,
        itemType,
        itemId,
        quantity: qty,
        amountUsd,
        currency: 'USD',
        checkoutUrl,
        expiresAt: Date.now() + 30 * 60_000,
      });
    }),
  );

  /** Unauthenticated Stripe webhook with strict timing-safe HMAC-SHA256 & replay protection. */
  r.post(
    '/webhooks/stripe',
    wrap(async (req, res) => {
      const secret = cfg.stripeWebhookSecret ?? process.env.STRIPE_WEBHOOK_SECRET;
      const sigHeader = req.headers['stripe-signature'];
      const sig = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
      const rawBody = extractRawBody(req);
      if (!verifyStripeWebhookSignature(rawBody, sig, secret)) {
        throw new HttpError(401, 'Invalid Stripe webhook signature.', 'invalid_webhook_signature');
      }
      const parsed = parse(WebhookPayloadSchema, req.body);
      const evt = normalizeWebhookEvent(parsed);
      const result = await applyBillingFulfillment(store, {
        ...evt,
        provider: 'stripe',
      });
      res.status(200).json({
        ok: true,
        duplicate: result.duplicate,
        eventId: result.eventId,
        entitlement: result.entitlement,
      });
    }),
  );

  /** Unauthenticated PayOS webhook with strict timing-safe HMAC-SHA256 & replay protection. */
  r.post(
    '/webhooks/payos',
    wrap(async (req, res) => {
      const secret = cfg.payosWebhookSecret ?? process.env.PAYOS_WEBHOOK_SECRET;
      const sigHeader = req.headers['x-payos-signature'];
      const sig = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
      const rawBody = extractRawBody(req);
      if (!verifyPayosWebhookSignature(rawBody, sig, secret)) {
        throw new HttpError(401, 'Invalid PayOS webhook signature.', 'invalid_webhook_signature');
      }
      const parsed = parse(WebhookPayloadSchema, req.body);
      const evt = normalizeWebhookEvent(parsed);
      const result = await applyBillingFulfillment(store, {
        ...evt,
        provider: 'payos',
      });
      res.status(200).json({
        ok: true,
        duplicate: result.duplicate,
        eventId: result.eventId,
        entitlement: result.entitlement,
      });
    }),
  );

  return r;
}
