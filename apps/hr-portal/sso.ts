/**
 * HRP-030 / HRP-031 / HRP-043:
 * Mock Enterprise SSO / OIDC Identity Provider & Relying Party verification.
 * Runs strictly inside the same local/network instance (zero external calls).
 *
 * Security defaults (HRP-043):
 * - Constant-time HMAC-SHA256 signature verification
 * - Strict `iss` (issuer) and `aud` (audience) matching
 * - Strict `redirect_uri` exact allowlist matching
 * - State + nonce binding and single-use `jti` replay protection
 * - Toggleable lab flaw hooks (ALL disabled by default)
 */
import { randomBytes } from 'node:crypto';
import { safeEqual, sign, verify } from '../../core/crypto.ts';
import { normalizeHrRole, type HrRole } from './rbac.ts';

export const DEFAULT_SSO_ISSUER = 'https://idp.meridian.internal';
export const DEFAULT_SSO_AUDIENCE = 'meridian-hr-portal';

export interface SsoAssertionClaims {
  sub: string;
  email: string;
  role: HrRole;
  tenantId?: string;
  iss?: string;
  aud?: string;
  nonce?: string;
  jti?: string;
  exp?: number;
}

export interface SsoVerifyOptions {
  expectedIssuer?: string;
  expectedAudience?: string;
  expectedTenantId?: string;
  expectedNonce?: string;
  /** Lab-only toggle (ALWAYS false by default). */
  skipSignatureVerify?: boolean;
  /** Lab-only toggle (ALWAYS false by default). */
  skipIssuerVerify?: boolean;
}

export interface OidcAuthCodeRecord {
  code: string;
  tenantId: string;
  sub: string;
  email: string;
  role: HrRole;
  redirectUri: string;
  state: string;
  nonce: string;
  expiresAt: number;
  used: boolean;
}

/** Issue a signed HMAC-SHA256 SSO assertion token. */
export function issueSsoAssertion(
  ssoSecret: string,
  user: {
    sub: string;
    email: string;
    role: HrRole;
    tenantId?: string;
    iss?: string;
    aud?: string;
    nonce?: string;
  },
  ttlSec = 300,
): string {
  const jti = randomBytes(12).toString('hex');
  return sign(
    ssoSecret,
    {
      sub: user.sub,
      email: user.email,
      role: normalizeHrRole(user.role),
      tenantId: user.tenantId ?? 'default',
      iss: user.iss ?? DEFAULT_SSO_ISSUER,
      aud: user.aud ?? DEFAULT_SSO_AUDIENCE,
      nonce: user.nonce ?? '',
      jti,
    },
    ttlSec,
  );
}

/** Verify a signed SSO assertion with strict signature, issuer, audience, tenant, and nonce checks. */
export function verifySsoAssertion(
  ssoSecret: string,
  token: string,
  opts: SsoVerifyOptions = {},
): SsoAssertionClaims | null {
  if (!token || typeof token !== 'string') return null;

  let parsed: Record<string, unknown> | null = null;
  if (opts.skipSignatureVerify) {
    try {
      const [body] = token.split('.');
      if (!body) return null;
      const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<
        string,
        unknown
      >;
      if (typeof decoded.exp !== 'number' || decoded.exp <= Date.now() / 1000) return null;
      parsed = decoded;
    } catch {
      return null;
    }
  } else {
    parsed = verify<Record<string, unknown>>(ssoSecret, token);
  }

  if (!parsed) return null;
  if (typeof parsed.sub !== 'string' || !parsed.sub) return null;
  if (typeof parsed.email !== 'string' || !parsed.email) return null;

  const expectedIssuer = opts.expectedIssuer ?? DEFAULT_SSO_ISSUER;
  const expectedAudience = opts.expectedAudience ?? DEFAULT_SSO_AUDIENCE;

  if (!opts.skipIssuerVerify) {
    if (typeof parsed.iss !== 'string' || !safeEqual(parsed.iss, expectedIssuer)) return null;
    if (typeof parsed.aud !== 'string' || !safeEqual(parsed.aud, expectedAudience)) return null;
  }

  if (
    opts.expectedTenantId &&
    (typeof parsed.tenantId !== 'string' || !safeEqual(parsed.tenantId, opts.expectedTenantId))
  ) {
    return null;
  }

  if (
    opts.expectedNonce &&
    (typeof parsed.nonce !== 'string' || !safeEqual(parsed.nonce, opts.expectedNonce))
  ) {
    return null;
  }

  return {
    sub: parsed.sub,
    email: parsed.email,
    role: normalizeHrRole(parsed.role),
    tenantId: typeof parsed.tenantId === 'string' ? parsed.tenantId : 'default',
    iss: typeof parsed.iss === 'string' ? parsed.iss : undefined,
    aud: typeof parsed.aud === 'string' ? parsed.aud : undefined,
    nonce: typeof parsed.nonce === 'string' ? parsed.nonce : undefined,
    jti: typeof parsed.jti === 'string' ? parsed.jti : undefined,
    exp: typeof parsed.exp === 'number' ? parsed.exp : undefined,
  };
}

/**
 * In-instance Mock Enterprise OIDC Identity Provider (HRP-031).
 * Issues single-use authorization codes and signed ID tokens without any outbound network calls.
 */
export class MockSsoIdp {
  private readonly codes = new Map<string, OidcAuthCodeRecord>();
  private readonly consumedJtis = new Set<string>();
  private readonly allowedRedirects: ReadonlySet<string>;

  constructor(
    private readonly secret: string,
    public readonly issuer = DEFAULT_SSO_ISSUER,
    public readonly audience = DEFAULT_SSO_AUDIENCE,
    allowedRedirects: readonly string[] = ['/api/sso/callback', '/sso/callback'],
  ) {
    this.allowedRedirects = new Set(allowedRedirects);
  }

  getDiscoveryMetadata(baseUrl = '') {
    const prefix = baseUrl.replace(/\/$/, '');
    return {
      issuer: this.issuer,
      authorization_endpoint: `${prefix}/sso/authorize`,
      token_endpoint: `${prefix}/sso/token`,
      id_token_signing_alg_values_supported: ['HS256'],
      response_types_supported: ['code'],
      subject_types_supported: ['public'],
    };
  }

  isAllowedRedirectUri(redirectUri: string): boolean {
    return this.allowedRedirects.has(redirectUri);
  }

  issueAuthCode(params: {
    tenantId: string;
    sub: string;
    email: string;
    role: HrRole;
    redirectUri: string;
    state: string;
    nonce?: string;
    ttlMs?: number;
  }): OidcAuthCodeRecord {
    if (!this.isAllowedRedirectUri(params.redirectUri)) {
      throw new Error('redirect_uri is not on the SSO allowlist');
    }
    const code = `oidc_${randomBytes(16).toString('hex')}`;
    const record: OidcAuthCodeRecord = {
      code,
      tenantId: params.tenantId,
      sub: params.sub,
      email: params.email,
      role: normalizeHrRole(params.role),
      redirectUri: params.redirectUri,
      state: params.state,
      nonce: params.nonce ?? randomBytes(10).toString('hex'),
      expiresAt: Date.now() + (params.ttlMs ?? 120_000),
      used: false,
    };
    this.codes.set(code, record);
    return record;
  }

  exchangeCodeForAssertion(
    code: string,
    redirectUri: string,
  ): {
    assertion: string;
    state: string;
    nonce: string;
  } | null {
    const rec = this.codes.get(code);
    if (!rec) return null;
    if (rec.used || rec.expiresAt <= Date.now()) {
      this.codes.delete(code);
      return null;
    }
    if (!safeEqual(rec.redirectUri, redirectUri)) {
      return null;
    }
    rec.used = true;
    const assertion = issueSsoAssertion(this.secret, {
      sub: rec.sub,
      email: rec.email,
      role: rec.role,
      tenantId: rec.tenantId,
      iss: this.issuer,
      aud: this.audience,
      nonce: rec.nonce,
    });
    return { assertion, state: rec.state, nonce: rec.nonce };
  }

  /** Verify assertion and enforce single-use `jti` replay protection. */
  verifyAndConsumeAssertion(token: string, opts: SsoVerifyOptions = {}): SsoAssertionClaims | null {
    const claims = verifySsoAssertion(this.secret, token, {
      expectedIssuer: this.issuer,
      expectedAudience: this.audience,
      ...opts,
    });
    if (!claims) return null;
    if (claims.jti) {
      if (this.consumedJtis.has(claims.jti)) return null;
      this.consumedJtis.add(claims.jti);
    }
    return claims;
  }
}
