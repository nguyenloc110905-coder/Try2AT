import { createHash, randomUUID } from 'node:crypto';
import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError, type ZodTypeAny, type z } from 'zod';
import { parseCookies } from '@try2at/shared';
import { redactFlags, verify } from '../../core/crypto.ts';
import { normalizePortalRole, type AnyRole } from '../../core/identity.ts';
import type { PortalStore, User } from '../../core/store.ts';
import type { Config } from './config.ts';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'error',
  ) {
    super(message);
  }
}

export interface Authed extends Request {
  user: User;
  sessionId?: string;
  authMethod?: 'session' | 'token';
  apiTokenId?: string;
}

export const wrap =
  (
    fn: (req: any, res: Response, next: NextFunction) => Promise<unknown> | unknown,
  ): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export const parse = <T extends ZodTypeAny>(schema: T, data: unknown): z.infer<T> => {
  const r = schema.safeParse(data);
  if (!r.success) {
    const firstMsg = r.error.issues[0]?.message;
    throw new HttpError(400, firstMsg || 'dữ liệu không hợp lệ', 'bad_request');
  }
  return r.data;
};

export function securityHeaders(): RequestHandler {
  return (req, res, next) => {
    const rawId = req.headers['x-request-id'];
    const rid =
      typeof rawId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(rawId) ? rawId : randomUUID();
    res.locals.requestId = rid;
    res.setHeader('X-Request-Id', rid);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    next();
  };
}

/**
 * Chống CSRF: yêu cầu ghi phải mang header tuỳ biến (form chéo trang không gửi được
 * mà không qua preflight) và, nếu có Origin hoặc Referer, phải đúng origin của web.
 */
export function csrf(cfg: Config): RequestHandler {
  return (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && /^Bearer\s+try2at_/i.test(authHeader.trim())) {
      return next();
    }
    if (req.headers['x-requested-with'] !== 'fetch')
      return next(new HttpError(403, 'thiếu header yêu cầu', 'csrf'));
    const o = req.headers.origin;
    if (o !== undefined) {
      if (o !== cfg.webOrigin) return next(new HttpError(403, 'origin không được phép', 'csrf'));
    } else if (typeof req.headers.referer === 'string' && req.headers.referer.trim()) {
      let refOrigin = '';
      try {
        refOrigin = new URL(req.headers.referer).origin;
      } catch {
        return next(new HttpError(403, 'referer không hợp lệ', 'csrf'));
      }
      if (refOrigin !== cfg.webOrigin)
        return next(new HttpError(403, 'origin không được phép', 'csrf'));
    }
    next();
  };
}

export const SESSION_COOKIE = 'psess';

const sha256Hex = (value: string) => createHash('sha256').update(value).digest('hex');

export function requireAuth(
  cfg: Config,
  storeOrGetUser: PortalStore | ((id: string) => Promise<User | null>),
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
        if (!u) throw new HttpError(401, 'chưa đăng nhập', 'unauthenticated');
        if (u.disabled) throw new HttpError(403, 'tài khoản đã bị vô hiệu hoá', 'account_disabled');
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
      parseCookies(req.headers.cookie)[SESSION_COOKIE],
    );
    const u = s && (await getUser(s.uid));
    if (!u) throw new HttpError(401, 'chưa đăng nhập', 'unauthenticated');
    if (u.disabled) throw new HttpError(403, 'tài khoản đã bị vô hiệu hoá', 'account_disabled');

    if (s.sid && store) {
      const sessions = await store.listSessions(u.id);
      const match = sessions.find((item) => item.id === s.sid);
      if (match && (match.revoked || (match.expiresAt && match.expiresAt <= Date.now()))) {
        throw new HttpError(401, 'Session has been revoked.', 'session_revoked');
      }
    }

    (req as Authed).user = u;
    (req as Authed).sessionId = s.sid;
    (req as Authed).authMethod = 'session';
    next();
  });
}

/** AUT-020: Canonical alias for requireAuth on authenticated server routes. */
export const requireUser = requireAuth;

/** AUT-033: Role-based access control guard for server routes. */
export function requireRole(...allowedRoles: AnyRole[]): RequestHandler {
  const allowed = new Set(allowedRoles.map(normalizePortalRole));
  return (req, _res, next) => {
    const user = (req as Partial<Authed>).user;
    if (!user) return next(new HttpError(401, 'chưa đăng nhập', 'unauthenticated'));
    if (!allowed.has(user.role))
      return next(new HttpError(403, 'chỉ dành cho người đứng lớp', 'forbidden'));
    next();
  };
}

export const requireStaff: RequestHandler = requireRole('staff');

export const notFound: RequestHandler = (_q, _r, next) =>
  next(new HttpError(404, 'không tìm thấy', 'not_found'));

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError)
    return void res.status(err.status).json({ error: err.message, code: err.code });
  if (err instanceof ZodError)
    return void res.status(400).json({ error: 'dữ liệu không hợp lệ', code: 'bad_request' });
  if (err?.type === 'entity.parse.failed')
    return void res.status(400).json({ error: 'JSON không hợp lệ', code: 'bad_request' });
  console.error(redactFlags(err instanceof Error ? `${err.name}: ${err.message}` : String(err)));
  res.status(500).json({ error: 'lỗi máy chủ', code: 'internal' });
};

/** API-018: Đặt thời gian chờ mặc định cho mọi lệnh gọi HTTP ra ngoài. */
export function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 5000,
): ReturnType<typeof fetch> {
  return fetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(timeoutMs) });
}
