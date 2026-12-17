/**
 * BOT-015 / BOT-016 / BOT-017 / BOT-034:
 * Strictly scoped Admin Bot session cookie minting & verification.
 *
 * Security invariants:
 * - Every admin bot cookie is cryptographically bound to `(labId, tenantId, targetOrigin)`.
 * - Cookie is injected ONLY for `targetOrigin` (NEVER Portal origin, NEVER wildcard domain).
 * - A cookie stolen from Lab A / Tenant 1 CANNOT be replayed on Lab B, Tenant 2, or Portal.
 */
import { derive, safeEqual, sign, verify } from '../../core/crypto.ts';

export interface BotScopedCookie {
  name: string;
  value: string;
  origin: string;
  domain: string;
  path: string;
  httpOnly: boolean;
  sameSite: 'Lax' | 'Strict';
  secure: boolean;
  labId: string;
  tenantId: string;
}

export interface MintBotCookieOptions {
  /** Lab-scoped secret (or bot signing secret). */
  secret: string;
  labId: string;
  tenantId: string;
  targetOrigin: string;
  cookieName?: string;
  /** Default false ONLY if a specific XSS lab requires `document.cookie` readability; default true otherwise. */
  httpOnly?: boolean;
  ttlSec?: number;
}

function deriveScopedKey(secret: string, labId: string, tenantId: string, origin: string): string {
  return derive(secret, 'bot-cookie', labId, tenantId, origin);
}

/** Mint an isolated admin session cookie valid ONLY for `(labId, tenantId, targetOrigin)`. */
export function mintScopedBotCookie(opts: MintBotCookieOptions): BotScopedCookie {
  const parsed = new URL(opts.targetOrigin);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Cookie targetOrigin must be http or https.');
  }
  const key = deriveScopedKey(opts.secret, opts.labId, opts.tenantId, parsed.origin);
  const value = sign(
    key,
    {
      role: 'lab_admin_bot',
      labId: opts.labId,
      tenantId: opts.tenantId,
      origin: parsed.origin,
    },
    opts.ttlSec ?? 300,
  );

  return {
    name: opts.cookieName ?? `bot_admin_${opts.labId.replace(/[^a-z0-9]/gi, '_')}`,
    value,
    origin: parsed.origin,
    domain: parsed.hostname,
    path: '/',
    httpOnly: opts.httpOnly ?? true,
    sameSite: 'Lax',
    secure: parsed.protocol === 'https:',
    labId: opts.labId,
    tenantId: opts.tenantId,
  };
}

/**
 * Verify that a presented bot cookie is genuinely valid for the exact `(labId, tenantId, origin)`.
 * Returns `null` on any lab mismatch, tenant mismatch, origin mismatch, tampering, or expiry.
 */
export function verifyScopedBotCookie(
  secret: string,
  cookieValue: string,
  expected: { labId: string; tenantId: string; origin: string },
): { role: string; labId: string; tenantId: string; origin: string } | null {
  let normalizedOrigin: string;
  try {
    normalizedOrigin = new URL(expected.origin).origin;
  } catch {
    return null;
  }

  const key = deriveScopedKey(secret, expected.labId, expected.tenantId, normalizedOrigin);
  const claims = verify<Record<string, unknown>>(key, cookieValue);
  if (!claims) return null;

  if (
    typeof claims.labId !== 'string' ||
    typeof claims.tenantId !== 'string' ||
    typeof claims.origin !== 'string' ||
    !safeEqual(claims.labId, expected.labId) ||
    !safeEqual(claims.tenantId, expected.tenantId) ||
    !safeEqual(claims.origin, normalizedOrigin)
  ) {
    return null;
  }

  return {
    role: String(claims.role ?? 'lab_admin_bot'),
    labId: claims.labId,
    tenantId: claims.tenantId,
    origin: claims.origin,
  };
}
