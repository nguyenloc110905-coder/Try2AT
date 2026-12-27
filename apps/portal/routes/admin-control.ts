import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { SessionCache } from '../../../core/distributed-cache.ts';
import { revokeUserTokens } from '../../../core/firebase.ts';
import { emptyProgress } from '../../../core/hints.ts';
import type { Certificate, EntitlementRecord, PortalStore, User } from '../../../core/store.ts';
import { defaultEntitlement } from '../billing.ts';
import { effectivePlanFor, isPlanExpired } from '../entitlements.ts';
import { type Authed, HttpError, parse, wrap } from '../http.ts';
import type { LabsService } from '../labs-service.ts';
import { SITE_FEATURES, type SiteControlsService } from '../site-controls.ts';
import { LEARNING_PATHS, certCode } from './academy.ts';

const ProfileBody = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    handle: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{3,24}$/, 'Biệt danh phải có 3-24 ký tự gồm chữ, số, _ hoặc -.')
      .optional(),
    organization: z.string().trim().min(1).max(100).optional(),
    showOnLeaderboard: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), 'Không có gì thay đổi.');

const SessionsBody = z.object({ sessionId: z.string().min(1).max(128).optional() });

const PlanBody = z.object({
  plan: z.enum(['free', 'pro', 'enterprise']),
  /** Epoch ms when the plan ends; null means it does not end. */
  until: z.number().int().positive().nullable(),
  seatLimit: z.number().int().min(1).max(500).optional(),
  /** Needed when a running Stripe subscription would keep charging the learner. */
  overrideStripe: z.boolean().optional(),
});

const VoucherBody = z.object({
  tier: z.enum(['tcwa', 'tcwp', 'tcae']),
  delta: z
    .number()
    .int()
    .min(-50)
    .max(50)
    .refine((n) => n !== 0, 'Số thay đổi phải khác 0.'),
});

const ProgressBody = z.object({ action: z.enum(['reset', 'solve', 'unsolve']) });
const ResetAllBody = z.object({ confirm: z.string() });
const IssueCertificateBody = z.object({ pathId: z.string().min(1).max(128) });
const FeatureBody = z.object({ feature: z.enum(SITE_FEATURES), paused: z.boolean() });

function planView(e: EntitlementRecord) {
  return {
    uid: e.uid,
    plan: e.plan,
    effectivePlan: effectivePlanFor(e),
    status: isPlanExpired(e) ? ('expired' as const) : e.status,
    provider: e.provider ?? null,
    hasSubscription: Boolean(e.subscriptionId),
    currentPeriodEnd: e.currentPeriodEnd ?? null,
    seatLimit: e.seatLimit ?? null,
    vouchers: e.vouchers,
    retakeCooldownUntil: e.retakeCooldownUntil ?? null,
    receipts: e.receipts ?? [],
    updatedAt: e.updatedAt,
  };
}

/** Identity keys look like `google.com_<id>`; accounts without one use an invite code. */
const signInMethods = (keys: string[]) =>
  [...new Set(keys.map((key) => key.split('_')[0]!))].sort();

function certificateView(c: Certificate, name?: string) {
  return {
    id: c.id,
    uid: c.uid,
    ...(name ? { userName: name } : {}),
    pathId: c.pathId,
    pathTitle: c.pathTitle,
    issuedAt: c.issuedAt,
    solvedLabs: c.solvedLabIds.length,
    revoked: Boolean(c.revoked),
    revokedAt: c.revokedAt ?? null,
    revokedReason: c.revokedReason ?? null,
    isStaffPractice: Boolean(c.isStaffPractice),
  };
}

/** Full control over one account, plans, progress, certificates and the site itself. */
export function adminControlRoutes(
  store: PortalStore,
  labs: LabsService,
  site: SiteControlsService,
  auth: RequestHandler,
  staff: RequestHandler,
  opts: {
    sessionCache?: SessionCache;
    beforeDelete?: (uid: string) => Promise<unknown>;
  } = {},
) {
  const r = Router();
  r.use(auth, staff);

  const target = async (uid: unknown): Promise<User> => {
    const user = await store.getUser(String(uid));
    if (!user) throw new HttpError(404, 'Không tìm thấy tài khoản.', 'not_found');
    return user;
  };
  const audit = (
    actor: User,
    action: string,
    targetId: string,
    metadata?: Record<string, unknown>,
  ) =>
    store.addAuditLog?.({
      uid: actor.id,
      action,
      targetId,
      ...(metadata ? { metadata } : {}),
      createdAt: Date.now(),
    });

  r.get(
    '/users/:uid/control',
    wrap(async (req, res) => {
      const u = await target(req.params.uid);
      const [identities, sessions, tokens, entitlement, certificates, exams, orgs, logs] =
        await Promise.all([
          store.listUserIdentities?.(u.id) ?? [],
          store.listSessions(u.id),
          store.listApiTokens(u.id),
          store.getEntitlement(u.id),
          store.listCertificates(u.id),
          store.listExamAttempts(u.id),
          store.listOrganizationsForUser(u.id),
          store.listAuditLogs?.(500) ?? [],
        ]);
      const now = Date.now();
      res.json({
        profile: {
          id: u.id,
          name: u.name,
          role: u.role,
          disabled: Boolean(u.disabled),
          email: u.email ?? null,
          handle: u.handle ?? null,
          organization: u.organization ?? null,
          showOnLeaderboard: u.showOnLeaderboard ?? u.leaderboardOptIn ?? false,
          mfaEnabled: Boolean(u.mfaEnabled),
          createdAt: u.createdAt ?? null,
          lastLoginAt: u.lastLoginAt ?? null,
          rulesAcceptedAt: u.rulesAcceptedAt ?? null,
        },
        signInMethods: signInMethods(identities),
        sessions: sessions
          .filter((s) => !s.revoked && (!s.expiresAt || s.expiresAt > now))
          .map((s) => ({
            id: s.id,
            userAgent: s.userAgent ?? null,
            createdAt: s.createdAt,
            lastSeenAt: s.lastSeenAt,
            current: s.id === (req as Authed).sessionId,
          })),
        tokens: tokens
          .filter((t) => !t.revoked)
          .map((t) => ({
            id: t.id,
            name: t.name,
            prefix: t.prefix,
            createdAt: t.createdAt,
            lastUsedAt: t.lastUsedAt ?? null,
            expiresAt: t.expiresAt ?? null,
          })),
        plan: planView(entitlement ?? defaultEntitlement(u.id, 0)),
        certificates: certificates.map((c) => certificateView(c)),
        issuablePaths: LEARNING_PATHS.filter(
          (p) => !certificates.some((c) => c.pathId === p.id),
        ).map((p) => ({ id: p.id, title: p.title })),
        exams: exams.map((e) => ({
          id: e.id,
          tierTitle: e.tierTitle,
          status: e.status,
          scorePct: e.scorePct,
          startedAt: e.startedAt,
          finishedAt: e.finishedAt,
        })),
        organizations: orgs.map((o) => ({
          id: o.id,
          name: o.name,
          role: o.members.find((m) => m.uid === u.id)?.role ?? 'member',
        })),
        history: logs
          .filter((e) => e.targetId === u.id || e.uid === u.id)
          .slice(0, 100)
          .map((e) => ({
            ts: e.createdAt,
            actor: e.uid,
            action: e.action,
            targetId: e.targetId ?? null,
            metadata: e.metadata ?? null,
          })),
      });
    }),
  );

  /** What the learner list shows and changes besides progress: email, sign-in methods and plan. */
  r.get(
    '/accounts',
    wrap(async (_req, res) => {
      const [users, identities, records] = await Promise.all([
        store.listUsers(),
        store.listIdentities?.() ?? [],
        store.listEntitlements(),
      ]);
      const keys = new Map<string, string[]>();
      for (const i of identities) keys.set(i.uid, [...(keys.get(i.uid) ?? []), i.key]);
      const plans = new Map(records.map((e) => [e.uid, e]));
      res.json({
        accounts: users.map((u) => ({
          uid: u.id,
          email: u.email ?? null,
          signInMethods: signInMethods(keys.get(u.id) ?? []),
          plan: planView(plans.get(u.id) ?? defaultEntitlement(u.id, 0)),
        })),
      });
    }),
  );

  r.patch(
    '/users/:uid/profile',
    wrap(async (req, res) => {
      const u = await target(req.params.uid);
      const patch = parse(ProfileBody, req.body ?? {});
      if (patch.handle) {
        const owner = await store.findUserByHandle(patch.handle);
        if (owner && owner.id !== u.id)
          throw new HttpError(409, 'Biệt danh này đã có người dùng.', 'handle_taken');
      }
      await store.putUser({ ...u, ...patch });
      const before = Object.fromEntries(
        Object.keys(patch).map((k) => [k, u[k as keyof User] ?? null]),
      );
      await audit((req as Authed).user, 'admin_profile_updated', u.id, { before, after: patch });
      res.json({ ok: true });
    }),
  );

  r.post(
    '/users/:uid/sessions/revoke',
    wrap(async (req, res) => {
      const u = await target(req.params.uid);
      const { sessionId } = parse(SessionsBody, req.body ?? {});
      const own = (req as Authed).sessionId;
      const wanted = (await store.listSessions(u.id)).filter(
        (s) => !s.revoked && s.id !== own && (!sessionId || s.id === sessionId),
      );
      if (sessionId && !wanted.length)
        throw new HttpError(404, 'Phiên không tồn tại hoặc đã kết thúc.', 'not_found');
      for (const s of wanted) await store.revokeSession(u.id, s.id);
      await opts.sessionCache?.invalidateMany(wanted.map((s) => s.id));
      if (!sessionId) await revokeUserTokens(u.id);
      await audit((req as Authed).user, 'admin_sessions_revoked', u.id, { count: wanted.length });
      res.json({ ok: true, revoked: wanted.length });
    }),
  );

  r.post(
    '/users/:uid/tokens/:tokenId/revoke',
    wrap(async (req, res) => {
      const u = await target(req.params.uid);
      const tokenId = String(req.params.tokenId);
      if (!(await store.revokeApiToken(u.id, tokenId)))
        throw new HttpError(404, 'Không tìm thấy API token.', 'not_found');
      await audit((req as Authed).user, 'admin_token_revoked', u.id, { tokenId });
      res.json({ ok: true });
    }),
  );

  /** For a learner who lost the authenticator. Never for yourself: that would undo the unlock. */
  r.post(
    '/users/:uid/mfa/reset',
    wrap(async (req, res) => {
      const u = await target(req.params.uid);
      const actor = (req as Authed).user;
      if (u.id === actor.id)
        throw new HttpError(400, 'Không thể tự tắt xác thực 2 bước của mình tại đây.', 'forbidden');
      if (!u.mfaEnabled)
        throw new HttpError(400, 'Tài khoản này chưa bật xác thực 2 bước.', 'mfa_not_enabled');
      await store.putUser({ ...u, mfaEnabled: false, mfaBackupCodeHashes: [] });
      await audit(actor, 'admin_mfa_reset', u.id);
      res.json({ ok: true });
    }),
  );

  r.delete(
    '/users/:uid',
    wrap(async (req, _res, next) => {
      const uid = String(req.params.uid);
      if (opts.beforeDelete && uid !== (req as Authed).user.id && (await store.getUser(uid)))
        await opts.beforeDelete(uid);
      next();
    }),
  );

  // ----- Plans and vouchers -----

  r.get(
    '/subscriptions',
    wrap(async (_req, res) => {
      const [users, records] = await Promise.all([store.listUsers(), store.listEntitlements()]);
      const names = new Map(users.map((u) => [u.id, u]));
      const now = Date.now();
      const rows = records
        .map((e) => ({
          ...planView(e),
          userName: names.get(e.uid)?.name ?? e.uid,
          email: names.get(e.uid)?.email ?? null,
        }))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      const paying = rows.filter((x) => x.effectivePlan !== 'free');
      res.json({
        summary: {
          pro: paying.filter((x) => x.effectivePlan === 'pro').length,
          enterprise: paying.filter((x) => x.effectivePlan === 'enterprise').length,
          expiringSoon: paying.filter(
            (x) => x.currentPeriodEnd && x.currentPeriodEnd - now < 7 * 86_400_000,
          ).length,
          needsAttention: rows.filter((x) => x.status === 'expired' || x.status === 'past_due')
            .length,
        },
        rows,
      });
    }),
  );

  r.put(
    '/users/:uid/plan',
    wrap(async (req, res) => {
      const u = await target(req.params.uid);
      const body = parse(PlanBody, req.body ?? {});
      const now = Date.now();
      if (body.plan !== 'free' && body.until !== null && body.until <= now)
        throw new HttpError(400, 'Ngày hết hạn phải ở tương lai.', 'bad_request');
      let before: ReturnType<typeof planView> | undefined;
      const saved = await store.updateEntitlement(u.id, (current) => {
        const cur = current ?? defaultEntitlement(u.id, now);
        const stripeRunning =
          cur.provider === 'stripe' && Boolean(cur.subscriptionId) && cur.status !== 'canceled';
        if (stripeRunning && !body.overrideStripe)
          throw new HttpError(
            409,
            'Stripe vẫn đang thu tiền học viên này. Hãy hủy gói trong Stripe trước, hoặc tích ô xác nhận vẫn đổi.',
            'stripe_subscription_active',
          );
        before = planView(cur);
        const { currentPeriodEnd: _end, seatLimit: _seats, ...rest } = cur;
        return {
          ...rest,
          plan: body.plan,
          status: 'active',
          provider: 'manual',
          ...(body.plan !== 'free' && body.until !== null ? { currentPeriodEnd: body.until } : {}),
          ...(body.plan === 'enterprise'
            ? { seatLimit: body.seatLimit ?? cur.seatLimit ?? 25 }
            : {}),
          updatedAt: now,
        };
      });
      await audit((req as Authed).user, 'admin_plan_changed', u.id, {
        from: before?.plan ?? 'free',
        fromUntil: before?.currentPeriodEnd ?? null,
        to: saved.plan,
        until: saved.currentPeriodEnd ?? null,
        ...(body.overrideStripe ? { overrideStripe: true } : {}),
      });
      res.json(planView(saved));
    }),
  );

  r.post(
    '/users/:uid/vouchers',
    wrap(async (req, res) => {
      const u = await target(req.params.uid);
      const { tier, delta } = parse(VoucherBody, req.body ?? {});
      const saved = await store.updateEntitlement(u.id, (current) => {
        const cur = current ?? defaultEntitlement(u.id);
        const next = (cur.vouchers[tier] ?? 0) + delta;
        if (next < 0)
          throw new HttpError(409, 'Tài khoản này không có đủ lượt thi để bớt.', 'conflict');
        return { ...cur, vouchers: { ...cur.vouchers, [tier]: next }, updatedAt: Date.now() };
      });
      await audit((req as Authed).user, 'admin_vouchers_changed', u.id, {
        tier,
        delta,
        now: saved.vouchers[tier],
      });
      res.json(planView(saved));
    }),
  );

  r.post(
    '/users/:uid/cooldown/clear',
    wrap(async (req, res) => {
      const u = await target(req.params.uid);
      const saved = await store.updateEntitlement(u.id, (current) => {
        const { retakeCooldownUntil: _until, ...rest } = current ?? defaultEntitlement(u.id);
        return { ...rest, updatedAt: Date.now() };
      });
      await audit((req as Authed).user, 'admin_exam_cooldown_cleared', u.id);
      res.json(planView(saved));
    }),
  );

  // ----- Progress -----

  r.patch(
    '/users/:uid/progress/:labId',
    wrap(async (req, res) => {
      const u = await target(req.params.uid);
      const labId = String(req.params.labId);
      if (!labs.allCatalogSpecs().some((l) => l.id === labId))
        throw new HttpError(404, 'Không tìm thấy lab.', 'not_found');
      const { action } = parse(ProgressBody, req.body ?? {});
      const before = await store.getProgress(u.id, labId);
      const now = Date.now();
      const { solvedAt: _solved, ...unsolved } = before;
      const next =
        action === 'reset'
          ? emptyProgress()
          : action === 'solve'
            ? {
                ...before,
                firstOpenAt: before.firstOpenAt ?? now,
                solvedAt: before.solvedAt ?? now,
              }
            : unsolved;
      await store.putProgress(u.id, labId, next);
      await audit((req as Authed).user, `admin_progress_${action}`, u.id, { labId, before });
      const certificates =
        action === 'solve'
          ? []
          : (await store.listCertificates(u.id)).filter(
              (c) => !c.revoked && c.solvedLabIds.includes(labId),
            );
      res.json({ ok: true, certificatesUsingLab: certificates.map((c) => c.id) });
    }),
  );

  r.post(
    '/users/:uid/progress/reset-all',
    wrap(async (req, res) => {
      const u = await target(req.params.uid);
      if (parse(ResetAllBody, req.body ?? {}).confirm !== u.id)
        throw new HttpError(400, 'Nhập ID tài khoản để xác nhận.', 'bad_request');
      const entries = await store.listUserProgress(u.id);
      // The previous values go to the audit log in small batches, so a mistake can be put back.
      for (let i = 0; i < entries.length; i += 50) {
        await audit((req as Authed).user, 'admin_progress_reset_all', u.id, {
          before: Object.fromEntries(
            entries.slice(i, i + 50).map((e) => [e.labId, e.progress] as const),
          ),
        });
      }
      for (const e of entries) await store.putProgress(u.id, e.labId, emptyProgress());
      res.json({ ok: true, reset: entries.length });
    }),
  );

  // ----- Certificates -----

  r.get(
    '/certificates',
    wrap(async (_req, res) => {
      const [users, certs] = await Promise.all([store.listUsers(), store.listAllCertificates()]);
      const names = new Map(users.map((u) => [u.id, u.name]));
      res.json({ certificates: certs.map((c) => certificateView(c, names.get(c.uid) ?? c.uid)) });
    }),
  );

  r.post(
    '/users/:uid/certificates',
    wrap(async (req, res) => {
      const u = await target(req.params.uid);
      const { pathId } = parse(IssueCertificateBody, req.body ?? {});
      const path = LEARNING_PATHS.find((p) => p.id === pathId);
      if (!path) throw new HttpError(404, 'Không tìm thấy lộ trình.', 'not_found');
      if ((await store.listCertificates(u.id)).some((c) => c.pathId === pathId))
        throw new HttpError(409, 'Tài khoản này đã có chứng chỉ đó.', 'conflict');
      const solved = new Set(
        (await store.listUserProgress(u.id)).filter((e) => e.progress.solvedAt).map((e) => e.labId),
      );
      const cert: Certificate = {
        id: certCode(u.id, path.id),
        uid: u.id,
        pathId: path.id,
        pathTitle: path.title,
        issuedAt: Date.now(),
        solvedLabIds: path.labIds.filter((id) => solved.has(id)),
      };
      await store.putCertificate(cert);
      await audit((req as Authed).user, 'admin_certificate_issued', u.id, {
        certId: cert.id,
        pathId,
        solved: cert.solvedLabIds.length,
        of: path.labIds.length,
      });
      res.status(201).json(certificateView(cert));
    }),
  );

  r.post(
    '/certificates/:certId/restore',
    wrap(async (req, res) => {
      const found = await store.findCertificateById(String(req.params.certId));
      if (!found) throw new HttpError(404, 'Không tìm thấy chứng chỉ.', 'not_found');
      if (!found.revoked) throw new HttpError(409, 'Chứng chỉ này chưa bị thu hồi.', 'conflict');
      const { revoked: _r, revokedAt, revokedReason, ...valid } = found;
      await store.putCertificate(valid);
      await audit((req as Authed).user, 'admin_certificate_restored', found.id, {
        holderUid: found.uid,
        revokedAt: revokedAt ?? null,
        revokedReason: revokedReason ?? null,
      });
      res.json(certificateView(valid));
    }),
  );

  // ----- Site -----

  r.get(
    '/site',
    wrap(async (_req, res) => {
      const [controls, maintenance] = await Promise.all([
        site.get(),
        labs.getMaintenanceStateAsync(),
      ]);
      res.json({ features: SITE_FEATURES, ...controls, maintenance });
    }),
  );

  r.patch(
    '/site/features',
    wrap(async (req, res) => {
      const { feature, paused } = parse(FeatureBody, req.body ?? {});
      res.json(await site.setPaused(feature, paused, (req as Authed).user.id));
    }),
  );

  return r;
}
