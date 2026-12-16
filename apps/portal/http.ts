import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError, type ZodTypeAny, type z } from 'zod';
import { randomUUID } from 'node:crypto';
import { verify } from '../../core/crypto.ts';
import type { User } from '../../core/store.ts';
import type { Config } from './config.ts';

export class HttpError extends Error {
  constructor(public status: number, message: string, public code = 'error') { super(message); }
}

export interface Authed extends Request { user: User }

export const wrap = (fn: (req: any, res: Response, next: NextFunction) => Promise<unknown> | unknown): RequestHandler =>
  (req, res, next) => { Promise.resolve(fn(req, res, next)).catch(next); };

export const parse = <T extends ZodTypeAny>(schema: T, data: unknown): z.infer<T> => {
  const r = schema.safeParse(data);
  if (!r.success) throw new HttpError(400, 'dữ liệu không hợp lệ', 'bad_request');
  return r.data;
};

export function securityHeaders(): RequestHandler {
  return (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    next();
  };
}

/**
 * Chống CSRF: yêu cầu ghi phải mang header tuỳ biến (form chéo trang không gửi được
 * mà không qua preflight) và, nếu có Origin, phải đúng origin của web.
 */
export function csrf(cfg: Config): RequestHandler {
  return (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.headers['x-requested-with'] !== 'fetch') return next(new HttpError(403, 'thiếu header yêu cầu', 'csrf'));
    const o = req.headers.origin;
    if (o && o !== cfg.webOrigin) return next(new HttpError(403, 'origin không được phép', 'csrf'));
    next();
  };
}

export const cookies = (h = ''): Record<string, string> =>
  Object.fromEntries(h.split(';').map((c) => c.trim().split('=')).filter((p) => p[0]));

export const SESSION_COOKIE = 'psess';

export function requireAuth(cfg: Config, getUser: (id: string) => Promise<User | null>): RequestHandler {
  return wrap(async (req, _res, next) => {
    const s = verify<{ uid: string }>(cfg.master, cookies(req.headers.cookie)[SESSION_COOKIE]);
    const u = s && (await getUser(s.uid));
    if (!u) throw new HttpError(401, 'chưa đăng nhập', 'unauthenticated');
    if (u.disabled) throw new HttpError(403, 'Tài khoản đã bị khoá. Liên hệ người phụ trách lớp.', 'account_disabled');
    (req as Authed).user = u;
    next();
  });
}

export const requireStaff: RequestHandler = (req, _res, next) =>
  (req as Authed).user.role === 'staff' ? next() : next(new HttpError(403, 'chỉ dành cho người đứng lớp', 'forbidden'));

export const notFound: RequestHandler = (_q, _r, next) => next(new HttpError(404, 'không tìm thấy', 'not_found'));

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message, code: err.code });
  if (err instanceof ZodError) return void res.status(400).json({ error: 'dữ liệu không hợp lệ', code: 'bad_request' });
  if (err?.type === 'entity.parse.failed') return void res.status(400).json({ error: 'JSON không hợp lệ', code: 'bad_request' });
  console.error(err);
  res.status(500).json({ error: 'lỗi máy chủ', code: 'internal' });
};

/** Gắn request-id và (tuỳ chọn) ghi một dòng JSON mỗi yêu cầu. Không ghi nội dung, cookie hay token. */
export function requestLog(cfg: Config): RequestHandler {
  return (req, res, next) => {
    const id = randomUUID().slice(0, 8);
    const t0 = Date.now();
    res.setHeader('X-Request-Id', id);
    if (cfg.logRequests && !/^\/(healthz|readyz)/.test(req.path)) {
      res.on('finish', () => console.log(JSON.stringify({ t: new Date().toISOString(), id, m: req.method, p: req.originalUrl.split('?')[0], s: res.statusCode, ms: Date.now() - t0, ip: req.ip })));
    }
    next();
  };
}

/** Giới hạn chung theo IP, trong bộ nhớ (một tiến trình). Chặn quét/spam rẻ trước khi chạm Firestore. */
export function ipLimiter(perMin: number): RequestHandler {
  const hits = new Map<string, { start: number; n: number }>();
  setInterval(() => { const cut = Date.now() - 120_000; for (const [k, v] of hits) if (v.start < cut) hits.delete(k); }, 60_000).unref();
  return (req, res, next) => {
    const now = Date.now(), k = req.ip ?? 'unknown';
    const h = hits.get(k);
    if (!h || now - h.start >= 60_000) { hits.set(k, { start: now, n: 1 }); return next(); }
    if (++h.n > perMin) { res.setHeader('Retry-After', '30'); return next(new HttpError(429, 'Quá nhiều yêu cầu. Chậm lại một chút.', 'rate_limited')); }
    next();
  };
}
