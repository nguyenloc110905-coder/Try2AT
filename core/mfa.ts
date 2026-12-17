/**
 * @module core/mfa (server-only)
 *
 * Zero-dependency RFC 6238 TOTP Multi-Factor Authentication & single-use backup codes.
 * Uses Node.js built-in `node:crypto` + timing-safe comparison (`safeEqual`).
 */
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { safeEqual } from './crypto.ts';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BASE32_LOOKUP = new Map<string, number>([...BASE32_ALPHABET].map((ch, idx) => [ch, idx]));

export const DEFAULT_TOTP_DIGITS = 6;
export const DEFAULT_TOTP_PERIOD_SEC = 30;
export const DEFAULT_TOTP_WINDOW = 1;

/** RFC 4648 Base32 encoding (unpadded, uppercase) for authenticator apps. */
export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

/** RFC 4648 Base32 decoding (case-insensitive, ignores spaces, hyphens, and `=` padding). */
export function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[\s=-]+/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_LOOKUP.get(ch);
    if (idx === undefined) {
      throw new Error(`Invalid Base32 character "${ch}" in TOTP secret.`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** Generate a cryptographically random 160-bit Base32 TOTP secret. */
export function generateTotpSecret(byteLength = 20): string {
  const safeLen = Math.max(16, Math.min(64, Math.floor(byteLength)));
  return base32Encode(randomBytes(safeLen));
}

export interface OtpAuthUriOptions {
  secret: string;
  accountName: string;
  issuer?: string;
  digits?: number;
  period?: number;
}

/** Build an `otpauth://totp/...` provisioning URI compatible with Google Authenticator / 1Password / Authy. */
export function buildOtpAuthUri(opts: OtpAuthUriOptions): string {
  const issuer = opts.issuer?.trim() || 'Try2AT Academy';
  const account = opts.accountName.trim() || 'learner';
  const digits = opts.digits ?? DEFAULT_TOTP_DIGITS;
  const period = opts.period ?? DEFAULT_TOTP_PERIOD_SEC;
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const params = new URLSearchParams({
    secret: opts.secret.replace(/[\s=-]+/g, '').toUpperCase(),
    issuer,
    algorithm: 'SHA1',
    digits: String(digits),
    period: String(period),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export interface TotpOptions {
  digits?: number;
  period?: number;
}

/** Compute an RFC 6238 HMAC-SHA1 TOTP code for a given Base32 secret and epoch timestamp (ms). */
export function computeTotp(secret: string, timeMs = Date.now(), opts: TotpOptions = {}): string {
  const digits = opts.digits ?? DEFAULT_TOTP_DIGITS;
  const period = opts.period ?? DEFAULT_TOTP_PERIOD_SEC;
  const key = base32Decode(secret);
  const counter = Math.floor(timeMs / 1000 / period);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(Math.max(0, counter)));

  const digest = createHmac('sha1', key).update(counterBuf).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff);

  const mod = 10 ** digits;
  return String(binary % mod).padStart(digits, '0');
}

export interface VerifyTotpOptions extends TotpOptions {
  timeMs?: number;
  /** Number of 30-second steps of clock drift accepted on either side (defaults to 1 = ±30s). */
  window?: number;
}

/**
 * Verify a user-submitted TOTP code with ±`window` step drift using constant-time comparison.
 * Evaluates all steps in the window without early exit to prevent timing side-channels.
 */
export function verifyTotp(secret: string, code: string, opts: VerifyTotpOptions = {}): boolean {
  const digits = opts.digits ?? DEFAULT_TOTP_DIGITS;
  const period = opts.period ?? DEFAULT_TOTP_PERIOD_SEC;
  const window = Math.max(0, Math.min(5, opts.window ?? DEFAULT_TOTP_WINDOW));
  const timeMs = opts.timeMs ?? Date.now();

  const normalized = code.replace(/[\s-]+/g, '');
  if (!new RegExp(`^\\d{${digits}}$`).test(normalized)) {
    return false;
  }

  let matched = false;
  for (let step = -window; step <= window; step++) {
    const candidate = computeTotp(secret, timeMs + step * period * 1000, { digits, period });
    if (safeEqual(normalized, candidate)) {
      matched = true;
    }
  }
  return matched;
}

/** Normalize and SHA-256 hash a single-use MFA backup recovery code. */
export function hashBackupCode(code: string): string {
  const normalized = code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return createHash('sha256').update(`try2at:mfa-backup:${normalized}`, 'utf8').digest('hex');
}

/** Generate `count` high-entropy single-use backup codes (plaintext shown once + SHA-256 hashes stored). */
export function generateBackupCodes(count = 8): { plaintext: string[]; hashes: string[] } {
  const safeCount = Math.max(4, Math.min(16, Math.floor(count)));
  const plaintext: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < safeCount; i++) {
    const hex = randomBytes(4).toString('hex').toUpperCase();
    const formatted = `${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
    plaintext.push(formatted);
    hashes.push(hashBackupCode(formatted));
  }
  return { plaintext, hashes };
}

/**
 * Constant-time single-use backup code verification.
 * Returns `{ matched: true, remainingHashes }` with the consumed hash removed when valid.
 */
export function consumeBackupCode(
  code: string,
  storedHashes: readonly string[],
): { matched: boolean; remainingHashes: string[] } {
  const cleaned = code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 6) {
    return { matched: false, remainingHashes: [...storedHashes] };
  }
  const candidateHash = hashBackupCode(cleaned);
  let matchedIndex = -1;
  for (let i = 0; i < storedHashes.length; i++) {
    if (safeEqual(candidateHash, storedHashes[i]!) && matchedIndex === -1) {
      matchedIndex = i;
    }
  }
  if (matchedIndex === -1) {
    return { matched: false, remainingHashes: [...storedHashes] };
  }
  const remainingHashes = storedHashes.filter((_, idx) => idx !== matchedIndex);
  return { matched: true, remainingHashes };
}
