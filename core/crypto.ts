/**
 * @module core/crypto (server-only)
 *
 * Cryptographic primitives for Try2AT:
 * - Hierarchical secret derivation (`MASTER_SECRET` -> `labSecret` -> per-user flag & derived values)
 * - Timing-safe comparison (`safeEqual`) and anti-oracle flag verification (`verifyFlag`)
 * - Cross-user and cross-lab flag detection without caching or storing expected flags
 * - Log & secret redaction helpers (`redactFlags`, `redactSecrets`)
 *
 * SECURITY INVARIANT: This module MUST NEVER be imported into client bundles (`apps/web`).
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

// FLG-007: Runtime defense-in-depth guard in addition to ESLint and CI bundle checks.
if (
  typeof (globalThis as { window?: unknown }).window !== 'undefined' &&
  typeof process === 'undefined'
) {
  throw new Error('core/crypto.ts is server-only and must never be bundled into client code.');
}

/** FLG-001 / FLG-002: Fixed flag display format (`FLAG{<20 lowercase hex chars>}` = 80-bit MAC). */
export const FLAG_PREFIX = 'FLAG{';
export const FLAG_SUFFIX = '}';
export const FLAG_HEX_LENGTH = 20;
export const FLAG_PATTERN = /^FLAG\{[0-9a-f]{20}\}$/;
export const FLAG_ANY_PATTERN = /FLAG\{[0-9a-fA-F]{8,64}\}/g;

const hmac = (key: string, msg: string) => createHmac('sha256', key).update(msg).digest('hex');

/**
 * FLG-003: Derive a lab-scoped secret from `MASTER_SECRET`.
 * Lab runtimes receive ONLY their own `labSecret` and never `MASTER_SECRET`.
 * Optional `keyVersion` (defaults to `'v1'`) enables single-lab secret rotation (FLG-044)
 * without changing `MASTER_SECRET` or affecting any other lab.
 */
export const labSecret = (master: string, labId: string, keyVersion?: string): string => {
  const versionSuffix = keyVersion && keyVersion !== 'v1' ? `:${keyVersion}` : '';
  return hmac(master, `lab:${labId}${versionSuffix}`);
};

/**
 * FLG-004: Derive a deterministic, per-user flag on the fly at the point of disclosure.
 * Flags are NEVER stored in the repo, seed data, database, or caches.
 */
export const flagFor = (secret: string, userId: string): string =>
  `${FLAG_PREFIX}${hmac(secret, `flag:${userId}`).slice(0, FLAG_HEX_LENGTH)}${FLAG_SUFFIX}`;

/**
 * Non-reversible keyed HMAC-SHA256 digest of a flag for O(1) cross-user/cross-lab
 * detection in `flag_index`. Stores ONLY a 64-char hex digest — NEVER plaintext flags.
 */
export const flagIndexHash = (master: string, flag: string): string => {
  const indexKey = hmac(master, 'flag-index-key:v1');
  return hmac(indexKey, normalizeFlag(flag));
};

/**
 * FLG-005: General-purpose labeled derivation helper for per-tenant secondary values
 * (victim IDs, internal paths, API keys, hidden admin endpoints) so copy-pasted
 * exploit payloads from another learner do not work verbatim.
 */
export const derive = (secret: string, ...parts: string[]): string => hmac(secret, parts.join(':'));

/** FLG-028: Derive a per-user internal path segment within a lab. */
export const deriveInternalPath = (secret: string, userId: string, prefix = 'internal'): string =>
  `/${prefix}-${derive(secret, 'internal-path', prefix, userId).slice(0, 12)}`;

/** FLG-029: Derive a per-user internal API key within a lab. */
export const deriveApiKey = (secret: string, userId: string, prefix = 't2a_lab'): string =>
  `${prefix}_${derive(secret, 'api-key', prefix, userId).slice(0, 32)}`;

/** FLG-030: Derive a stable, per-user numeric victim record ID in `[min, max]`. */
export function deriveVictimRecordId(
  secret: string,
  userId: string,
  label = 'victim',
  min = 1000,
  max = 99999,
): number {
  if (max <= min) throw new Error('deriveVictimRecordId requires max > min');
  const span = max - min + 1;
  const raw = parseInt(derive(secret, 'victim-id', label, userId).slice(0, 8), 16);
  return min + (raw % span);
}

/** FLG-031: Derive a per-user hidden administrative endpoint path within a lab. */
export const deriveHiddenAdminEndpoint = (
  secret: string,
  userId: string,
  namespace = 'admin',
): string => `/${namespace}-${derive(secret, 'admin-endpoint', namespace, userId).slice(0, 10)}`;

/**
 * Derive an opaque Multi-Lab Hub mount alias (`s_<12 lowercase hex>`) for `examOnly` targets
 * strictly from the lab-scoped `labSecret` (NEVER requires `MASTER_SECRET` in lab runtimes).
 * Prevents leaking `ch90-exam-*` slugs via `basePath`, iframe URLs, `<link>`, `<a>`, cookies, or JS.
 */
export const examStageAlias = (secret: string, labId: string): string =>
  `s_${hmac(secret, `exam-stage-alias:${labId}`).slice(0, 12)}`;

/**
 * FLG-019: Normalize learner-submitted flag input before comparison.
 * Trims surrounding whitespace and invisible copy/paste characters (BOM, zero-width spaces, NBSP)
 * without mutating valid flag payload characters.
 */
export function normalizeFlag(raw: string): string {
  return raw.replace(/^[\s\u00A0\u200B-\u200D\uFEFF]+|[\s\u00A0\u200B-\u200D\uFEFF]+$/g, '').trim();
}

/** FLG-002: Validate whether a string matches the canonical `FLAG{<20 lowercase hex>}` format. */
export function isValidFlagFormat(raw: string): boolean {
  return FLAG_PATTERN.test(normalizeFlag(raw));
}

/**
 * FLG-016: Constant-time string comparison using `crypto.timingSafeEqual`.
 *
 * Why: Standard JavaScript `===` short-circuits on the first differing byte, creating
 * a timing side-channel that could let an attacker infer MAC bytes or expected length.
 * Comparing fixed-length SHA-256 digests first guarantees constant-time execution even
 * when input lengths differ, followed by exact UTF-8 byte equality verification.
 */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a, 'utf8').digest();
  const hb = createHash('sha256').update(b, 'utf8').digest();
  const sameDigest = timingSafeEqual(ha, hb);
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  const sameBytes = ba.length === bb.length && timingSafeEqual(ba, bb);
  return sameDigest && sameBytes;
}

export interface VerifyFlagOptions {
  /** Active key version for this lab (defaults to `'v1'`). */
  keyVersion?: string;
  /** Optional previous master secrets accepted during a controlled rotation grace window. */
  previousMasters?: readonly string[];
}

/** FLG-015: Verify a submitted flag when only the lab-scoped secret is available. */
export function verifyFlagWithLabSecret(
  secret: string,
  userId: string,
  submitted: string,
): boolean {
  const normalized = normalizeFlag(submitted);
  const expected = flagFor(secret, userId);
  return safeEqual(normalized, expected);
}

/**
 * FLG-015 / FLG-016 / FLG-019: Verify a submitted flag on the Portal using `MASTER_SECRET`.
 * Supports optional key versioning and controlled rotation grace windows without early-exit leaks.
 */
export function verifyFlag(
  master: string,
  labId: string,
  userId: string,
  submitted: string,
  opts: VerifyFlagOptions = {},
): boolean {
  const normalized = normalizeFlag(submitted);
  const masters = [master, ...(opts.previousMasters ?? [])].filter(Boolean);
  let matched = false;
  for (const m of masters) {
    const secret = labSecret(m, labId, opts.keyVersion);
    if (safeEqual(normalized, flagFor(secret, userId))) {
      matched = true;
    }
  }
  return matched;
}

/**
 * FLG-017: Detect if a submitted flag belongs to a different learner on the same lab.
 * Iterates the full candidate list without early-breaking to minimize timing variance.
 */
export function detectCrossUserFlag(
  secret: string,
  submitterUid: string,
  candidateUids: readonly string[],
  submitted: string,
): string | null {
  const normalized = normalizeFlag(submitted);
  if (!FLAG_PATTERN.test(normalized)) return null;
  let ownerUid: string | null = null;
  for (const candidate of candidateUids) {
    if (candidate === submitterUid) continue;
    if (safeEqual(normalized, flagFor(secret, candidate)) && ownerUid === null) {
      ownerUid = candidate;
    }
  }
  return ownerUid;
}

/**
 * FLG-018: Detect if a learner submitted their own valid flag from a different lab.
 * Iterates all other lab IDs without early-breaking to minimize timing variance.
 */
export function detectCrossLabFlag(
  master: string,
  userId: string,
  currentLabId: string,
  allLabIds: readonly string[],
  submitted: string,
  keyVersions?: Readonly<Record<string, string>>,
): string | null {
  const normalized = normalizeFlag(submitted);
  if (!FLAG_PATTERN.test(normalized)) return null;
  let matchedLabId: string | null = null;
  for (const otherId of allLabIds) {
    if (otherId === currentLabId) continue;
    const secret = labSecret(master, otherId, keyVersions?.[otherId]);
    if (safeEqual(normalized, flagFor(secret, userId)) && matchedLabId === null) {
      matchedLabId = otherId;
    }
  }
  return matchedLabId;
}

/** FLG-024 / FLG-025: Scrub flag strings before writing any diagnostic or error log. */
export function redactFlags(input: string): string {
  return input.replace(FLAG_ANY_PATTERN, `${FLAG_PREFIX}[REDACTED]${FLAG_SUFFIX}`);
}

/** FLG-024 / FLG-025: Scrub both flags and explicit secret values from log text. */
export function redactSecrets(
  input: string,
  secrets: readonly (string | undefined)[] = [],
): string {
  let out = redactFlags(input);
  for (const s of secrets) {
    if (s && s.length >= 8) {
      out = out.split(s).join('[REDACTED]');
    }
  }
  return out;
}

const AES_256_GCM_PREFIX = 'v1';
const AES_256_GCM_IV_BYTES = 12;
const AES_256_GCM_TAG_BYTES = 16;

function deriveAes256Key(masterSecret: string, context: string): Buffer {
  if (!masterSecret || !context) {
    throw new Error('Both masterSecret and context are required for secret encryption.');
  }
  return createHmac('sha256', masterSecret).update(context).digest();
}

/**
 * Encrypt sensitive configuration secrets at rest using AES-256-GCM with a context-bound
 * 32-byte key derived via HMAC-SHA256(masterSecret, context) and optional AAD binding.
 * Format: `v1:<iv-b64url>:<tag-b64url>:<ct-b64url>`.
 */
export function encryptSecret(
  masterSecret: string,
  context: string,
  plaintext: string,
  aad?: string,
): string {
  const key = deriveAes256Key(masterSecret, context);
  const iv = randomBytes(AES_256_GCM_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  if (aad !== undefined) {
    cipher.setAAD(Buffer.from(aad, 'utf8'));
  }
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${AES_256_GCM_PREFIX}:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

/**
 * Decrypt an AES-256-GCM secret produced by `encryptSecret`.
 * Throws if version prefix, auth tag, context, AAD, or masterSecret is invalid.
 */
export function decryptSecret(
  masterSecret: string,
  context: string,
  ciphertext: string,
  aad?: string,
): string {
  const parts = ciphertext.split(':');
  if (parts.length !== 4 || parts[0] !== AES_256_GCM_PREFIX) {
    throw new Error('Invalid encrypted secret format.');
  }
  const iv = Buffer.from(parts[1], 'base64url');
  const tag = Buffer.from(parts[2], 'base64url');
  const data = Buffer.from(parts[3], 'base64url');
  if (iv.length !== AES_256_GCM_IV_BYTES || tag.length !== AES_256_GCM_TAG_BYTES) {
    throw new Error('Invalid encrypted secret IV or authentication tag.');
  }
  const key = deriveAes256Key(masterSecret, context);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  if (aad !== undefined) {
    decipher.setAAD(Buffer.from(aad, 'utf8'));
  }
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

/** Token ký HMAC: base64url(json).sig. Dùng cho cả launch token và cookie. */
export function sign(secret: string, payload: Record<string, unknown>, ttlSec: number) {
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec }),
  ).toString('base64url');
  return `${body}.${hmac(secret, `tok:${body}`)}`;
}

export function verify<T extends Record<string, unknown>>(
  secret: string,
  token: string | undefined,
): (T & { exp: number }) | null {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig || !safeEqual(sig, hmac(secret, `tok:${body}`))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return typeof p.exp === 'number' && p.exp > Date.now() / 1000 ? p : null;
  } catch {
    return null;
  }
}
