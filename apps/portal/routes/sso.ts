/**
 * @module apps/portal/routes/sso
 *
 * Enterprise SSO Runtime:
 * - OIDC Authorization Code + PKCE (S256) with single-use DistributedCache state & nonce validation
 * - SAML 2.0 Service Provider Metadata XML + HTTP-POST Assertion Consumer Service (ACS) with strict
 *   Issuer, Audience, Conditions (NotBefore/NotOnOrAfter), X.509 SHA-256 certificate fingerprint,
 *   enveloped SHA-256 DigestValue, and Node crypto RSA-SHA256 SignatureValue verification.
 */
import { createHash, randomBytes, verify as cryptoVerify, X509Certificate } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { safeEqual, sign } from '@core/crypto.ts';
import {
  createDistributedCache,
  type DistributedCache,
  type SessionCache,
} from '@core/distributed-cache.ts';
import type { OrganizationMember, OrganizationRecord, PortalStore, User } from '@core/store.ts';
import type { Config } from '../config.ts';
import { HttpError, SESSION_COOKIE, wrap } from '../http.ts';

const OIDC_STATE_TTL_SEC = 600;
const CLOCK_SKEW_MS = 60_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface OidcPendingState {
  orgId: string;
  orgSlug: string;
  nonce: string;
  codeVerifier: string;
  redirectUri: string;
  createdAt: number;
}

export interface SsoRoutesOptions {
  cache?: DistributedCache;
  sessionCache?: SessionCache;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

function normalizeFingerprint(raw: string): string {
  return raw
    .trim()
    .replace(/^sha-?256:/i, '')
    .replace(/[:\s-]/g, '')
    .toUpperCase();
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const raw = Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('JWT segment is not a JSON object.');
  }
  return parsed as Record<string, unknown>;
}

function extractXmlTagContent(xml: string, localName: string): string | null {
  const re = new RegExp(
    `<(?:[A-Za-z0-9_-]+:)?${localName}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[A-Za-z0-9_-]+:)?${localName}>`,
  );
  const m = re.exec(xml);
  return m ? m[1].trim() : null;
}

function extractXmlElement(xml: string, localName: string): string | null {
  const re = new RegExp(
    `<(?:[A-Za-z0-9_-]+:)?${localName}(?:\\s[^>]*)?>[\\s\\S]*?</(?:[A-Za-z0-9_-]+:)?${localName}>`,
  );
  const m = re.exec(xml);
  return m ? m[0] : null;
}

function extractXmlAttribute(tag: string, attrName: string): string | null {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*["']([^"']+)["']`);
  const m = re.exec(tag);
  return m ? m[1].trim() : null;
}

function verifyEmailMatchesAllowedDomain(email: string, allowedDomain?: string): void {
  const normEmail = email.trim().toLowerCase();
  if (!EMAIL_RE.test(normEmail)) {
    throw new HttpError(
      401,
      'SSO identity did not provide a valid email address.',
      'invalid_identity',
    );
  }
  if (!allowedDomain) return;
  const expectedDomain = allowedDomain.trim().toLowerCase();
  const actualDomain = normEmail.split('@')[1] ?? '';
  if (actualDomain !== expectedDomain) {
    throw new HttpError(
      403,
      `Email domain "${actualDomain}" is not permitted for this organization's SSO policy.`,
      'forbidden',
    );
  }
}

async function provisionSsoUserAndMembership(
  store: PortalStore,
  org: OrganizationRecord,
  identity: { email: string; displayName?: string; provider: 'oidc' | 'saml2' },
  now: number,
): Promise<User> {
  const normEmail = identity.email.trim().toLowerCase();
  verifyEmailMatchesAllowedDomain(normEmail, org.ssoConfig?.allowedDomain ?? org.ssoDomain);

  const allUsers = await store.listUsers();
  let user = allUsers.find((u) => u.email?.trim().toLowerCase() === normEmail) ?? null;
  if (!user) {
    const derivedUid = `u_${sha256Hex(normEmail).slice(0, 12)}`;
    const existingByUid = await store.getUser(derivedUid);
    if (existingByUid) {
      user = existingByUid;
    } else {
      const created: User = {
        id: derivedUid,
        name: identity.displayName?.trim() || normEmail.split('@')[0] || 'SSO Learner',
        email: normEmail,
        role: 'student',
        organization: org.name,
        createdAt: now,
      };
      await store.putUser(created);
      user = (await store.getUser(derivedUid)) ?? created;
    }
  }

  if (user.disabled) {
    throw new HttpError(403, 'This account has been disabled.', 'account_disabled');
  }

  const existingMemberIdx = org.members.findIndex(
    (m) => m.uid === user!.id || m.email?.trim().toLowerCase() === normEmail,
  );
  if (existingMemberIdx >= 0) {
    const existingMember = org.members[existingMemberIdx];
    const updated: OrganizationMember = {
      ...existingMember,
      uid: user.id,
      email: normEmail,
      displayName: identity.displayName?.trim() || existingMember.displayName || user.name,
      consentedAt: existingMember.consentedAt ?? new Date(now).toISOString(),
    };
    org.members[existingMemberIdx] = updated;
    org.updatedAt = now;
    await store.saveOrganization(org);
  } else {
    if (org.members.length >= org.seatLimit) {
      throw new HttpError(
        409,
        `Organization seat limit (${org.seatLimit}) reached. Contact your organization admin.`,
        'seat_limit_reached',
        { seatLimit: org.seatLimit, seatsUsed: org.members.length },
      );
    }
    const member: OrganizationMember = {
      uid: user.id,
      email: normEmail,
      displayName: identity.displayName?.trim() || user.name,
      role: 'member',
      joinedAt: now,
      consentedAt: new Date(now).toISOString(),
      provisionedBy: 'sso',
    };
    org.members.push(member);
    org.updatedAt = now;
    await store.saveOrganization(org);
  }

  await store.addAuditLog?.({
    uid: user.id,
    action: 'org_sso_login',
    targetId: org.id,
    metadata: { orgSlug: org.slug, protocol: identity.provider },
    createdAt: now,
  });

  return user;
}

async function createSsoSessionAndCookie(
  req: Request,
  res: Response,
  cfg: Config,
  store: PortalStore,
  sessionCache: SessionCache | undefined,
  user: User,
  provider: string,
  now: number,
): Promise<string> {
  const sid = `sess_${randomBytes(12).toString('hex')}`;
  const rawIp = req.ip || req.socket?.remoteAddress || 'unknown';
  const ipHash = sha256Hex(`${rawIp}:${cfg.master.slice(0, 16)}`).slice(0, 24);
  const userAgent =
    typeof req.headers['user-agent'] === 'string' && req.headers['user-agent'].trim()
      ? req.headers['user-agent'].trim().slice(0, 500)
      : 'Enterprise SSO Client';

  await store.putUser({ ...user, lastLoginAt: now });
  const sessionRecord = {
    id: sid,
    uid: user.id,
    userAgent,
    ipHash,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + 86400 * 1000,
    revoked: false,
  };
  await store.recordSession(sessionRecord);
  await sessionCache?.set(sessionRecord);
  await store.addEvent({ uid: user.id, type: 'login', provider, ts: now });

  const cookieAttrs = `HttpOnly; Path=/; SameSite=Lax${cfg.secureCookies ? '; Secure' : ''}`;
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${sign(cfg.master, { uid: user.id, sid }, 86400)}; Max-Age=86400; ${cookieAttrs}`,
  );
  return sid;
}

export function ssoRoutes(cfg: Config, store: PortalStore, opts: SsoRoutesOptions = {}) {
  const r = Router();
  const cache = opts.cache ?? createDistributedCache();
  const fetchFn: typeof fetch = opts.fetchImpl ?? globalThis.fetch;
  const clock = opts.now ?? (() => Date.now());
  const publicOrigin = stripTrailingSlash(cfg.webOrigin);

  /** Public lookup for /login Enterprise SSO form (returns non-sensitive initiation metadata only when enabled). */
  r.get(
    '/sso/lookup/:orgSlug',
    wrap(async (req, res) => {
      const orgSlug = String(req.params.orgSlug ?? '')
        .trim()
        .toLowerCase();
      const org = await store.getOrganizationBySlug(orgSlug);
      if (!org || !org.ssoConfig?.enabled) {
        throw new HttpError(
          404,
          'Enterprise SSO is not configured or enabled for this organization.',
          'sso_not_configured',
        );
      }
      res.json({
        ok: true,
        slug: org.slug,
        orgName: org.name,
        protocol: org.ssoConfig.protocol,
        allowedDomain: org.ssoConfig.allowedDomain,
        oidcStartUrl: `/api/auth/oidc/${encodeURIComponent(org.slug)}/start`,
        samlMetadataUrl: `/api/auth/saml/${encodeURIComponent(org.slug)}/metadata`,
        samlAcsUrl: `/api/auth/saml/${encodeURIComponent(org.slug)}/acs`,
        idpSsoUrl: org.ssoConfig.protocol === 'saml2' ? (org.ssoConfig.ssoUrl ?? null) : null,
      });
    }),
  );

  /** OIDC Authorization Code + PKCE (S256) start endpoint. */
  r.get(
    '/oidc/:orgSlug/start',
    wrap(async (req, res) => {
      const orgSlug = String(req.params.orgSlug ?? '')
        .trim()
        .toLowerCase();
      const org = await store.getOrganizationBySlug(orgSlug);
      if (!org || !org.ssoConfig?.enabled || org.ssoConfig.protocol !== 'oidc') {
        throw new HttpError(
          404,
          'OIDC SSO is not enabled for this organization.',
          'sso_not_configured',
        );
      }
      const issuer = org.ssoConfig.issuerUrl?.trim() ?? '';
      const clientId = org.ssoConfig.clientId?.trim() ?? '';
      if (!/^https:\/\//i.test(issuer) || !clientId) {
        throw new HttpError(
          400,
          'Organization OIDC configuration is missing a valid https:// issuerUrl or clientId.',
          'bad_request',
        );
      }

      const state = randomBytes(24).toString('base64url');
      const nonce = randomBytes(24).toString('base64url');
      const codeVerifier = randomBytes(32).toString('base64url');
      const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
      const redirectUri = `${publicOrigin}/api/auth/oidc/${encodeURIComponent(org.slug)}/callback`;

      const pending: OidcPendingState = {
        orgId: org.id,
        orgSlug: org.slug,
        nonce,
        codeVerifier,
        redirectUri,
        createdAt: clock(),
      };
      await cache.setJson(`sso:oidc:${state}`, pending, OIDC_STATE_TTL_SEC);

      const authorizeBase = `${stripTrailingSlash(issuer)}/authorize`;
      const authorizeUrl = new URL(authorizeBase);
      authorizeUrl.searchParams.set('response_type', 'code');
      authorizeUrl.searchParams.set('scope', 'openid email profile');
      authorizeUrl.searchParams.set('client_id', clientId);
      authorizeUrl.searchParams.set('redirect_uri', redirectUri);
      authorizeUrl.searchParams.set('state', state);
      authorizeUrl.searchParams.set('nonce', nonce);
      authorizeUrl.searchParams.set('code_challenge', codeChallenge);
      authorizeUrl.searchParams.set('code_challenge_method', 'S256');

      if (req.query.format === 'json') {
        return void res.status(200).json({
          ok: true,
          authorizeUrl: authorizeUrl.toString(),
          state,
          codeChallengeMethod: 'S256',
        });
      }
      res.redirect(302, authorizeUrl.toString());
    }),
  );

  /** OIDC Authorization Code + PKCE callback endpoint. */
  r.get(
    '/oidc/:orgSlug/callback',
    wrap(async (req, res) => {
      const orgSlug = String(req.params.orgSlug ?? '')
        .trim()
        .toLowerCase();
      const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
      const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
      if (!code || !state) {
        throw new HttpError(
          400,
          'OIDC callback requires both code and state parameters.',
          'bad_request',
        );
      }

      const cacheKey = `sso:oidc:${state}`;
      const pending = await cache.getJson<OidcPendingState>(cacheKey);
      if (!pending || pending.orgSlug !== orgSlug) {
        throw new HttpError(
          401,
          'OIDC state is invalid, expired, or has already been consumed.',
          'invalid_sso_state',
        );
      }
      // Strictly single-use state token
      await cache.del(cacheKey);

      const org = await store.getOrganization(pending.orgId);
      if (!org || !org.ssoConfig?.enabled || org.ssoConfig.protocol !== 'oidc') {
        throw new HttpError(
          404,
          'OIDC SSO is not enabled for this organization.',
          'sso_not_configured',
        );
      }
      const issuer = stripTrailingSlash(org.ssoConfig.issuerUrl?.trim() ?? '');
      const clientId = org.ssoConfig.clientId?.trim() ?? '';
      if (!issuer || !clientId) {
        throw new HttpError(400, 'Organization OIDC issuer or clientId is missing.', 'bad_request');
      }

      const tokenBody = new URLSearchParams();
      tokenBody.set('grant_type', 'authorization_code');
      tokenBody.set('code', code);
      tokenBody.set('redirect_uri', pending.redirectUri);
      tokenBody.set('client_id', clientId);
      tokenBody.set('code_verifier', pending.codeVerifier);
      const clientSecret = process.env.OIDC_CLIENT_SECRET?.trim();
      if (clientSecret) {
        tokenBody.set('client_secret', clientSecret);
      }

      const tokenRes = await fetchFn(`${issuer}/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: tokenBody.toString(),
      });
      const tokenData = (await tokenRes.json().catch(() => ({}))) as {
        id_token?: string;
        error?: string;
        error_description?: string;
      };
      if (!tokenRes.ok || typeof tokenData.id_token !== 'string') {
        throw new HttpError(
          401,
          tokenData.error_description || 'OIDC token exchange failed.',
          'invalid_identity',
        );
      }

      const jwtParts = tokenData.id_token.split('.');
      if (jwtParts.length !== 3) {
        throw new HttpError(401, 'Malformed OIDC id_token format.', 'invalid_identity');
      }

      let claims: Record<string, unknown>;
      try {
        claims = decodeBase64UrlJson(jwtParts[1]);
      } catch {
        throw new HttpError(401, 'Unable to decode OIDC id_token claims.', 'invalid_identity');
      }

      const now = clock();
      const tokenIss = typeof claims.iss === 'string' ? stripTrailingSlash(claims.iss.trim()) : '';
      if (!tokenIss || tokenIss !== issuer) {
        throw new HttpError(401, 'OIDC id_token issuer mismatch.', 'invalid_identity');
      }

      const rawAud = claims.aud;
      const audValid =
        (typeof rawAud === 'string' && rawAud === clientId) ||
        (Array.isArray(rawAud) && rawAud.includes(clientId));
      if (!audValid) {
        throw new HttpError(401, 'OIDC id_token audience mismatch.', 'invalid_identity');
      }

      const tokenNonce = typeof claims.nonce === 'string' ? claims.nonce : '';
      if (!tokenNonce || !safeEqual(tokenNonce, pending.nonce)) {
        throw new HttpError(401, 'OIDC id_token nonce mismatch.', 'invalid_identity');
      }

      const exp = typeof claims.exp === 'number' ? claims.exp : Number.NaN;
      if (!Number.isFinite(exp) || exp * 1000 <= now - CLOCK_SKEW_MS) {
        throw new HttpError(401, 'OIDC id_token has expired.', 'invalid_identity');
      }

      const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
      const displayName =
        typeof claims.name === 'string' && claims.name.trim() ? claims.name.trim() : undefined;

      const user = await provisionSsoUserAndMembership(
        store,
        org,
        { email, displayName, provider: 'oidc' },
        now,
      );
      await createSsoSessionAndCookie(
        req,
        res,
        cfg,
        store,
        opts.sessionCache,
        user,
        `oidc:${org.slug}`,
        now,
      );

      if (req.query.format === 'json') {
        return void res.status(200).json({
          ok: true,
          provider: 'oidc',
          orgSlug: org.slug,
          user: { id: user.id, name: user.name, email: user.email, role: user.role },
        });
      }
      res.redirect(302, `${publicOrigin}/org?sso=ok`);
    }),
  );

  /** SAML 2.0 Service Provider Metadata XML endpoint. */
  r.get(
    '/saml/:orgSlug/metadata',
    wrap(async (req, res) => {
      const orgSlug = String(req.params.orgSlug ?? '')
        .trim()
        .toLowerCase();
      const org = await store.getOrganizationBySlug(orgSlug);
      if (!org) {
        throw new HttpError(404, 'Organization not found.', 'not_found');
      }
      const spEntityId = `${publicOrigin}/api/auth/saml/${encodeURIComponent(org.slug)}/metadata`;
      const acsUrl = `${publicOrigin}/api/auth/saml/${encodeURIComponent(org.slug)}/acs`;
      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${escapeXml(spEntityId)}">`,
        '  <md:SPSSODescriptor AuthnRequestsSigned="false" WantAssertionsSigned="true" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">',
        '    <md:NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</md:NameIDFormat>',
        `    <md:AssertionConsumerService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${escapeXml(acsUrl)}" index="0" isDefault="true"/>`,
        '  </md:SPSSODescriptor>',
        '</md:EntityDescriptor>',
      ].join('\n');

      res.setHeader('Content-Type', 'application/samlmetadata+xml; charset=utf-8');
      res.status(200).send(xml);
    }),
  );

  /** SAML 2.0 HTTP-POST Assertion Consumer Service (ACS) with strict RSA-SHA256 & X.509 fingerprint verification. */
  r.post(
    '/saml/:orgSlug/acs',
    wrap(async (req, res) => {
      const orgSlug = String(req.params.orgSlug ?? '')
        .trim()
        .toLowerCase();
      const org = await store.getOrganizationBySlug(orgSlug);
      if (!org || !org.ssoConfig?.enabled || org.ssoConfig.protocol !== 'saml2') {
        throw new HttpError(
          404,
          'SAML 2.0 SSO is not enabled for this organization.',
          'sso_not_configured',
        );
      }

      const expectedIssuer = org.ssoConfig.idpEntityId?.trim() ?? '';
      const expectedFingerprint = normalizeFingerprint(org.ssoConfig.certificateFingerprint ?? '');
      if (!expectedIssuer || !expectedFingerprint) {
        throw new HttpError(
          400,
          'Organization SAML 2.0 configuration requires both idpEntityId and certificateFingerprint.',
          'bad_request',
        );
      }

      const rawSamlResponse =
        typeof req.body?.SAMLResponse === 'string' ? req.body.SAMLResponse.trim() : '';
      if (!rawSamlResponse || rawSamlResponse.length > 200_000) {
        throw new HttpError(400, 'Missing or oversized SAMLResponse payload.', 'bad_request');
      }

      const xml = Buffer.from(rawSamlResponse, 'base64').toString('utf8').replace(/\r\n/g, '\n');
      if (!xml.includes('<') || /<!DOCTYPE|<!ENTITY/i.test(xml)) {
        throw new HttpError(
          400,
          'Malformed SAML XML or disallowed DOCTYPE/ENTITY declaration.',
          'bad_request',
        );
      }

      const assertionXml = extractXmlElement(xml, 'Assertion');
      if (!assertionXml) {
        throw new HttpError(
          401,
          'SAMLResponse does not contain an Assertion element.',
          'invalid_saml_assertion',
        );
      }

      // 1) Validate <Issuer>
      const issuer =
        extractXmlTagContent(assertionXml, 'Issuer') ?? extractXmlTagContent(xml, 'Issuer');
      if (!issuer || !safeEqual(issuer, expectedIssuer)) {
        throw new HttpError(
          401,
          'SAML assertion Issuer does not match configured IdP Entity ID.',
          'invalid_saml_assertion',
        );
      }

      // 2) Validate <Audience>
      const audience = extractXmlTagContent(assertionXml, 'Audience');
      const expectedSpEntityId = `${publicOrigin}/api/auth/saml/${encodeURIComponent(org.slug)}/metadata`;
      const normalizedAudience = audience ? stripTrailingSlash(audience) : '';
      if (
        !normalizedAudience ||
        (normalizedAudience !== stripTrailingSlash(expectedSpEntityId) &&
          normalizedAudience !== publicOrigin)
      ) {
        throw new HttpError(
          401,
          'SAML assertion Audience does not match this Service Provider.',
          'invalid_saml_assertion',
        );
      }

      // 3) Validate <Conditions NotBefore="..." NotOnOrAfter="...">
      const conditionsOpenMatch = /<(?:[A-Za-z0-9_-]+:)?Conditions\b[^>]*>/.exec(assertionXml);
      if (!conditionsOpenMatch) {
        throw new HttpError(
          401,
          'SAML assertion is missing required Conditions element.',
          'invalid_saml_assertion',
        );
      }
      const notBeforeStr = extractXmlAttribute(conditionsOpenMatch[0], 'NotBefore');
      const notOnOrAfterStr = extractXmlAttribute(conditionsOpenMatch[0], 'NotOnOrAfter');
      const notBeforeMs = notBeforeStr ? Date.parse(notBeforeStr) : Number.NaN;
      const notOnOrAfterMs = notOnOrAfterStr ? Date.parse(notOnOrAfterStr) : Number.NaN;
      const now = clock();
      if (!Number.isFinite(notBeforeMs) || !Number.isFinite(notOnOrAfterMs)) {
        throw new HttpError(
          401,
          'SAML assertion Conditions must specify valid NotBefore and NotOnOrAfter timestamps.',
          'invalid_saml_assertion',
        );
      }
      if (now + CLOCK_SKEW_MS < notBeforeMs || now - CLOCK_SKEW_MS >= notOnOrAfterMs) {
        throw new HttpError(
          401,
          'SAML assertion has expired or is not yet valid.',
          'invalid_saml_assertion',
        );
      }

      // 4) Extract embedded <X509Certificate> & verify DER SHA-256 fingerprint against org config
      const signatureXml = extractXmlElement(assertionXml, 'Signature');
      if (!signatureXml) {
        throw new HttpError(
          401,
          'Unsigned SAML assertions are strictly rejected.',
          'invalid_saml_assertion',
        );
      }

      const certB64 = extractXmlTagContent(signatureXml, 'X509Certificate');
      if (!certB64) {
        throw new HttpError(
          401,
          'SAML XML Signature is missing embedded X509Certificate.',
          'invalid_saml_assertion',
        );
      }

      let x509: X509Certificate;
      try {
        const der = Buffer.from(certB64.replace(/\s+/g, ''), 'base64');
        x509 = new X509Certificate(der);
      } catch {
        throw new HttpError(
          401,
          'Embedded SAML X509Certificate is invalid.',
          'invalid_saml_assertion',
        );
      }

      const actualFingerprint = createHash('sha256').update(x509.raw).digest('hex').toUpperCase();
      if (!safeEqual(actualFingerprint, expectedFingerprint)) {
        throw new HttpError(
          401,
          'SAML X.509 certificate fingerprint does not match configured IdP fingerprint.',
          'invalid_saml_assertion',
        );
      }

      // 5) Cryptographically verify Enveloped SHA-256 DigestValue + RSA-SHA256 SignatureValue over SignedInfo
      const signedInfoXml = extractXmlElement(signatureXml, 'SignedInfo');
      const digestValueB64 = signedInfoXml
        ? extractXmlTagContent(signedInfoXml, 'DigestValue')
        : null;
      const signatureValueB64 = extractXmlTagContent(signatureXml, 'SignatureValue');
      if (!signedInfoXml || !digestValueB64 || !signatureValueB64) {
        throw new HttpError(
          401,
          'SAML XML Signature is missing SignedInfo, DigestValue, or SignatureValue.',
          'invalid_saml_assertion',
        );
      }

      const canonicalAssertion = assertionXml.replace(signatureXml, '');
      const expectedDigestB64 = createHash('sha256')
        .update(canonicalAssertion, 'utf8')
        .digest('base64');
      if (!safeEqual(digestValueB64.replace(/\s+/g, ''), expectedDigestB64)) {
        throw new HttpError(
          401,
          'SAML assertion digest mismatch (payload tampered).',
          'invalid_saml_assertion',
        );
      }

      let sigValid = false;
      try {
        const sigBuf = Buffer.from(signatureValueB64.replace(/\s+/g, ''), 'base64');
        sigValid = cryptoVerify(
          'RSA-SHA256',
          Buffer.from(signedInfoXml, 'utf8'),
          x509.publicKey,
          sigBuf,
        );
      } catch {
        sigValid = false;
      }
      if (!sigValid) {
        throw new HttpError(
          401,
          'SAML assertion cryptographic RSA-SHA256 signature verification failed.',
          'invalid_saml_assertion',
        );
      }

      // 6) Extract <NameID> email & provision/load user + org membership + durable session
      const nameId = extractXmlTagContent(assertionXml, 'NameID');
      if (!nameId) {
        throw new HttpError(
          401,
          'SAML assertion is missing required NameID email.',
          'invalid_saml_assertion',
        );
      }
      const displayName = extractXmlTagContent(assertionXml, 'AttributeValue') ?? undefined;

      const user = await provisionSsoUserAndMembership(
        store,
        org,
        { email: nameId, displayName, provider: 'saml2' },
        now,
      );
      await createSsoSessionAndCookie(
        req,
        res,
        cfg,
        store,
        opts.sessionCache,
        user,
        `saml2:${org.slug}`,
        now,
      );

      if (req.query.format === 'json') {
        return void res.status(200).json({
          ok: true,
          provider: 'saml2',
          orgSlug: org.slug,
          user: { id: user.id, name: user.name, email: user.email, role: user.role },
        });
      }
      res.redirect(302, `${publicOrigin}/org?sso=ok`);
    }),
  );

  return r;
}
