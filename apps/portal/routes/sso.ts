/**
 * @module apps/portal/routes/sso
 *
 * Enterprise SSO Runtime (Okta / Microsoft Entra ID / Google Workspace compatible):
 * - OIDC Authorization Code + PKCE (S256) with single-use DistributedCache state & nonce validation
 *   and cryptographic JWKS JWS verification (RS256/RS384/RS512/ES256/ES384 with key-rotation retry).
 * - SAML 2.0 Service Provider Metadata XML + HTTP-POST Assertion Consumer Service (ACS) with strict
 *   DOM XML parsing (XXE/DTD blocked), Exclusive C14N (`xml-crypto` SignedXml), X.509 SHA-256
 *   fingerprint pinning, XSW Reference-binding & single-Assertion enforcement, XML comment-splitting
 *   guards on NameID, Conditions/Issuer/Audience checks, and DistributedCache Assertion ID replay protection.
 */
import {
  createHash,
  createPublicKey,
  randomBytes,
  verify as cryptoVerify,
  X509Certificate,
  type JsonWebKey,
} from 'node:crypto';
import { promises as dnsPromises } from 'node:dns';
import { isIP } from 'node:net';
import { DOMParser, onErrorStopParsing, type Document, type Element } from '@xmldom/xmldom';
import { Router, type Request, type Response } from 'express';
import { SignedXml } from 'xml-crypto';
import { decryptSecret, safeEqual, sign } from '@core/crypto.ts';
import {
  createDistributedCache,
  type DistributedCache,
  type SessionCache,
} from '@core/distributed-cache.ts';
import type { OrganizationMember, OrganizationRecord, PortalStore, User } from '@core/store.ts';
import type { Config } from '../config.ts';
import { HttpError, sessionCookieName, wrap } from '../http.ts';
import { orgSsoSecretContext } from '../orgs.ts';

const OIDC_STATE_TTL_SEC = 600;
const OIDC_DISCOVERY_TTL_SEC = 3600;
const OIDC_JWKS_TTL_SEC = 3600;
const SAML_REPLAY_MIN_TTL_SEC = 600;
const SAML_REPLAY_MAX_TTL_SEC = 86_400;
const CLOCK_SKEW_MS = 60_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;

const SAML_PROTOCOL_NS = 'urn:oasis:names:tc:SAML:2.0:protocol';
const SAML_ASSERTION_NS = 'urn:oasis:names:tc:SAML:2.0:assertion';
const XMLDSIG_NS = 'http://www.w3.org/2000/09/xmldsig#';
const ENVELOPED_SIG_TRANSFORM = 'http://www.w3.org/2000/09/xmldsig#enveloped-signature';

const ALLOWED_SAML_C14N_ALGS = new Set([
  'http://www.w3.org/2001/10/xml-exc-c14n#',
  'http://www.w3.org/2001/10/xml-exc-c14n#WithComments',
]);

const ALLOWED_SAML_SIG_ALGS = new Set([
  'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
  'http://www.w3.org/2001/04/xmldsig-more#rsa-sha384',
  'http://www.w3.org/2001/04/xmldsig-more#rsa-sha512',
  'http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha256',
  'http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha384',
  'http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha512',
]);

const ALLOWED_SAML_DIGEST_ALGS = new Set([
  'http://www.w3.org/2001/04/xmlenc#sha256',
  'http://www.w3.org/2001/04/xmldsig-more#sha384',
  'http://www.w3.org/2001/04/xmlenc#sha512',
]);

type OidcJwsAlg = 'RS256' | 'RS384' | 'RS512' | 'ES256' | 'ES384';

const OIDC_JWS_ALG_CONFIG: Record<
  OidcJwsAlg,
  { digest: string; kty: 'RSA' | 'EC'; crv?: string; isEcdsa: boolean }
> = {
  RS256: { digest: 'sha256', kty: 'RSA', isEcdsa: false },
  RS384: { digest: 'sha384', kty: 'RSA', isEcdsa: false },
  RS512: { digest: 'sha512', kty: 'RSA', isEcdsa: false },
  ES256: { digest: 'sha256', kty: 'EC', crv: 'P-256', isEcdsa: true },
  ES384: { digest: 'sha384', kty: 'EC', crv: 'P-384', isEcdsa: true },
};

const NODE_TYPE_ELEMENT = 1;
const NODE_TYPE_TEXT = 3;
const NODE_TYPE_CDATA = 4;
const NODE_TYPE_COMMENT = 8;

interface OidcPendingState {
  orgId: string;
  orgSlug: string;
  nonce: string;
  codeVerifier: string;
  redirectUri: string;
  createdAt: number;
}

interface OidcJwk extends JsonWebKey {
  kid?: string;
  use?: string;
  alg?: string;
  kty?: string;
  crv?: string;
}

interface CachedOidcJwks {
  jwksUri: string;
  keys: OidcJwk[];
  fetchedAt: number;
}

export interface OidcDiscoveryDocument {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  fetchedAt: number;
}

export type OidcDnsLookup = (
  hostname: string,
  options: { all: true },
) => Promise<Array<{ address: string; family?: number }>>;

export interface AssertSafeOidcUrlOptions {
  allowLoopback?: boolean;
  lookupImpl?: OidcDnsLookup;
  skipDnsLookup?: boolean;
}

export interface SsoRoutesOptions {
  cache?: DistributedCache;
  sessionCache?: SessionCache;
  fetchImpl?: typeof fetch;
  lookupImpl?: OidcDnsLookup;
  allowLoopbackOidc?: boolean;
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
  if (!BASE64URL_RE.test(segment)) {
    throw new Error('Invalid base64url JWT segment.');
  }
  const raw = Buffer.from(segment, 'base64url').toString('utf8');
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('JWT segment is not a JSON object.');
  }
  return parsed as Record<string, unknown>;
}

function isAllowedOidcAlg(alg: string): alg is OidcJwsAlg {
  return Object.prototype.hasOwnProperty.call(OIDC_JWS_ALG_CONFIG, alg);
}

function findMatchingJwk(
  keys: OidcJwk[],
  kid: string | undefined,
  alg: OidcJwsAlg,
): OidcJwk | null {
  const algCfg = OIDC_JWS_ALG_CONFIG[alg];
  const candidates = keys.filter((k) => {
    if (!k || typeof k !== 'object') return false;
    if (k.use && k.use !== 'sig') return false;
    if (k.kty && k.kty !== algCfg.kty) return false;
    if (algCfg.crv && k.crv && k.crv !== algCfg.crv) return false;
    if (k.alg && k.alg !== alg) return false;
    return true;
  });

  if (kid) {
    return candidates.find((k) => k.kid === kid) ?? null;
  }
  return candidates.length === 1 ? candidates[0] : null;
}

const OIDC_FETCH_TIMEOUT_MS = 5_000;

function isPrivateOrReservedIpv4Octets(a: number, b: number, _c: number, _d: number): boolean {
  if (a === 0) return true; // 0.0.0.0/8 ("this" network)
  if (a === 10) return true; // 10.0.0.0/8 (RFC 1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT / RFC 6598)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC 1918)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC 1918)
  if (a >= 224) return true; // 224.0.0.0/4 (multicast) & 240.0.0.0/4 (reserved/broadcast)
  return false;
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

function parseIpv6Hextets(raw: string): number[] | null {
  const zoneIdx = raw.indexOf('%');
  const cleaned = (zoneIdx >= 0 ? raw.slice(0, zoneIdx) : raw).toLowerCase();
  const doubleColonParts = cleaned.split('::');
  if (doubleColonParts.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const tokens = side.split(':');
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes('.')) {
        if (i !== tokens.length - 1) return null;
        const v4 = parseIpv4Octets(tok);
        if (!v4) return null;
        out.push((v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        out.push(Number.parseInt(tok, 16));
      }
    }
    return out;
  };

  if (doubleColonParts.length === 1) {
    const full = parseSide(doubleColonParts[0]);
    return full && full.length === 8 ? full : null;
  }

  const left = parseSide(doubleColonParts[0]);
  const right = parseSide(doubleColonParts[1]);
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

/**
 * Returns true if the given IPv4 or IPv6 address belongs to a private, loopback,
 * link-local/metadata, multicast, reserved, or IPv4-mapped IPv6 range (fail-closed).
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  const trimmed = ip.trim().replace(/^\[|\]$/g, '');
  if (!trimmed) return true;
  const zoneIdx = trimmed.indexOf('%');
  const bare = zoneIdx >= 0 ? trimmed.slice(0, zoneIdx) : trimmed;
  const family = isIP(bare);
  if (family === 4) {
    const octets = parseIpv4Octets(bare);
    if (!octets) return true;
    return isPrivateOrReservedIpv4Octets(octets[0], octets[1], octets[2], octets[3]);
  }
  if (family === 6) {
    const g = parseIpv6Hextets(bare);
    if (!g) return true;
    // Unspecified (::), loopback (::1), and deprecated IPv4-compatible (::/96)
    if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
      return true;
    }
    // IPv4-mapped IPv6 (::ffff:0:0/96) — block unconditionally to prevent IPv4 SSRF bypasses
    if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff) {
      return true;
    }
    // Unique local (fc00::/7)
    if ((g[0] & 0xfe00) === 0xfc00) return true;
    // Link-local (fe80::/10)
    if ((g[0] & 0xffc0) === 0xfe80) return true;
    // Multicast (ff00::/8)
    if ((g[0] & 0xff00) === 0xff00) return true;
    return false;
  }
  return true;
}

/**
 * SSRF guard for all outbound OIDC URLs (issuer, discovery, authorization, token, JWKS).
 * Enforces https://, blocks localhost/internal/metadata hostnames, rejects private/reserved
 * IP literals, and resolves DNS to block private/reserved/rebinding targets.
 */
export async function assertSafeOidcUrl(
  rawUrl: string,
  opts: AssertSafeOidcUrlOptions = {},
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new HttpError(400, 'OIDC endpoint must be a valid https:// URL.', 'unsafe_oidc_endpoint');
  }

  if (parsed.username || parsed.password) {
    throw new HttpError(
      400,
      'OIDC endpoint URL must not include embedded credentials.',
      'unsafe_oidc_endpoint',
    );
  }

  const allowLoopback = process.env.NODE_ENV !== 'production' && Boolean(opts.allowLoopback);
  const rawHost = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  const host = rawHost.startsWith('[') && rawHost.endsWith(']') ? rawHost.slice(1, -1) : rawHost;
  if (!host) {
    throw new HttpError(
      400,
      'OIDC endpoint URL is missing a valid hostname.',
      'unsafe_oidc_endpoint',
    );
  }

  const isExplicitLoopback = host === 'localhost' || host === '127.0.0.1';
  if (parsed.protocol === 'http:') {
    if (!allowLoopback || !isExplicitLoopback) {
      throw new HttpError(
        400,
        'OIDC endpoints must use https:// (plaintext http:// is forbidden).',
        'unsafe_oidc_endpoint',
      );
    }
    return parsed;
  }
  if (parsed.protocol !== 'https:') {
    throw new HttpError(400, 'OIDC endpoints must use https://.', 'unsafe_oidc_endpoint');
  }

  if (allowLoopback && isExplicitLoopback) {
    return parsed;
  }

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new HttpError(
      400,
      'OIDC endpoint hostname targets a restricted local or internal domain.',
      'unsafe_oidc_endpoint',
    );
  }

  if (isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      throw new HttpError(
        400,
        'OIDC endpoint must not target private, loopback, or metadata IP addresses.',
        'unsafe_oidc_endpoint',
      );
    }
    return parsed;
  }

  if (!opts.skipDnsLookup) {
    const lookupFn: OidcDnsLookup =
      opts.lookupImpl ?? ((hostname, options) => dnsPromises.lookup(hostname, options));
    let resolved: Array<{ address: string; family?: number }>;
    try {
      resolved = await lookupFn(host, { all: true });
    } catch {
      throw new HttpError(
        400,
        'OIDC endpoint hostname could not be safely resolved.',
        'unsafe_oidc_endpoint',
      );
    }
    if (!Array.isArray(resolved) || resolved.length === 0) {
      throw new HttpError(
        400,
        'OIDC endpoint hostname resolved to no addresses.',
        'unsafe_oidc_endpoint',
      );
    }
    for (const entry of resolved) {
      if (!entry?.address || isPrivateOrReservedIp(entry.address)) {
        throw new HttpError(
          400,
          'OIDC endpoint hostname resolved to a private, loopback, or metadata IP address.',
          'unsafe_oidc_endpoint',
        );
      }
    }
  }

  return parsed;
}

function matchesAnyFingerprint(actual: string, allowed: readonly string[]): boolean {
  let matched = false;
  for (const fp of allowed) {
    if (safeEqual(actual, fp)) {
      matched = true;
    }
  }
  return matched;
}

/**
 * Resolve & cache an OIDC provider's `/.well-known/openid-configuration` document
 * (`authorization_endpoint`, `token_endpoint`, `jwks_uri`, `issuer`) in `DistributedCache`.
 * Validates all discovered URLs and falls back to conventional endpoints only on 404
 * (or when an individual optional field is omitted in a partial discovery response).
 */
export async function fetchOidcDiscovery(
  issuer: string,
  cache: DistributedCache,
  fetchImpl: typeof fetch,
  now = Date.now(),
  urlOpts: AssertSafeOidcUrlOptions = {},
): Promise<OidcDiscoveryDocument> {
  const normIssuer = stripTrailingSlash(issuer.trim());
  await assertSafeOidcUrl(normIssuer, urlOpts);
  const cacheKey = `sso:oidc:discovery:${sha256Hex(normIssuer)}`;
  const cached = await cache.getJson<OidcDiscoveryDocument>(cacheKey);
  if (cached) {
    await assertSafeOidcUrl(cached.authorization_endpoint, urlOpts);
    await assertSafeOidcUrl(cached.token_endpoint, urlOpts);
    await assertSafeOidcUrl(cached.jwks_uri, urlOpts);
    return cached;
  }

  const fallback: OidcDiscoveryDocument = {
    issuer: normIssuer,
    authorization_endpoint: `${normIssuer}/authorize`,
    token_endpoint: `${normIssuer}/token`,
    jwks_uri: `${normIssuer}/.well-known/jwks.json`,
    fetchedAt: now,
  };

  let discRes: globalThis.Response;
  try {
    discRes = await fetchImpl(`${normIssuer}/.well-known/openid-configuration`, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(OIDC_FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(
      502,
      'Unable to reach OIDC provider discovery endpoint.',
      'oidc_discovery_failed',
    );
  }

  if (discRes.status === 404) {
    await cache.setJson(cacheKey, fallback, OIDC_DISCOVERY_TTL_SEC);
    return fallback;
  }
  if (!discRes.ok) {
    throw new HttpError(
      502,
      `OIDC discovery endpoint returned HTTP ${discRes.status}.`,
      'oidc_discovery_failed',
    );
  }

  const discData = (await discRes.json().catch(() => null)) as Record<string, unknown> | null;
  if (!discData || typeof discData !== 'object' || Array.isArray(discData)) {
    throw new HttpError(
      502,
      'OIDC discovery endpoint returned an invalid JSON document.',
      'oidc_discovery_failed',
    );
  }

  const resolveEndpoint = async (field: string, defaultUrl: string): Promise<string> => {
    const raw = discData[field];
    if (raw === undefined || raw === null || raw === '') {
      return defaultUrl;
    }
    if (typeof raw !== 'string') {
      throw new HttpError(
        400,
        `OIDC discovery ${field} must be a valid https:// URL.`,
        'unsafe_oidc_endpoint',
      );
    }
    const candidate = raw.trim();
    await assertSafeOidcUrl(candidate, urlOpts);
    return candidate;
  };

  const resolvedIssuer =
    typeof discData.issuer === 'string' && discData.issuer.trim()
      ? stripTrailingSlash(discData.issuer.trim())
      : normIssuer;
  await assertSafeOidcUrl(resolvedIssuer, urlOpts);

  const doc: OidcDiscoveryDocument = {
    issuer: resolvedIssuer,
    authorization_endpoint: await resolveEndpoint(
      'authorization_endpoint',
      fallback.authorization_endpoint,
    ),
    token_endpoint: await resolveEndpoint('token_endpoint', fallback.token_endpoint),
    jwks_uri: await resolveEndpoint('jwks_uri', fallback.jwks_uri),
    fetchedAt: now,
  };

  await cache.setJson(cacheKey, doc, OIDC_DISCOVERY_TTL_SEC);
  return doc;
}

async function fetchOidcJwks(
  jwksUri: string,
  fetchFn: typeof fetch,
  now: number,
  urlOpts: AssertSafeOidcUrlOptions = {},
): Promise<CachedOidcJwks> {
  await assertSafeOidcUrl(jwksUri, urlOpts);
  let jwksRes: globalThis.Response;
  try {
    jwksRes = await fetchFn(jwksUri, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(OIDC_FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(401, 'Signing key not found in IdP JWKS.', 'jwks_key_not_found');
  }
  if (!jwksRes.ok) {
    throw new HttpError(401, 'Signing key not found in IdP JWKS.', 'jwks_key_not_found');
  }
  const jwksData = (await jwksRes.json().catch(() => null)) as { keys?: unknown } | null;
  if (!jwksData || !Array.isArray(jwksData.keys)) {
    throw new HttpError(401, 'Signing key not found in IdP JWKS.', 'jwks_key_not_found');
  }
  return {
    jwksUri,
    keys: jwksData.keys as OidcJwk[],
    fetchedAt: now,
  };
}

function parseStrictXml(xml: string): Document {
  if (!xml.includes('<') || /<!DOCTYPE|<!ENTITY/i.test(xml)) {
    throw new HttpError(
      400,
      'Malformed SAML XML or disallowed DOCTYPE/ENTITY declaration.',
      'bad_request',
    );
  }
  let doc: Document;
  try {
    doc = new DOMParser({ onError: onErrorStopParsing }).parseFromString(xml, 'text/xml');
  } catch {
    throw new HttpError(400, 'Malformed SAML XML document.', 'bad_request');
  }
  if (doc.doctype || !doc.documentElement) {
    throw new HttpError(
      400,
      'Malformed SAML XML or disallowed DOCTYPE declaration.',
      'bad_request',
    );
  }
  return doc;
}

function collectElements(root: Document | Element, predicate: (el: Element) => boolean): Element[] {
  const results: Element[] = [];
  const stack: Array<Document | Element> = [root];
  while (stack.length > 0) {
    const current = stack.pop()!;
    const children = current.childNodes;
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children.item(i);
      if (child && child.nodeType === NODE_TYPE_ELEMENT) {
        const el = child as Element;
        if (predicate(el)) {
          results.push(el);
        }
        stack.push(el);
      }
    }
  }
  return results;
}

function directChildElements(parent: Element, localName: string, namespaceUri?: string): Element[] {
  const results: Element[] = [];
  const children = parent.childNodes;
  for (let i = 0; i < children.length; i++) {
    const child = children.item(i);
    if (child && child.nodeType === NODE_TYPE_ELEMENT) {
      const el = child as Element;
      if (el.localName === localName && (!namespaceUri || el.namespaceURI === namespaceUri)) {
        results.push(el);
      }
    }
  }
  return results;
}

function findElementsByAnyIdAttr(doc: Document, targetId: string): Element[] {
  return collectElements(doc, (el) => {
    const attrs = el.attributes;
    for (let i = 0; i < attrs.length; i++) {
      const attr = attrs.item(i);
      if (!attr) continue;
      if (
        (attr.localName === 'ID' || attr.localName === 'Id' || attr.localName === 'id') &&
        attr.value === targetId
      ) {
        return true;
      }
    }
    return false;
  });
}

function getStrictLeafText(el: Element, opts: { rejectComments?: boolean } = {}): string {
  const parts: string[] = [];
  const children = el.childNodes;
  for (let i = 0; i < children.length; i++) {
    const child = children.item(i);
    if (!child) continue;
    if (child.nodeType === NODE_TYPE_COMMENT) {
      if (opts.rejectComments) {
        throw new HttpError(
          401,
          'SAML identity element must not contain XML comments.',
          'invalid_saml_assertion',
        );
      }
      continue;
    }
    if (child.nodeType === NODE_TYPE_ELEMENT) {
      throw new HttpError(
        401,
        'Unexpected nested XML element inside SAML leaf value.',
        'invalid_saml_assertion',
      );
    }
    if (child.nodeType === NODE_TYPE_TEXT || child.nodeType === NODE_TYPE_CDATA) {
      parts.push(child.nodeValue ?? '');
    }
  }
  return parts.join('').trim();
}

function extractDisplayNameFromAssertion(assertionEl: Element): string | undefined {
  const preferredNames = new Set([
    'displayname',
    'name',
    'cn',
    'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name',
  ]);
  const attrStatements = directChildElements(assertionEl, 'AttributeStatement', SAML_ASSERTION_NS);
  let fallback: string | undefined;
  for (const stmt of attrStatements) {
    const attrs = directChildElements(stmt, 'Attribute', SAML_ASSERTION_NS);
    for (const attr of attrs) {
      const attrName = (attr.getAttribute('Name') ?? '').trim().toLowerCase();
      const values = directChildElements(attr, 'AttributeValue', SAML_ASSERTION_NS);
      for (const valEl of values) {
        const text = getStrictLeafText(valEl, { rejectComments: true });
        if (!text) continue;
        if (preferredNames.has(attrName)) {
          return text;
        }
        if (!fallback) {
          fallback = text;
        }
      }
    }
  }
  return fallback;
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
    `${sessionCookieName(cfg)}=${sign(cfg.master, { uid: user.id, sid }, 86400)}; Max-Age=86400; ${cookieAttrs}`,
  );
  return sid;
}

export function ssoRoutes(cfg: Config, store: PortalStore, opts: SsoRoutesOptions = {}) {
  const r = Router();
  const cache = opts.cache ?? createDistributedCache();
  const fetchFn: typeof fetch = opts.fetchImpl ?? globalThis.fetch;
  const clock = opts.now ?? (() => Date.now());
  const publicOrigin = stripTrailingSlash(cfg.webOrigin);
  const oidcUrlOpts: AssertSafeOidcUrlOptions = {
    allowLoopback:
      opts.allowLoopbackOidc ??
      (process.env.NODE_ENV !== 'production' && process.env.ALLOW_LOCAL_OIDC_ENDPOINTS === '1'),
    lookupImpl: opts.lookupImpl,
    // Skip real OS DNS only when a custom fetchImpl test double is injected without lookupImpl
    skipDnsLookup: Boolean(opts.fetchImpl) && !opts.lookupImpl,
  };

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
      if (!issuer || !clientId) {
        throw new HttpError(
          400,
          'Organization OIDC configuration is missing a valid https:// issuerUrl or clientId.',
          'bad_request',
        );
      }
      await assertSafeOidcUrl(issuer, oidcUrlOpts);

      const now = clock();
      const discovery = await fetchOidcDiscovery(issuer, cache, fetchFn, now, oidcUrlOpts);
      await assertSafeOidcUrl(discovery.authorization_endpoint, oidcUrlOpts);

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
        createdAt: now,
      };
      await cache.setJson(`sso:oidc:${state}`, pending, OIDC_STATE_TTL_SEC);

      const authorizeUrl = new URL(discovery.authorization_endpoint);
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

      const now = clock();
      const discovery = await fetchOidcDiscovery(issuer, cache, fetchFn, now, oidcUrlOpts);
      await assertSafeOidcUrl(discovery.token_endpoint, oidcUrlOpts);

      const tokenBody = new URLSearchParams();
      tokenBody.set('grant_type', 'authorization_code');
      tokenBody.set('code', code);
      tokenBody.set('redirect_uri', pending.redirectUri);
      tokenBody.set('client_id', clientId);
      tokenBody.set('code_verifier', pending.codeVerifier);
      let clientSecret: string | undefined;
      if (org.ssoConfig.oidcClientSecretEnc) {
        try {
          clientSecret = decryptSecret(
            cfg.master,
            orgSsoSecretContext(org.id),
            org.ssoConfig.oidcClientSecretEnc,
            org.id,
          ).trim();
        } catch {
          throw new HttpError(
            500,
            'Unable to decrypt organization OIDC client secret.',
            'sso_config_error',
          );
        }
      } else {
        clientSecret = process.env.OIDC_CLIENT_SECRET?.trim() || undefined;
      }
      if (clientSecret) {
        tokenBody.set('client_secret', clientSecret);
      }

      const tokenRes = await fetchFn(discovery.token_endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: tokenBody.toString(),
        signal: AbortSignal.timeout(OIDC_FETCH_TIMEOUT_MS),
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
      if (
        jwtParts.length !== 3 ||
        !BASE64URL_RE.test(jwtParts[0]) ||
        !BASE64URL_RE.test(jwtParts[1]) ||
        !BASE64URL_RE.test(jwtParts[2])
      ) {
        throw new HttpError(401, 'Malformed OIDC id_token format.', 'invalid_identity');
      }

      let header: Record<string, unknown>;
      try {
        header = decodeBase64UrlJson(jwtParts[0]);
      } catch {
        throw new HttpError(401, 'Unable to decode OIDC id_token header.', 'invalid_identity');
      }

      const alg = typeof header.alg === 'string' ? header.alg.trim() : '';
      if (!alg || alg.toLowerCase() === 'none' || !isAllowedOidcAlg(alg)) {
        throw new HttpError(
          401,
          'Unsupported or insecure OIDC id_token signing algorithm.',
          'invalid_id_token_signature',
        );
      }
      const kid =
        typeof header.kid === 'string' && header.kid.trim() ? header.kid.trim() : undefined;

      const jwksCacheKey = `sso:oidc:jwks:${sha256Hex(issuer)}`;
      let cachedJwks = await cache.getJson<CachedOidcJwks>(jwksCacheKey);
      let jwk: OidcJwk | null = cachedJwks ? findMatchingJwk(cachedJwks.keys, kid, alg) : null;

      if (!jwk) {
        // Cache miss or IdP key rotation — fetch fresh JWKS once and update cache
        cachedJwks = await fetchOidcJwks(discovery.jwks_uri, fetchFn, now, oidcUrlOpts);
        await cache.setJson(jwksCacheKey, cachedJwks, OIDC_JWKS_TTL_SEC);
        jwk = findMatchingJwk(cachedJwks.keys, kid, alg);
      }

      if (!jwk) {
        throw new HttpError(401, 'Signing key not found in IdP JWKS.', 'jwks_key_not_found');
      }

      const algCfg = OIDC_JWS_ALG_CONFIG[alg];
      let jwsValid = false;
      try {
        const publicKey = createPublicKey({ key: jwk, format: 'jwk' });
        const signingInput = Buffer.from(`${jwtParts[0]}.${jwtParts[1]}`, 'ascii');
        const sigBuf = Buffer.from(jwtParts[2], 'base64url');
        if (sigBuf.length > 0) {
          jwsValid = algCfg.isEcdsa
            ? cryptoVerify(
                algCfg.digest,
                signingInput,
                { key: publicKey, dsaEncoding: 'ieee-p1363' },
                sigBuf,
              )
            : cryptoVerify(algCfg.digest, signingInput, publicKey, sigBuf);
        }
      } catch {
        jwsValid = false;
      }
      if (!jwsValid) {
        throw new HttpError(401, 'Invalid ID token signature.', 'invalid_id_token_signature');
      }

      let claims: Record<string, unknown>;
      try {
        claims = decodeBase64UrlJson(jwtParts[1]);
      } catch {
        throw new HttpError(401, 'Unable to decode OIDC id_token claims.', 'invalid_identity');
      }

      const tokenIss = typeof claims.iss === 'string' ? stripTrailingSlash(claims.iss.trim()) : '';
      if (!tokenIss || (tokenIss !== issuer && tokenIss !== discovery.issuer)) {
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
      res.redirect(302, `${publicOrigin}/session-handoff`);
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

  /** SAML 2.0 HTTP-POST Assertion Consumer Service (ACS) with Exclusive C14N, XSW protection, and replay guard. */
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
      const allowedFingerprints = [
        normalizeFingerprint(org.ssoConfig.certificateFingerprint ?? ''),
        normalizeFingerprint(org.ssoConfig.secondaryCertificateFingerprint ?? ''),
      ].filter(Boolean);
      if (!expectedIssuer || allowedFingerprints.length === 0) {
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

      const xml = Buffer.from(rawSamlResponse, 'base64').toString('utf8');
      const doc = parseStrictXml(xml);
      const rootEl = doc.documentElement;
      if (!rootEl || rootEl.localName !== 'Response' || rootEl.namespaceURI !== SAML_PROTOCOL_NS) {
        throw new HttpError(
          401,
          'SAMLResponse root element must be a valid SAML 2.0 Response.',
          'invalid_saml_assertion',
        );
      }

      // 1) XSW Guard: require strictly ONE <Assertion> in the entire document, direct child of <Response>
      const allAssertions = collectElements(doc, (el) => el.localName === 'Assertion');
      if (allAssertions.length !== 1) {
        throw new HttpError(
          401,
          'SAMLResponse must contain exactly one Assertion element.',
          'invalid_saml_assertion',
        );
      }
      const assertionEl = allAssertions[0];
      if (assertionEl.parentNode !== rootEl || assertionEl.namespaceURI !== SAML_ASSERTION_NS) {
        throw new HttpError(
          401,
          'SAML Assertion must be a direct child of the root Response element.',
          'invalid_saml_assertion',
        );
      }
      const assertionId = assertionEl.getAttribute('ID')?.trim() ?? '';
      if (!assertionId) {
        throw new HttpError(
          401,
          'SAML assertion is missing required ID attribute.',
          'invalid_saml_assertion',
        );
      }

      // 2) Locate <Signature> via DOM and validate placement (only direct child of <Assertion> or <Response>)
      const allSignatures = collectElements(doc, (el) => el.localName === 'Signature');
      if (allSignatures.length === 0) {
        throw new HttpError(
          401,
          'Unsigned SAML assertions are strictly rejected.',
          'invalid_saml_assertion',
        );
      }
      for (const sigEl of allSignatures) {
        if (
          sigEl.namespaceURI !== XMLDSIG_NS ||
          (sigEl.parentNode !== assertionEl && sigEl.parentNode !== rootEl)
        ) {
          throw new HttpError(
            401,
            'Disallowed XML Signature placement in SAMLResponse.',
            'invalid_saml_assertion',
          );
        }
      }
      const assertionSigs = directChildElements(assertionEl, 'Signature', XMLDSIG_NS);
      const responseSigs = directChildElements(rootEl, 'Signature', XMLDSIG_NS);
      if (assertionSigs.length > 1 || responseSigs.length > 1) {
        throw new HttpError(
          401,
          'Ambiguous multiple XML Signatures on the same SAML element.',
          'invalid_saml_assertion',
        );
      }
      const signatureEl = assertionSigs[0] ?? responseSigs[0];

      // 3) Resolve candidate X.509 certificates & pin DER SHA-256 fingerprint (primary or secondary rollover) BEFORE trusting key
      const keyInfoEls = directChildElements(signatureEl, 'KeyInfo', XMLDSIG_NS);
      const x509DataEls =
        keyInfoEls.length === 1 ? directChildElements(keyInfoEls[0], 'X509Data', XMLDSIG_NS) : [];
      const x509CertEls =
        x509DataEls.length >= 1
          ? directChildElements(x509DataEls[0], 'X509Certificate', XMLDSIG_NS)
          : [];
      if (x509CertEls.length > 1) {
        throw new HttpError(
          401,
          'SAML XML Signature contains ambiguous multiple X509Certificate elements.',
          'invalid_saml_assertion',
        );
      }

      const candidateCerts: X509Certificate[] = [];
      if (x509CertEls.length === 1) {
        const certB64 = getStrictLeafText(x509CertEls[0]);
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
        if (!matchesAnyFingerprint(actualFingerprint, allowedFingerprints)) {
          throw new HttpError(
            401,
            'SAML X.509 certificate fingerprint does not match configured IdP fingerprint.',
            'invalid_saml_assertion',
          );
        }
        candidateCerts.push(x509);
      } else {
        // Support enterprise SAML IdPs that omit <KeyInfo><X509Certificate> when PEM(s) are configured on the org
        const configuredPems = [
          org.ssoConfig.idpCertificatePem?.trim() ?? '',
          org.ssoConfig.secondaryIdpCertificatePem?.trim() ?? '',
        ].filter(Boolean);
        if (configuredPems.length === 0) {
          throw new HttpError(
            401,
            'SAML XML Signature is missing embedded X509Certificate.',
            'invalid_saml_assertion',
          );
        }
        for (const pem of configuredPems) {
          try {
            const parsedCert = new X509Certificate(pem);
            const fp = createHash('sha256').update(parsedCert.raw).digest('hex').toUpperCase();
            if (matchesAnyFingerprint(fp, allowedFingerprints)) {
              candidateCerts.push(parsedCert);
            }
          } catch {
            // Skip malformed configured PEM and continue checking remaining rollover cert
          }
        }
        if (candidateCerts.length === 0) {
          throw new HttpError(
            401,
            'Configured IdP X.509 certificate fingerprint does not match allowed fingerprint.',
            'invalid_saml_assertion',
          );
        }
      }

      // 4) Validate <SignedInfo> algorithms (Exclusive C14N + SHA-256+ asymmetric signature)
      const signedInfoEls = directChildElements(signatureEl, 'SignedInfo', XMLDSIG_NS);
      if (signedInfoEls.length !== 1) {
        throw new HttpError(
          401,
          'SAML XML Signature must contain exactly one SignedInfo element.',
          'invalid_saml_assertion',
        );
      }
      const signedInfoEl = signedInfoEls[0];
      const c14nMethodEls = directChildElements(signedInfoEl, 'CanonicalizationMethod', XMLDSIG_NS);
      const sigMethodEls = directChildElements(signedInfoEl, 'SignatureMethod', XMLDSIG_NS);
      const c14nAlg =
        c14nMethodEls.length === 1
          ? (c14nMethodEls[0].getAttribute('Algorithm')?.trim() ?? '')
          : '';
      const sigAlg =
        sigMethodEls.length === 1 ? (sigMethodEls[0].getAttribute('Algorithm')?.trim() ?? '') : '';
      if (!ALLOWED_SAML_C14N_ALGS.has(c14nAlg) || !ALLOWED_SAML_SIG_ALGS.has(sigAlg)) {
        throw new HttpError(
          401,
          'SAML XML Signature uses an unsupported canonicalization or signature algorithm.',
          'invalid_saml_assertion',
        );
      }

      // 5) Cryptographically verify Exclusive C14N XML Signature using xml-crypto SignedXml
      let verifier: SignedXml | null = null;
      for (const cert of candidateCerts) {
        const candidateVerifier = new SignedXml({ publicCert: cert.toString() });
        let sigValid = false;
        try {
          candidateVerifier.loadSignature(signatureEl as unknown as Node);
          sigValid = candidateVerifier.checkSignature(xml);
        } catch {
          sigValid = false;
        }
        if (sigValid) {
          verifier = candidateVerifier;
          break;
        }
      }
      if (!verifier) {
        throw new HttpError(
          401,
          'SAML assertion cryptographic XML signature verification failed.',
          'invalid_saml_assertion',
        );
      }

      // 6) XSW Reference-binding check: verify the single <Reference URI="#..."> covers the exact <Assertion> or root <Response>
      const refs = verifier.getReferences();
      const signedRefs = verifier.getSignedReferences();
      if (refs.length !== 1 || signedRefs.length !== 1) {
        throw new HttpError(
          401,
          'SAML XML Signature must contain exactly one signed Reference.',
          'invalid_saml_assertion',
        );
      }
      const ref = refs[0];
      if (
        !ref.uri ||
        !ref.uri.startsWith('#') ||
        ref.uri.length < 2 ||
        !ALLOWED_SAML_DIGEST_ALGS.has(ref.digestAlgorithm) ||
        !ref.transforms.includes(ENVELOPED_SIG_TRANSFORM) ||
        !ref.transforms.some((t) => ALLOWED_SAML_C14N_ALGS.has(t))
      ) {
        throw new HttpError(
          401,
          'SAML XML Signature Reference URI, digest algorithm, or transforms are invalid.',
          'invalid_saml_assertion',
        );
      }
      const refId = ref.uri.slice(1);
      const idMatches = findElementsByAnyIdAttr(doc, refId);
      if (idMatches.length !== 1) {
        throw new HttpError(
          401,
          'SAML XML Signature Reference ID is missing or ambiguous (duplicate ID detected).',
          'invalid_saml_assertion',
        );
      }
      const referencedEl = idMatches[0];
      const coversAssertion =
        referencedEl === assertionEl && assertionEl.getAttribute('ID')?.trim() === refId;
      const coversResponse = referencedEl === rootEl && rootEl.getAttribute('ID')?.trim() === refId;
      if (!coversAssertion && !coversResponse) {
        throw new HttpError(
          401,
          'SAML XML Signature Reference does not cover the Assertion or root Response.',
          'invalid_saml_assertion',
        );
      }

      // Parse the exact signed canonical XML returned by xml-crypto to guarantee all extracted fields were signed
      const signedDoc = parseStrictXml(signedRefs[0]);
      const signedRoot = signedDoc.documentElement;
      let signedAssertionEl: Element;
      if (coversAssertion) {
        if (
          !signedRoot ||
          signedRoot.localName !== 'Assertion' ||
          signedRoot.namespaceURI !== SAML_ASSERTION_NS ||
          signedRoot.getAttribute('ID')?.trim() !== assertionId
        ) {
          throw new HttpError(
            401,
            'Verified signed SAML Reference does not match Assertion element.',
            'invalid_saml_assertion',
          );
        }
        signedAssertionEl = signedRoot;
      } else {
        if (
          !signedRoot ||
          signedRoot.localName !== 'Response' ||
          signedRoot.namespaceURI !== SAML_PROTOCOL_NS
        ) {
          throw new HttpError(
            401,
            'Verified signed SAML Reference does not match Response element.',
            'invalid_saml_assertion',
          );
        }
        const signedAssertions = directChildElements(signedRoot, 'Assertion', SAML_ASSERTION_NS);
        if (
          signedAssertions.length !== 1 ||
          signedAssertions[0].getAttribute('ID')?.trim() !== assertionId
        ) {
          throw new HttpError(
            401,
            'Verified signed SAML Response does not contain the expected Assertion.',
            'invalid_saml_assertion',
          );
        }
        signedAssertionEl = signedAssertions[0];
      }

      // 7) Validate <Issuer> strictly from verified signed <Assertion>
      const issuerEls = directChildElements(signedAssertionEl, 'Issuer', SAML_ASSERTION_NS);
      if (issuerEls.length !== 1) {
        throw new HttpError(
          401,
          'SAML assertion is missing required Issuer element.',
          'invalid_saml_assertion',
        );
      }
      const issuer = getStrictLeafText(issuerEls[0], { rejectComments: true });
      if (!issuer || !safeEqual(issuer, expectedIssuer)) {
        throw new HttpError(
          401,
          'SAML assertion Issuer does not match configured IdP Entity ID.',
          'invalid_saml_assertion',
        );
      }

      // 8) Validate <Conditions NotBefore NotOnOrAfter> & <Audience> strictly from verified signed <Assertion>
      const conditionsEls = directChildElements(signedAssertionEl, 'Conditions', SAML_ASSERTION_NS);
      if (conditionsEls.length !== 1) {
        throw new HttpError(
          401,
          'SAML assertion is missing required Conditions element.',
          'invalid_saml_assertion',
        );
      }
      const conditionsEl = conditionsEls[0];
      const notBeforeStr = conditionsEl.getAttribute('NotBefore')?.trim() ?? '';
      const notOnOrAfterStr = conditionsEl.getAttribute('NotOnOrAfter')?.trim() ?? '';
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

      const expectedSpEntityId = `${publicOrigin}/api/auth/saml/${encodeURIComponent(org.slug)}/metadata`;
      const expectedAudienceSet = new Set([stripTrailingSlash(expectedSpEntityId), publicOrigin]);
      const audienceRestrictions = directChildElements(
        conditionsEl,
        'AudienceRestriction',
        SAML_ASSERTION_NS,
      );
      let audienceMatched = false;
      for (const restriction of audienceRestrictions) {
        const audienceEls = directChildElements(restriction, 'Audience', SAML_ASSERTION_NS);
        for (const audEl of audienceEls) {
          const audVal = stripTrailingSlash(getStrictLeafText(audEl, { rejectComments: true }));
          if (audVal && expectedAudienceSet.has(audVal)) {
            audienceMatched = true;
            break;
          }
        }
        if (audienceMatched) break;
      }
      if (!audienceMatched) {
        throw new HttpError(
          401,
          'SAML assertion Audience does not match this Service Provider.',
          'invalid_saml_assertion',
        );
      }

      // 9) Safe <NameID> extraction: reject XML comment nodes on original DOM (comment-splitting guard) and verify match with signed DOM
      const origSubjectEls = directChildElements(assertionEl, 'Subject', SAML_ASSERTION_NS);
      const origNameIdEls =
        origSubjectEls.length === 1
          ? directChildElements(origSubjectEls[0], 'NameID', SAML_ASSERTION_NS)
          : [];
      const signedSubjectEls = directChildElements(signedAssertionEl, 'Subject', SAML_ASSERTION_NS);
      const signedNameIdEls =
        signedSubjectEls.length === 1
          ? directChildElements(signedSubjectEls[0], 'NameID', SAML_ASSERTION_NS)
          : [];
      if (origNameIdEls.length !== 1 || signedNameIdEls.length !== 1) {
        throw new HttpError(
          401,
          'SAML assertion is missing required Subject NameID email.',
          'invalid_saml_assertion',
        );
      }
      const origNameId = getStrictLeafText(origNameIdEls[0], { rejectComments: true });
      const signedNameId = getStrictLeafText(signedNameIdEls[0], { rejectComments: true });
      if (!origNameId || !signedNameId || !safeEqual(origNameId, signedNameId)) {
        throw new HttpError(
          401,
          'SAML assertion NameID failed integrity verification.',
          'invalid_saml_assertion',
        );
      }

      // 10) Atomic Assertion ID Replay Protection (DistributedCache setIfAbsent / Redis SET NX EX)
      const replayKey = `sso:saml:assertion:${org.id}:${sha256Hex(assertionId)}`;
      const remainingSec = Math.ceil((notOnOrAfterMs + CLOCK_SKEW_MS - now) / 1000);
      const replayTtlSec = Math.min(
        SAML_REPLAY_MAX_TTL_SEC,
        Math.max(SAML_REPLAY_MIN_TTL_SEC, remainingSec),
      );
      const claimed = await cache.setIfAbsent(
        replayKey,
        { usedAt: new Date(now).toISOString() },
        replayTtlSec,
      );
      if (!claimed) {
        throw new HttpError(401, 'SAML assertion has already been used.', 'assertion_replayed');
      }

      const displayName = extractDisplayNameFromAssertion(signedAssertionEl);

      const user = await provisionSsoUserAndMembership(
        store,
        org,
        { email: signedNameId, displayName, provider: 'saml2' },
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
      res.redirect(302, `${publicOrigin}/session-handoff`);
    }),
  );

  return r;
}
