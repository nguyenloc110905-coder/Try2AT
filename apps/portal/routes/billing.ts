import { randomBytes, randomInt } from 'node:crypto';
import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { createDistributedCache, type DistributedCache } from '@core/distributed-cache.ts';
import { sendSeatQuoteEmails } from '@core/mailer.ts';
import type { BillingPlanId, ExamTierId, PortalStore, QuoteRequestRecord } from '@core/store.ts';
import type { Config } from '../config.ts';
import {
  BILLING_PLANS,
  EXAM_VOUCHER_SKUS,
  applyBillingFulfillment,
  applySubscriptionLifecycleEvent,
  computePayosPaymentRequestSignature,
  featuresForPlan,
  getEffectiveEntitlement,
  getPlanSpec,
  getVoucherSku,
  verifyPayosWebhookSignature,
  verifyStripeWebhookSignature,
} from '../billing.ts';
import { effectivePlanFor, PLAN_RANK } from '../entitlements.ts';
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

const SandboxConfirmBody = z.object({
  sessionId: z.string().trim().min(4).max(128),
});

const QuoteRequestBody = z.object({
  orgName: z.string().trim().min(2, 'Organization name must be at least 2 characters.').max(140),
  contactEmail: z.string().trim().email('Please enter a valid contact email address.').max(254),
  seats: z.number().int().min(1, 'At least 1 seat is required.').max(100_000),
  notes: z.string().trim().max(2000).optional(),
});

const WebhookPayloadSchema = z.object({
  id: z.string().min(1).max(200).optional(),
  eventId: z.string().min(1).max(200).optional(),
  type: z.string().max(128).optional(),
  created: z.number().finite().nonnegative().optional(),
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
          id: z.string().max(128).optional(),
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
          subscription_details: z
            .object({
              metadata: z
                .object({
                  uid: z.string().min(1).max(128).optional(),
                })
                .optional(),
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

interface PendingSandboxSession {
  sessionId: string;
  uid: string;
  provider: 'stripe' | 'payos';
  planId?: BillingPlanId;
  voucherTier?: ExamTierId;
  quantity: number;
  itemType: 'plan' | 'voucher';
  itemId: string;
  amountUsd: number;
  amountCents: number;
  amountVnd: number;
  currency: 'USD' | 'VND';
  createdAt: number;
}

const SANDBOX_SESSION_TTL_SEC = 1800;

function extractRawBody(req: Request): string {
  const raw = (req as Partial<Authed>).rawBody;
  if (typeof raw === 'string' && raw.length > 0) return raw;
  if (typeof req.body === 'string') return req.body;
  return JSON.stringify(req.body ?? {});
}

function normalizeWebhookEvent(body: z.infer<typeof WebhookPayloadSchema>): {
  eventId: string;
  eventType?: string;
  uid: string;
  planId?: BillingPlanId;
  voucherTier?: ExamTierId;
  voucherQty?: number;
  amountUsd?: number;
  currency?: string;
  customerId?: string;
  subscriptionId?: string;
  eventCreatedAt?: number;
} {
  const obj = body.data?.object;
  const meta = obj?.metadata;
  const eventId =
    body.eventId ??
    body.id ??
    (body.data?.orderCode !== undefined ? `payos_${String(body.data.orderCode)}` : '');
  if (!eventId) {
    throw new HttpError(400, 'Webhook payload missing eventId / id.', 'bad_request');
  }
  const uid =
    body.uid ?? meta?.uid ?? obj?.subscription_details?.metadata?.uid ?? body.data?.uid ?? '';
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
    (typeof obj?.amount_total === 'number'
      ? Math.round(obj.amount_total) / 100
      : typeof body.data?.amount === 'number'
        ? body.data.amount
        : undefined);
  const currency = body.currency ?? obj?.currency ?? body.data?.currency ?? 'USD';

  return {
    eventId,
    eventType: body.type,
    ...(body.created !== undefined ? { eventCreatedAt: Math.floor(body.created * 1000) } : {}),
    uid,
    planId,
    voucherTier,
    voucherQty: parsedQty,
    amountUsd,
    currency,
    customerId: body.customerId ?? obj?.customer,
    subscriptionId:
      body.subscriptionId ??
      obj?.subscription ??
      (body.type === 'customer.subscription.deleted' ? obj?.id : undefined),
  };
}

export interface BillingRoutesOptions {
  fetchImpl?: typeof fetch;
  cache?: DistributedCache;
  /** The operator's purchase switch. Purchases are open when it is not given. */
  isPaused?: () => Promise<boolean>;
}

export function billingRoutes(
  cfg: Config,
  store: PortalStore,
  auth: RequestHandler,
  opts: BillingRoutesOptions = {},
) {
  const r = Router();
  const fetchFn: typeof fetch = opts.fetchImpl ?? globalThis.fetch;
  const sandboxCache = opts.cache ?? createDistributedCache();

  const isSandboxAllowed = () =>
    process.env.NODE_ENV !== 'production' || process.env.ALLOW_SANDBOX_BILLING === '1';

  const getStripeSecretKey = () =>
    (cfg.stripeSecretKey ?? process.env.STRIPE_SECRET_KEY ?? '').trim();

  const getPayosCredentials = () => {
    const clientId = (cfg.payosClientId ?? process.env.PAYOS_CLIENT_ID ?? '').trim();
    const apiKey = (cfg.payosApiKey ?? process.env.PAYOS_API_KEY ?? '').trim();
    const checksumKey = (cfg.payosChecksumKey ?? process.env.PAYOS_CHECKSUM_KEY ?? '').trim();
    if (!clientId || !apiKey || !checksumKey) return null;
    return { clientId, apiKey, checksumKey };
  };

  /** Public catalog of commercial subscription tiers & practical exam voucher SKUs (USD & VND). */
  const sendCatalog = wrap(async (_req, res) => {
    const paused = (await opts.isPaused?.()) ?? false;
    // Only what can really take a payment here; test payments stand in for both providers.
    const providers = [
      ...(isSandboxAllowed() || getStripeSecretKey() ? ['stripe'] : []),
      ...(isSandboxAllowed() || getPayosCredentials() ? ['payos'] : []),
    ];
    res.json({
      plans: BILLING_PLANS,
      voucherSkus: EXAM_VOUCHER_SKUS,
      providers,
      checkoutOpen: providers.length > 0 && !paused,
      quoteRequestsPaused: paused,
      sandboxEnabled: isSandboxAllowed(),
    });
  });
  r.get('/plans', sendCatalog);
  r.get('/catalog', sendCatalog);

  /** Authenticated learner's active plan, feature entitlements, exam vouchers, and receipts. */
  r.get(
    '/me',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const entitlement = await getEffectiveEntitlement(store, uid);
      const plan = effectivePlanFor(entitlement);
      res.json({
        uid,
        plan,
        subscribedPlan: entitlement.plan,
        planSpec: getPlanSpec(plan),
        seatLimit: entitlement.seatLimit ?? (plan === 'enterprise' ? 25 : null),
        status: entitlement.status,
        provider: entitlement.provider ?? null,
        hasStripeCustomer: Boolean(entitlement.customerId),
        currentPeriodEnd: entitlement.currentPeriodEnd ?? null,
        features: featuresForPlan(plan),
        vouchers: entitlement.vouchers,
        retakeCooldownUntil: entitlement.retakeCooldownUntil ?? null,
        receipts: entitlement.receipts ?? [],
        updatedAt: entitlement.updatedAt,
        sandboxEnabled: isSandboxAllowed(),
      });
    }),
  );

  /** Initiate real Stripe or PayOS Checkout, or controlled in-app Sandbox Checkout when keys are absent in non-prod. */
  r.post(
    '/checkout',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const body = parse(CheckoutBody, req.body);
      // A plan covers one account for one month; only exam vouchers are sold by number.
      const qty = body.voucherTier ? (body.quantity ?? 1) : 1;
      if (body.planId && !body.voucherTier) {
        if (body.planId === 'free')
          throw new HttpError(400, 'The Free plan needs no payment.', 'bad_request');
        const current = effectivePlanFor(await store.getEntitlement(uid));
        if (PLAN_RANK[current] >= PLAN_RANK[body.planId])
          throw new HttpError(
            409,
            `Your ${getPlanSpec(current).name} plan already includes this.`,
            'already_on_plan',
          );
      }

      let unitAmountUsd = 0;
      let unitAmountVnd = 0;
      let itemType: 'plan' | 'voucher' = 'plan';
      let itemId: string = body.planId ?? 'pro';
      let productName = 'Try2AT Academy Subscription';

      if (body.voucherTier) {
        const sku = getVoucherSku(body.voucherTier);
        if (!sku) throw new HttpError(400, 'Unknown exam voucher tier.', 'bad_request');
        unitAmountUsd = sku.priceUsd;
        unitAmountVnd = sku.priceVnd;
        itemType = 'voucher';
        itemId = sku.tierId;
        productName = sku.title;
      } else if (body.planId) {
        const spec = getPlanSpec(body.planId);
        unitAmountUsd = spec.priceUsdMonthly ?? (spec.id === 'enterprise' ? 99 : 0);
        unitAmountVnd = spec.priceVndMonthly ?? 0;
        itemType = 'plan';
        itemId = spec.id;
        productName = `Try2AT Academy ${spec.name} Plan`;
      }

      const amountUsd = unitAmountUsd * qty;
      const amountCents = Math.round(amountUsd * 100);
      const unitAmountCents = Math.round(unitAmountUsd * 100);
      const amountVnd = unitAmountVnd * qty;
      const baseOrigin = cfg.webOrigin.replace(/\/+$/, '');

      // 1) Real Stripe Checkout Session
      if (body.provider === 'stripe') {
        const stripeSecretKey = getStripeSecretKey();
        if (stripeSecretKey) {
          const mode = body.voucherTier ? 'payment' : 'subscription';
          const form = new URLSearchParams();
          form.set('mode', mode);
          form.set(
            'success_url',
            `${baseOrigin}/billing?session={CHECKOUT_SESSION_ID}&status=success`,
          );
          form.set('cancel_url', `${baseOrigin}/billing?status=canceled`);
          form.set('line_items[0][quantity]', String(qty));
          form.set('line_items[0][price_data][currency]', 'usd');
          form.set('line_items[0][price_data][unit_amount]', String(unitAmountCents));
          form.set('line_items[0][price_data][product_data][name]', productName);
          if (mode === 'subscription') {
            form.set('line_items[0][price_data][recurring][interval]', 'month');
          }
          form.set('metadata[uid]', uid);
          if (body.planId) form.set('metadata[planId]', body.planId);
          if (body.voucherTier) {
            form.set('metadata[voucherTier]', body.voucherTier);
            form.set('metadata[voucherQty]', String(qty));
          }

          const stripeRes = await fetchFn('https://api.stripe.com/v1/checkout/sessions', {
            method: 'POST',
            headers: {
              authorization: `Bearer ${stripeSecretKey}`,
              'content-type': 'application/x-www-form-urlencoded',
            },
            body: form.toString(),
          });
          const data = (await stripeRes.json().catch(() => ({}))) as {
            id?: string;
            url?: string;
            error?: { message?: string };
          };
          if (!stripeRes.ok || !data.id || !data.url) {
            throw new HttpError(
              502,
              data.error?.message || `Stripe checkout creation failed (HTTP ${stripeRes.status}).`,
              'payment_provider_error',
            );
          }

          return void res.status(201).json({
            ok: true,
            mode: 'live',
            activated: false,
            sessionId: data.id,
            checkoutId: data.id,
            checkoutUrl: data.url,
            provider: 'stripe',
            itemType,
            itemId,
            quantity: qty,
            currency: 'USD',
            amountUsd,
            amountCents,
            amountVnd,
          });
        }
      }

      // 2) Real PayOS v2 Payment Request (VND)
      if (body.provider === 'payos') {
        const payos = getPayosCredentials();
        if (payos) {
          const orderCode = Number(`${String(Date.now()).slice(-7)}${randomInt(100, 999)}`);
          const returnUrl = `${baseOrigin}/billing?session=${orderCode}&status=success`;
          const cancelUrl = `${baseOrigin}/billing?status=canceled`;
          const description = `Try2AT ${itemId.toUpperCase()}`.slice(0, 25);
          const signature = computePayosPaymentRequestSignature(
            {
              amount: amountVnd,
              cancelUrl,
              description,
              orderCode,
              returnUrl,
            },
            payos.checksumKey,
          );

          const payosRes = await fetchFn('https://api-merchant.payos.vn/v2/payment-requests', {
            method: 'POST',
            headers: {
              'x-client-id': payos.clientId,
              'x-api-key': payos.apiKey,
              'content-type': 'application/json',
            },
            body: JSON.stringify({
              orderCode,
              amount: amountVnd,
              description,
              cancelUrl,
              returnUrl,
              signature,
              items: [
                {
                  name: productName,
                  quantity: qty,
                  price: unitAmountVnd,
                },
              ],
            }),
          });
          const data = (await payosRes.json().catch(() => ({}))) as {
            code?: string;
            desc?: string;
            data?: { checkoutUrl?: string; paymentLinkId?: string };
          };
          if (!payosRes.ok || !data.data?.checkoutUrl) {
            throw new HttpError(
              502,
              data.desc || `PayOS payment request failed (HTTP ${payosRes.status}).`,
              'payment_provider_error',
            );
          }

          return void res.status(201).json({
            ok: true,
            mode: 'live',
            activated: false,
            sessionId: String(orderCode),
            checkoutId: String(orderCode),
            checkoutUrl: data.data.checkoutUrl,
            provider: 'payos',
            itemType,
            itemId,
            quantity: qty,
            currency: 'VND',
            amountUsd,
            amountCents,
            amountVnd,
          });
        }
      }

      // 3) Provider keys missing -> fail closed with 503 in production unless ALLOW_SANDBOX_BILLING=1
      if (!isSandboxAllowed()) {
        throw new HttpError(
          503,
          'Selected payment provider is not configured on this server.',
          'provider_not_configured',
        );
      }

      // 4) Non-production / sandbox mode: NEVER generate fake external 404 checkout URLs
      const sessionId = `sbx_${randomBytes(10).toString('hex')}`;
      const currency: 'USD' | 'VND' = body.provider === 'payos' ? 'VND' : 'USD';
      const pendingSession: PendingSandboxSession = {
        sessionId,
        uid,
        provider: body.provider,
        ...(body.planId ? { planId: body.planId } : {}),
        ...(body.voucherTier ? { voucherTier: body.voucherTier } : {}),
        quantity: qty,
        itemType,
        itemId,
        amountUsd,
        amountCents,
        amountVnd,
        currency,
        createdAt: Date.now(),
      };
      await sandboxCache.setJson(
        `billing:sandbox:${sessionId}`,
        pendingSession,
        SANDBOX_SESSION_TTL_SEC,
      );

      res.status(200).json({
        ok: true,
        mode: 'sandbox',
        activated: false,
        sessionId,
        checkoutId: sessionId,
        checkoutUrl: null,
        sandboxConfirmPath: '/api/billing/sandbox/confirm',
        provider: body.provider,
        itemType,
        itemId,
        quantity: qty,
        currency,
        amountUsd,
        amountCents,
        amountVnd,
      });
    }),
  );

  /** Complete a pending sandbox checkout session and activate entitlement/voucher (disabled in prod unless ALLOW_SANDBOX_BILLING=1). */
  r.post(
    '/sandbox/confirm',
    auth,
    wrap(async (req, res) => {
      if (!isSandboxAllowed()) {
        throw new HttpError(
          403,
          'Sandbox billing confirmation is disabled in production.',
          'sandbox_disabled',
        );
      }
      const uid = (req as Authed).user.id;
      const body = parse(SandboxConfirmBody, req.body);
      const key = `billing:sandbox:${body.sessionId}`;
      const pending = await sandboxCache.getJson<PendingSandboxSession>(key);
      if (!pending) {
        throw new HttpError(404, 'Sandbox checkout session not found or expired.', 'not_found');
      }
      if (pending.uid !== uid) {
        throw new HttpError(
          403,
          'Sandbox checkout session belongs to a different user.',
          'forbidden',
        );
      }
      const fulfilled = await applyBillingFulfillment(store, {
        eventId: `sandbox_${pending.sessionId}`,
        provider: 'sandbox',
        uid,
        planId: pending.planId,
        voucherTier: pending.voucherTier,
        voucherQty: pending.quantity,
        amountUsd: pending.amountUsd,
        ...(pending.currency === 'VND' ? { amountVnd: pending.amountVnd } : {}),
        currency: pending.currency,
      });
      // Removed last: a failed write can be tried again, and the event id blocks a second credit.
      await sandboxCache.del(key);

      res.status(200).json({
        ok: true,
        mode: 'sandbox',
        activated: true,
        sessionId: pending.sessionId,
        checkoutId: pending.sessionId,
        provider: pending.provider,
        itemType: pending.itemType,
        itemId: pending.itemId,
        currency: pending.currency,
        amountUsd: pending.amountUsd,
        amountCents: pending.amountCents,
        amountVnd: pending.amountVnd,
        entitlement: {
          ...fulfilled.entitlement,
          features: featuresForPlan(fulfilled.entitlement.plan),
        },
      });
    }),
  );

  /** Open Stripe Customer Billing Portal for subscription management. */
  r.post(
    '/portal',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const entitlement = await getEffectiveEntitlement(store, uid);
      const stripeSecretKey = getStripeSecretKey();
      const baseOrigin = cfg.webOrigin.replace(/\/+$/, '');

      if (stripeSecretKey && entitlement.customerId) {
        const form = new URLSearchParams();
        form.set('customer', entitlement.customerId);
        form.set('return_url', `${baseOrigin}/billing`);

        const portalRes = await fetchFn('https://api.stripe.com/v1/billing_portal/sessions', {
          method: 'POST',
          headers: {
            authorization: `Bearer ${stripeSecretKey}`,
            'content-type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        });
        const data = (await portalRes.json().catch(() => ({}))) as {
          url?: string;
          error?: { message?: string };
        };
        if (!portalRes.ok || !data.url) {
          throw new HttpError(
            502,
            data.error?.message ||
              `Stripe Customer Portal creation failed (HTTP ${portalRes.status}).`,
            'payment_provider_error',
          );
        }
        return void res.status(200).json({
          ok: true,
          mode: 'live',
          portalUrl: data.url,
        });
      }

      if (!isSandboxAllowed()) {
        if (!stripeSecretKey) {
          throw new HttpError(
            503,
            'Stripe Customer Portal is not configured on this server.',
            'provider_not_configured',
          );
        }
        throw new HttpError(
          400,
          'No active Stripe customer profile found for this account.',
          'bad_request',
        );
      }

      res.status(200).json({
        ok: true,
        mode: 'sandbox',
        portalUrl: null,
        message: 'Stripe Customer Portal requires live STRIPE_SECRET_KEY.',
      });
    }),
  );

  /** Submit an Enterprise seat quote request, persist in quote_requests, and dispatch confirmation + sales alert emails. */
  r.post(
    '/quote-request',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const body = parse(QuoteRequestBody, req.body);
      const now = Date.now();
      const quote: QuoteRequestRecord = {
        id: `qreq_${randomBytes(8).toString('hex')}`,
        uid,
        orgName: body.orgName,
        contactEmail: body.contactEmail.trim().toLowerCase(),
        seats: body.seats,
        ...(body.notes ? { notes: body.notes } : {}),
        status: 'pending',
        createdAt: now,
      };
      await store.createQuoteRequest(quote);
      await sendSeatQuoteEmails({
        quoteId: quote.id,
        orgName: quote.orgName,
        contactEmail: quote.contactEmail,
        seats: quote.seats,
        notes: quote.notes,
        requestedByUid: uid,
        createdAt: now,
      }).catch(() => {});
      await store.addAuditLog?.({
        uid,
        action: 'billing_quote_requested',
        targetId: quote.id,
        metadata: { orgName: quote.orgName, seats: quote.seats },
        createdAt: now,
      });

      res.status(201).json({
        ok: true,
        quote,
      });
    }),
  );

  /** Unauthenticated Stripe webhook with strict timing-safe HMAC-SHA256, lifecycle downgrade, & replay protection. */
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

      if (
        evt.eventType === 'customer.subscription.deleted' ||
        evt.eventType === 'invoice.payment_failed'
      ) {
        const result = await applySubscriptionLifecycleEvent(store, {
          eventId: evt.eventId,
          provider: 'stripe',
          uid: evt.uid,
          eventType: evt.eventType,
          customerId: evt.customerId,
          subscriptionId: evt.subscriptionId,
          eventCreatedAt: evt.eventCreatedAt,
        });
        return void res.status(200).json({
          ok: true,
          duplicate: result.duplicate,
          eventId: result.eventId,
          entitlement: result.entitlement,
        });
      }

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
