/**
 * @module apps/portal/security-headers
 *
 * SEC-001..SEC-008: Strict defense-in-depth HTTP response security headers
 * for the Try2AT Portal API & HTML endpoints.
 */
import type { Request, RequestHandler } from 'express';
import { extractTraceContext } from '../../core/logger.ts';
import { extractOrCreateTraceparent } from '../../core/telemetry.ts';

export interface SecurityHeadersOptions {
  /** Force Strict-Transport-Security header (auto-enabled in production or HTTPS requests). */
  enableHsts?: boolean;
  /** Emit Content-Security-Policy-Report-Only instead of enforcing (SEC-005 rollout mode). */
  cspReportOnly?: boolean;
  /** Optional custom CSP string override. */
  cspPolicy?: string;
}

export const DEFAULT_PORTAL_API_CSP = [
  "default-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

export const PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=()';
export const REFERRER_POLICY = 'strict-origin-when-cross-origin';
export const HSTS_HEADER_VALUE = 'max-age=31536000; includeSubDomains';

/** Paths serving public verifiable badges/certificates or public avatars that may be embedded cross-origin. */
const CROSS_ORIGIN_PUBLIC_ASSET_RE =
  /^\/api\/(verify|certificates|public\/verify|avatars)(\/|$)|^\/avatars(\/|$)/;

function isTlsRequest(req: Request, forceHsts: boolean): boolean {
  if (forceHsts || process.env.NODE_ENV === 'production') return true;
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

/**
 * Global Portal security headers + correlation ID middleware.
 * Sets X-Request-Id, X-Trace-Id, X-Content-Type-Options, X-Frame-Options,
 * Referrer-Policy, Permissions-Policy, Content-Security-Policy,
 * Cross-Origin-Resource-Policy, Cache-Control, and conditional HSTS.
 */
export function createSecurityHeadersMiddleware(opts: SecurityHeadersOptions = {}): RequestHandler {
  const cspValue = opts.cspPolicy ?? DEFAULT_PORTAL_API_CSP;
  const reportOnly = opts.cspReportOnly ?? process.env.CSP_REPORT_ONLY === '1';
  const cspHeaderName = reportOnly
    ? 'Content-Security-Policy-Report-Only'
    : 'Content-Security-Policy';
  const forceHsts = opts.enableHsts ?? false;

  return (req, res, next) => {
    const trace = extractTraceContext(req.headers);
    const w3c = extractOrCreateTraceparent(req.headers);
    const hasExplicitTraceHeader =
      typeof req.headers['x-trace-id'] === 'string' && req.headers['x-trace-id'].trim().length > 0;
    const effectiveTraceId = hasExplicitTraceHeader ? trace.traceId : w3c.traceId;

    res.locals.requestId = trace.requestId;
    res.locals.traceId = effectiveTraceId;
    res.locals.spanId = w3c.spanId;
    res.locals.traceparent = w3c.raw;

    const tracedReq = req as {
      requestId?: string;
      traceId?: string;
      spanId?: string;
      traceparent?: string;
    };
    tracedReq.requestId = trace.requestId;
    tracedReq.traceId = effectiveTraceId;
    tracedReq.spanId = w3c.spanId;
    tracedReq.traceparent = w3c.raw;

    res.setHeader('X-Request-Id', trace.requestId);
    res.setHeader('X-Trace-Id', effectiveTraceId);
    res.setHeader('traceparent', w3c.raw);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', REFERRER_POLICY);
    res.setHeader('Permissions-Policy', PERMISSIONS_POLICY);
    res.setHeader(cspHeaderName, cspValue);
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');

    const corp = CROSS_ORIGIN_PUBLIC_ASSET_RE.test(req.path) ? 'cross-origin' : 'same-origin';
    res.setHeader('Cross-Origin-Resource-Policy', corp);

    if (isTlsRequest(req, forceHsts)) {
      res.setHeader('Strict-Transport-Security', HSTS_HEADER_VALUE);
    }

    res.setHeader('Cache-Control', 'no-store');
    next();
  };
}
