import { createHash } from 'node:crypto';
import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError, type ZodTypeAny, type z } from 'zod';
import { parseCookies } from '@try2at/shared';
import { redactSecrets, safeEqual, verify } from '../../core/crypto.ts';
import type { SessionCache } from '../../core/distributed-cache.ts';
import { normalizePortalRole, type AnyRole } from '../../core/identity.ts';
import { INTERNAL_KEY_HEADER, isPrivateOrLoopbackIp } from '../../core/internal-contract.ts';
import { redactLogText } from '../../core/logger.ts';
import {
  AccountDeletionUnavailableError,
  OrganizationOwnerUnavailableError,
  type PortalStore,
  type RateLimitResult,
  type User,
} from '../../core/store.ts';
import { buildOutboundTraceHeaders, reportError } from '../../core/telemetry.ts';
import type { Config } from './config.ts';
import {
  createSecurityHeadersMiddleware,
  type SecurityHeadersOptions,
} from './security-headers.ts';

/**
 * API-007: Canonical error code catalog for client localization & contract enforcement.
 */
export const API_ERROR_CODES = {
  bad_request: { status: 400, message: 'Invalid request payload.' },
  bad_input: { status: 400, message: 'Missing required fields.' },
  invalid_cursor: { status: 400, message: 'Invalid pagination cursor.' },
  invalid_limit: { status: 400, message: 'Invalid page size limit.' },
  cannot_disable_self: {
    status: 400,
    message: 'You cannot disable your own account.',
  },
  self_role_change_forbidden: {
    status: 400,
    message: 'You cannot change your own role.',
  },
  self_delete_forbidden: { status: 400, message: 'You cannot delete your own staff account here.' },
  token_limit_reached: {
    status: 400,
    message: 'Maximum number of active API tokens reached.',
  },
  invalid_reset_token: {
    status: 400,
    message: 'Password reset link is invalid or has expired.',
  },
  weak_password: {
    status: 400,
    message: 'Password does not meet minimum security requirements.',
  },
  mfa_not_initialized: {
    status: 400,
    message: 'Initialize MFA setup before enabling it.',
  },
  mfa_not_enabled: {
    status: 400,
    message: 'Two-factor authentication (MFA) is not enabled.',
  },
  unauthenticated: { status: 401, message: 'Authentication required. Please sign in.' },
  invalid_invite: { status: 401, message: 'Invalid invite code.' },
  invalid_identity: { status: 401, message: 'Unable to verify sign-in identity.' },
  invalid_token: { status: 401, message: 'API token is invalid or revoked.' },
  invalid_mfa_code: { status: 401, message: 'Invalid MFA or backup recovery code.' },
  invalid_webhook_signature: { status: 401, message: 'Invalid webhook signature.' },
  invalid_scim_token: { status: 401, message: 'Invalid or missing SCIM bearer token.' },
  invalid_sso_state: { status: 401, message: 'SSO state token is invalid or has expired.' },
  invalid_saml_assertion: {
    status: 401,
    message: 'SAML 2.0 assertion failed cryptographic or claim validation.',
  },
  session_revoked: { status: 401, message: 'Session has been revoked.' },
  missing_internal_key: { status: 401, message: 'Missing internal service authentication key.' },
  voucher_required: {
    status: 402,
    message: 'An exam voucher is required to start this certification exam.',
  },
  forbidden: { status: 403, message: 'You do not have permission to perform this action.' },
  entitlement_required: {
    status: 403,
    message: 'Your current plan does not include access to this feature.',
  },
  pro_required: {
    status: 403,
    message: 'Pro plan is required to access this feature.',
  },
  enterprise_required: {
    status: 403,
    message: 'Enterprise plan is required to access this feature.',
  },
  sandbox_disabled: {
    status: 403,
    message: 'Sandbox billing confirmation is disabled in production.',
  },
  csrf: { status: 403, message: 'Invalid request (CSRF validation failed).' },
  account_disabled: { status: 403, message: 'This account has been disabled.' },
  registration_disabled: {
    status: 403,
    message: 'Direct unauthenticated registration is disabled.',
  },
  certificate_revoked: {
    status: 410,
    message: 'This certificate has been revoked and cannot be downloaded.',
  },
  staff_practice_certificate: {
    status: 403,
    message: 'Staff practice run — not a public credential.',
  },
  code_login_disabled: { status: 403, message: 'Access code sign-in is disabled.' },
  invite_required: { status: 403, message: 'Account is not linked to an invite code.' },
  hint_locked: {
    status: 403,
    message: 'You have not met the requirements to unlock this hint level yet.',
  },
  capstone_no_hints: { status: 403, message: 'Capstone assessments do not provide guided hints.' },
  writeup_locked: { status: 403, message: 'Official writeup is not unlocked yet.' },
  invalid_internal_key: { status: 403, message: 'Invalid internal service authentication key.' },
  internal_network_only: {
    status: 403,
    message: 'Internal endpoints accept connections from private networks only.',
  },
  not_found: { status: 404, message: 'Requested resource not found.' },
  not_enabled: { status: 404, message: 'This feature is not enabled.' },
  invite_taken: { status: 409, message: 'This invite code has already been claimed.' },
  account_exists: { status: 409, message: 'An account with this email already exists.' },
  HANDLE_TAKEN: { status: 409, message: 'This handle is already taken.' },
  seat_limit_reached: {
    status: 409,
    message: 'Organization seat limit reached. Upgrade seats before adding more members.',
  },
  slug_taken: { status: 409, message: 'Organization slug is already in use.' },
  payload_too_large: { status: 413, message: 'Payload exceeds the maximum allowed size.' },
  rate_limited: { status: 429, message: 'Too many requests. Please try again shortly.' },
  retake_cooldown: {
    status: 429,
    message: 'Exam retake cooldown is active. Please try again later.',
  },
  invite_limit: { status: 429, message: 'Maximum number of active invite codes reached.' },
  internal: { status: 500, message: 'Internal server error.' },
  runtime_unavailable: { status: 503, message: 'Lab runtime is temporarily unavailable.' },
  provider_not_configured: {
    status: 503,
    message: 'Selected payment provider is not configured on this server.',
  },
  sso_not_configured: {
    status: 404,
    message: 'Enterprise SSO is not configured or enabled for this organization.',
  },
} as const;

export type ApiErrorCode = keyof typeof API_ERROR_CODES;

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'error',
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export interface Authed extends Request {
  user: User;
  sessionId?: string;
  authMethod?: 'session' | 'token';
  apiTokenId?: string;
  requestId?: string;
  traceId?: string;
  spanId?: string;
  traceparent?: string;
  rawBody?: string;
}

export interface StructuredRequestLog {
  ts: string;
  level: 'info' | 'warn' | 'error';
  service?: string;
  event: 'http_request';
  requestId: string;
  traceId?: string;
  traceparent?: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
  uid: string | null;
  labId: string | null;
}

export const wrap =
  (
    fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown,
  ): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export const parse = <T extends ZodTypeAny>(schema: T, data: unknown): z.infer<T> => {
  const r = schema.safeParse(data);
  if (!r.success) {
    const firstMsg = r.error.issues[0]?.message;
    throw new HttpError(400, firstMsg || 'Invalid request data.', 'bad_request');
  }
  return r.data;
};

export function securityHeaders(opts?: SecurityHeadersOptions): RequestHandler {
  return createSecurityHeadersMiddleware(opts);
}

/**
 * API-014 / API-015 / API-016 / OBS-002 / OBS-005 / OBS-008:
 * Structured per-request JSON logger carrying service, requestId, traceId, uid, labId,
 * status, and durationMs. Automatically redacts flags, tokens, cookies, passwords, and secrets.
 */
export function requestLogger(
  sink?: (entry: StructuredRequestLog) => void,
  secrets: readonly (string | undefined)[] = [],
): RequestHandler {
  const emit =
    sink ??
    (process.env.PORTAL_REQUEST_LOG === '1'
      ? (entry: StructuredRequestLog) => {
          console.log(redactLogText(JSON.stringify(entry), secrets));
        }
      : undefined);

  return (req, res, next) => {
    if (!emit) return next();
    const start = performance.now();
    res.on('finish', () => {
      const rawPath = req.path || req.originalUrl.split('?')[0] || '/';
      let decodedPath = rawPath;
      try {
        decodedPath = decodeURIComponent(rawPath);
      } catch {
        // keep rawPath if malformed percent-encoding
      }
      const cleanPath = redactLogText(decodedPath, secrets);
      const labMatch =
        /^\/api\/labs\/([^/]+)/.exec(cleanPath) ??
        /^\/api\/internal\/lab-manifest\/([^/]+)/.exec(cleanPath);
      const labId = labMatch ? labMatch[1] : null;
      const uid = (req as Partial<Authed>).user?.id ?? null;
      const status = res.statusCode;
      const entry: StructuredRequestLog = {
        ts: new Date().toISOString(),
        level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
        service: 'portal',
        event: 'http_request',
        requestId: String(res.locals.requestId ?? ''),
        traceId: String(res.locals.traceId ?? res.locals.requestId ?? ''),
        ...(typeof res.locals.traceparent === 'string'
          ? { traceparent: res.locals.traceparent }
          : {}),
        method: req.method,
        path: cleanPath,
        status,
        durationMs: Math.round((performance.now() - start) * 100) / 100,
        uid,
        labId,
      };
      emit(entry);
    });
    next();
  };
}

/**
 * API-012 / API-013 / API-034 / API-037: Shared rate-limit enforcement helper.
 * Always attaches `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset` headers.
 * When exceeded, attaches `Retry-After` and throws `429 rate_limited`.
 */
export async function checkRateLimit(
  store: PortalStore,
  res: Response | undefined,
  key: string,
  limit: number,
  windowMs: number,
  message = 'Too many requests. Please wait a few minutes and try again.',
): Promise<RateLimitResult> {
  let info: RateLimitResult;
  if (store.rateHitInfo) {
    info = await store.rateHitInfo(key, limit, windowMs);
  } else {
    const allowed = await store.rateHit(key, limit, windowMs);
    const resetAt = Date.now() + windowMs;
    info = {
      allowed,
      limit,
      remaining: allowed ? Math.max(0, limit - 1) : 0,
      resetAt,
      retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil(windowMs / 1000)),
    };
  }

  if (res) {
    res.setHeader('X-RateLimit-Limit', String(info.limit));
    res.setHeader('X-RateLimit-Remaining', String(info.remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(info.resetAt / 1000)));
  }

  if (!info.allowed) {
    const retryAfter = Math.max(1, info.retryAfterSeconds);
    if (res) {
      res.setHeader('Retry-After', String(retryAfter));
    }
    throw new HttpError(429, message, 'rate_limited', { retryAfterSeconds: retryAfter });
  }
  return info;
}

/**
 * Peek a rate-limit bucket without consuming a token.
 * Used before authentication checks so successful logins never consume brute-force buckets.
 */
export async function assertNotRateLimited(
  store: PortalStore,
  res: Response | undefined,
  key: string,
  limit: number,
  windowMs: number,
  message = 'Too many failed sign-in attempts. Please wait a few minutes and try again.',
): Promise<RateLimitResult | null> {
  if (!store.ratePeek) return null;
  const info = await store.ratePeek(key, limit, windowMs);
  if (!info.allowed) {
    const retryAfter = Math.max(1, info.retryAfterSeconds);
    if (res) {
      res.setHeader('X-RateLimit-Limit', String(info.limit));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(info.resetAt / 1000)));
      res.setHeader('Retry-After', String(retryAfter));
    }
    throw new HttpError(429, message, 'rate_limited', { retryAfterSeconds: retryAfter });
  }
  return info;
}

/**
 * Record a failed authentication attempt in the rate-limit bucket without throwing 429 on the failing attempt itself.
 * Attaches updated `X-RateLimit-*` headers so clients know remaining failed-attempt budget.
 */
export async function recordRateLimitFailure(
  store: PortalStore,
  res: Response | undefined,
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult> {
  let info: RateLimitResult;
  if (store.rateHitInfo) {
    info = await store.rateHitInfo(key, limit, windowMs);
  } else {
    const allowed = await store.rateHit(key, limit, windowMs);
    const resetAt = Date.now() + windowMs;
    info = {
      allowed,
      limit,
      remaining: allowed ? Math.max(0, limit - 1) : 0,
      resetAt,
      retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil(windowMs / 1000)),
    };
  }
  if (res) {
    res.setHeader('X-RateLimit-Limit', String(info.limit));
    res.setHeader('X-RateLimit-Remaining', String(info.remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(info.resetAt / 1000)));
  }
  return info;
}

/**
 * Chống CSRF: yêu cầu ghi phải mang header tuỳ biến (form chéo trang không gửi được
 * mà không qua preflight) và, nếu có Origin hoặc Referer, phải đúng origin của web.
 *
 * Service-to-service endpoints (`/internal/*` and `POST /labs/:id/steps`) never accept
 * browser session cookies and are strictly authenticated via `X-Internal-Key`.
 */
export function csrf(cfg: Config): RequestHandler {
  return (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.path.startsWith('/internal/') || req.path === '/internal') {
      return next();
    }
    if (req.method === 'POST' && /^\/labs\/[^/]+\/steps\/?$/.test(req.path)) {
      return next();
    }
    // Unauthenticated payment webhooks verify cryptographic HMAC signatures instead of browser CSRF headers.
    if (req.method === 'POST' && /^\/billing\/webhooks\/(stripe|payos)\/?$/.test(req.path)) {
      return next();
    }
    // Enterprise SCIM 2.0 provisioning endpoints authenticate via org-scoped Bearer SCIM tokens.
    if (/^\/orgs\/[^/]+\/scim\/v2\/Users(?:\/[^/]+)?\/?$/.test(req.path)) {
      return next();
    }
    // Enterprise SAML 2.0 ACS receives cross-site HTTP-POST bindings verified via cryptographic RSA-SHA256 XML signatures.
    if (req.method === 'POST' && /^\/auth\/saml\/[^/]+\/acs\/?$/.test(req.path)) {
      return next();
    }
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && /^Bearer\s+try2at_/i.test(authHeader.trim())) {
      return next();
    }
    if (req.headers['x-requested-with'] !== 'fetch')
      return next(new HttpError(403, 'Missing required CSRF request header.', 'csrf'));
    const o = req.headers.origin;
    if (o !== undefined) {
      if (o !== cfg.webOrigin) return next(new HttpError(403, 'Origin is not allowed.', 'csrf'));
    } else if (typeof req.headers.referer === 'string' && req.headers.referer.trim()) {
      let refOrigin = '';
      try {
        refOrigin = new URL(req.headers.referer).origin;
      } catch {
        return next(new HttpError(403, 'Invalid Referer header.', 'csrf'));
      }
      if (refOrigin !== cfg.webOrigin)
        return next(new HttpError(403, 'Origin is not allowed.', 'csrf'));
    }
    next();
  };
}

/**
 * INT-004 / INT-005 / INT-023 / INT-024 / INT-025:
 * Strict service-to-service authentication via `X-Internal-Key` using constant-time `safeEqual`.
 * - Never accepts normal user session cookies or user API tokens.
 * - Missing `X-Internal-Key` header -> 401 `missing_internal_key`.
 * - Wrong key or unconfigured server key -> 403 `invalid_internal_key`.
 * - Supports zero-downtime dual-key rotation via `cfg.previousInternalApiKeys`.
 */
export function requireInternalKey(cfg: Config): RequestHandler {
  return (req, _res, next) => {
    if (cfg.internalRequirePrivateIp) {
      const ip = req.ip || req.socket?.remoteAddress;
      if (!isPrivateOrLoopbackIp(ip)) {
        return next(
          new HttpError(
            403,
            'Internal endpoints accept connections from private networks only.',
            'internal_network_only',
          ),
        );
      }
    }

    const rawHeader = req.headers[INTERNAL_KEY_HEADER];
    const provided = typeof rawHeader === 'string' ? rawHeader.trim() : '';
    if (!provided) {
      return next(
        new HttpError(401, 'Missing internal service authentication key.', 'missing_internal_key'),
      );
    }

    const validKeys = [cfg.internalApiKey, ...(cfg.previousInternalApiKeys ?? [])].filter(
      (k): k is string => typeof k === 'string' && k.length > 0,
    );
    if (validKeys.length === 0) {
      return next(
        new HttpError(403, 'Invalid internal service authentication key.', 'invalid_internal_key'),
      );
    }

    // Check every candidate key without early exit to avoid leaking key-rotation count/position.
    let matched = false;
    for (const candidate of validKeys) {
      if (safeEqual(provided, candidate)) {
        matched = true;
      }
    }
    if (!matched) {
      return next(
        new HttpError(403, 'Invalid internal service authentication key.', 'invalid_internal_key'),
      );
    }
    next();
  };
}

export const SESSION_COOKIE = 'psess';

/**
 * Trên HTTPS dùng tiền tố `__Host-`: trình duyệt không cho tên miền phụ (nơi chạy lab cố ý có
 * lỗ hổng) ghi đè cookie này. Không đọc lại tên cũ, nếu không việc chặn thành vô nghĩa.
 */
/** Cookies ignore ports, so the local console needs its own name next to `npm run dev`. */
export const LOCAL_ADMIN_COOKIE = 'try2at_admin';

export const sessionCookieName = (cfg: {
  secureCookies?: boolean;
  adminSurface?: Config['adminSurface'];
}): string => {
  if (cfg.adminSurface === 'local') return LOCAL_ADMIN_COOKIE;
  return cfg.secureCookies ? `__Host-${SESSION_COOKIE}` : SESSION_COOKIE;
};

const sha256Hex = (value: string) => createHash('sha256').update(value).digest('hex');

export function requireAuth(
  cfg: Config,
  storeOrGetUser: PortalStore | ((id: string) => Promise<User | null>),
  sessionCache?: SessionCache,
): RequestHandler {
  const store = typeof storeOrGetUser === 'function' ? null : storeOrGetUser;
  const getUser =
    typeof storeOrGetUser === 'function'
      ? storeOrGetUser
      : (id: string) => storeOrGetUser.getUser(id);

  return wrap(async (req, _res, next) => {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string') {
      const m = /^Bearer\s+(try2at_[a-zA-Z0-9_-]{16,128})$/i.exec(authHeader.trim());
      if (m) {
        if (!store)
          throw new HttpError(401, 'API token authentication unavailable', 'unauthenticated');
        const tokenHash = sha256Hex(m[1]);
        const record = await store.findApiTokenByHash(tokenHash);
        const now = Date.now();
        if (!record || record.revoked || (record.expiresAt && record.expiresAt <= now)) {
          throw new HttpError(401, 'Invalid or revoked API token.', 'invalid_token');
        }
        const u = await getUser(record.uid);
        if (!u) throw new HttpError(401, 'Authentication required.', 'unauthenticated');
        if (await store.isAccountDeletionBlocking(u.id))
          throw new HttpError(
            409,
            'Account deletion is in progress. Contact support if it does not finish.',
            'account_deletion_in_progress',
          );
        if (u.disabled)
          throw new HttpError(403, 'This account has been disabled.', 'account_disabled');
        assertTokenScope(req, record.scopes);
        await store.touchApiToken?.(record.id, now);
        (req as Authed).user = u;
        (req as Authed).authMethod = 'token';
        (req as Authed).apiTokenId = record.id;
        return next();
      }
      if (/^Bearer\s+/i.test(authHeader.trim())) {
        throw new HttpError(401, 'Invalid API token format.', 'invalid_token');
      }
    }

    const s = verify<{ uid: string; sid?: string }>(
      cfg.master,
      parseCookies(req.headers.cookie)[sessionCookieName(cfg)],
    );
    const u = s && (await getUser(s.uid));
    if (!u) throw new HttpError(401, 'Authentication required.', 'unauthenticated');
    if (store && (await store.isAccountDeletionBlocking(u.id)))
      throw new HttpError(
        409,
        'Account deletion is in progress. Contact support if it does not finish.',
        'account_deletion_in_progress',
      );
    if (u.disabled) throw new HttpError(403, 'This account has been disabled.', 'account_disabled');

    if (s.sid && store) {
      // P0-5A / T2: Fail-closed O(1) distributed-cached session verification (30s TTL + instant invalidation).
      const sess = sessionCache
        ? await sessionCache.get(store, s.sid)
        : await store.getSession(s.sid);
      if (
        !sess ||
        sess.revoked ||
        sess.uid !== u.id ||
        (sess.expiresAt && sess.expiresAt <= Date.now())
      ) {
        if (sessionCache) await sessionCache.invalidate(s.sid);
        throw new HttpError(401, 'Session has been revoked or expired.', 'session_revoked');
      }
    }

    (req as Authed).user = u;
    (req as Authed).sessionId = s.sid;
    (req as Authed).authMethod = 'session';
    next();
  });
}

/** What each API token permission opens. `cli:full` opens everything the account can do. */
const TOKEN_SCOPE_RULES: { scope: string; methods: string[]; path: RegExp }[] = [
  { scope: 'read:profile', methods: ['GET', 'HEAD'], path: /^\/api\/me\/?$/ },
  {
    scope: 'read:progress',
    methods: ['GET', 'HEAD'],
    path: /^\/api\/(me\/(progress|analytics|activity|topic-progress|missions)|leaderboard|paths|certificates)(\/|$)/,
  },
  { scope: 'read:labs', methods: ['GET', 'HEAD'], path: /^\/api\/(labs|home|bookmarks)(\/|$)/ },
  { scope: 'write:labs', methods: ['GET', 'HEAD', 'POST', 'DELETE'], path: /^\/api\/labs(\/|$)/ },
];

function assertTokenScope(req: Request, scopes: readonly string[]): void {
  if (scopes.includes('cli:full')) return;
  const path = (req.originalUrl || req.url).split('?')[0]!;
  const allowed = TOKEN_SCOPE_RULES.some(
    (rule) =>
      scopes.includes(rule.scope) && rule.methods.includes(req.method) && rule.path.test(path),
  );
  if (!allowed)
    throw new HttpError(403, 'This API token does not have permission for that.', 'token_scope');
}

/** AUT-020: Canonical alias for requireAuth on authenticated server routes. */
export const requireUser = requireAuth;

/** AUT-033: Role-based access control guard for server routes. */
export function requireRole(...allowedRoles: AnyRole[]): RequestHandler {
  const allowed = new Set(allowedRoles.map(normalizePortalRole));
  return (req, _res, next) => {
    const user = (req as Partial<Authed>).user;
    if (!user) return next(new HttpError(401, 'Authentication required.', 'unauthenticated'));
    if (!allowed.has(user.role))
      return next(new HttpError(403, 'Instructor or staff role required.', 'forbidden'));
    next();
  };
}

export const requireStaff: RequestHandler = requireRole('staff');

/**
 * OBS-026: Gate operational observability endpoints (`/api/metrics`) behind EITHER
 * a valid `X-Internal-Key` (for Prometheus/Cloud Monitoring scrapers) OR an authenticated
 * `staff` session/token. Anonymous callers receive 401; non-staff students receive 403.
 */
export function requireStaffOrInternalKey(cfg: Config, auth: RequestHandler): RequestHandler {
  const internalGuard = requireInternalKey(cfg);
  return (req, res, next) => {
    const rawHeader = req.headers[INTERNAL_KEY_HEADER];
    if (typeof rawHeader === 'string' && rawHeader.trim().length > 0) {
      return internalGuard(req, res, next);
    }
    return auth(req, res, (err?: unknown) => {
      if (err) return next(err);
      return requireStaff(req, res, next);
    });
  };
}

export const notFound: RequestHandler = (_q, _r, next) =>
  next(new HttpError(404, 'Resource not found.', 'not_found'));

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AccountDeletionUnavailableError) {
    return void res.status(409).json({ error: err.message, code: 'account_deletion_in_progress' });
  }
  if (err instanceof OrganizationOwnerUnavailableError) {
    return void res
      .status(409)
      .json({ error: err.message, code: 'organization_owner_unavailable' });
  }
  if (err instanceof HttpError) {
    return void res.status(err.status).json({
      error: err.message,
      code: err.code,
      ...(err.details ?? {}),
    });
  }
  if (err instanceof ZodError) {
    return void res.status(400).json({
      error: 'Invalid request data.',
      code: 'bad_request',
    });
  }
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return void res.status(413).json({
      error: 'Payload exceeds the maximum allowed size.',
      code: 'payload_too_large',
    });
  }
  if (err?.type === 'entity.parse.failed') {
    return void res.status(400).json({
      error: 'Malformed JSON payload.',
      code: 'bad_request',
    });
  }
  // API-008 / API-009 / API-016: Never leak stack traces, DB/collection internals, flags, or secrets.
  console.error(redactSecrets(err instanceof Error ? `${err.name}: ${err.message}` : String(err)));
  const tracedReq = req as Partial<Authed>;
  void reportError(err, {
    service: 'portal',
    traceId: typeof res.locals.traceId === 'string' ? res.locals.traceId : tracedReq.traceId,
    spanId: typeof res.locals.spanId === 'string' ? res.locals.spanId : tracedReq.spanId,
    traceparent:
      typeof res.locals.traceparent === 'string' ? res.locals.traceparent : tracedReq.traceparent,
    requestId:
      typeof res.locals.requestId === 'string' ? res.locals.requestId : tracedReq.requestId,
    uid: tracedReq.user?.id,
    method: req.method,
    path: req.originalUrl || req.path,
  });
  res.status(500).json({
    error: 'Internal server error.',
    code: 'internal',
  });
};

/** Extract child W3C trace headers from an incoming Express request for outbound service calls. */
export function traceHeadersFromRequest(
  req?: Partial<Authed>,
  extra: Record<string, string> = {},
): Record<string, string> {
  return buildOutboundTraceHeaders(
    {
      traceparent: req?.traceparent,
      traceId: req?.traceId,
      requestId: req?.requestId,
    },
    extra,
  );
}

/** API-018: Đặt thời gian chờ mặc định cho mọi lệnh gọi HTTP ra ngoài (kèm W3C traceparent nếu có). */
export function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 5000,
  traceCtx?: { traceparent?: string; traceId?: string; requestId?: string },
): ReturnType<typeof fetch> {
  let headers = init.headers;
  if (traceCtx) {
    const outboundTrace = buildOutboundTraceHeaders(traceCtx);
    const merged = new Headers(init.headers);
    for (const [k, v] of Object.entries(outboundTrace)) {
      if (!merged.has(k)) merged.set(k, v);
    }
    headers = merged;
  }
  return fetch(url, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(timeoutMs) });
}
