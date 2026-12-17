/**
 * BOT-007 / BOT-008 / BOT-009 / BOT-010 / BOT-011 / BOT-012:
 * Strict URL, origin, protocol, redirect, and SSRF guardrails for the Try2AT Admin Visit Bot.
 */

export const ALLOWED_SCHEMES = new Set(['http:', 'https:']);

const METADATA_HOSTNAMES = new Set([
  '169.254.169.254',
  'metadata.google.internal',
  'metadata.goog',
  '100.100.100.200',
  '169.254.170.2',
]);

export interface BotGuardrailConfig {
  /** Exact allowlisted origins (e.g. `['https://lab-01.try2at.internal', 'http://127.0.0.1:4100']`). */
  allowedOrigins: readonly string[];
  /** Explicit Portal origins that the bot MUST NEVER visit or send cookies to. */
  portalOrigins?: readonly string[];
  /** Optional explicitly configured local test hosts (e.g. `'127.0.0.1:4100'`) permitted during CI/local dev. */
  allowedLocalTestHosts?: readonly string[];
  /** Block all public internet hosts not on `allowedOrigins` (default: true). */
  denyPublicInternet?: boolean;
  /** Maximum redirect hops allowed even within allowlisted origins (default: 3). */
  maxRedirects?: number;
}

export interface UrlValidationResult {
  allowed: boolean;
  reason?: string;
  code?:
    | 'INVALID_URL'
    | 'DISALLOWED_SCHEME'
    | 'METADATA_BLOCKED'
    | 'PRIVATE_IP_BLOCKED'
    | 'PORTAL_ORIGIN_BLOCKED'
    | 'ORIGIN_NOT_ALLOWLISTED'
    | 'CREDENTIALS_IN_URL';
  normalizedUrl?: string;
  origin?: string;
}

function normalizeHost(hostname: string): string {
  return hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');
}

/** Check if a hostname is a literal IPv4/IPv6 cloud metadata address. */
export function isCloudMetadataHost(hostname: string): boolean {
  const h = normalizeHost(hostname);
  if (METADATA_HOSTNAMES.has(h)) return true;
  if (/^169\.254\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  // IPv4-mapped IPv6 form e.g. ::ffff:169.254.169.254 or hex 0xa9fea9fe
  if (/^::ffff:169\.254\./i.test(h)) return true;
  if (h === '0xa9fea9fe' || h === '2852039166') return true;
  return false;
}

/** Check if a hostname is loopback, RFC1918 private IPv4, link-local, or IPv6 ULA/loopback. */
export function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = normalizeHost(hostname);
  if (!h) return true;
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h === '::'
  ) {
    return true;
  }
  const v4 = h.replace(/^::ffff:/i, '');
  if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v4)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v4)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(v4)) return true;
  if (/^169\.254\.\d{1,3}\.\d{1,3}$/.test(v4)) return true;
  if (/^0\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v4)) return true;
  const m172 = /^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(v4);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  // IPv6 ULA (fc00::/7) and link-local (fe80::/10)
  if (/^f[cd][0-9a-f]{2}:/i.test(h) || /^fe[89ab][0-9a-f]:/i.test(h)) return true;
  // Integer/octal/hex IPv4 obfuscation (e.g. http://2130706433 or http://0x7f000001 or http://0177.0.0.1)
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(h)) return true;
  if (/^0\d+\./.test(h)) return true;
  return false;
}

/**
 * Validate a target URL (or redirect destination) against all Bot safety guardrails:
 * 1. Parseable URL with NO embedded username/password
 * 2. Protocol strictly `http:` or `https:` (blocks `file:`, `gopher:`, `javascript:`, `data:`, `ftp:`)
 * 3. Never cloud metadata (`169.254.169.254`, `metadata.google.internal`, etc.)
 * 4. Never Portal origins
 * 5. Never loopback/RFC1918/private IPs EXCEPT explicitly configured local test host
 * 6. Origin MUST match exact allowlist of registered lab origins
 */
export function validateBotTargetUrl(
  rawUrl: string,
  config: BotGuardrailConfig,
): UrlValidationResult {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 2048) {
    return { allowed: false, code: 'INVALID_URL', reason: 'URL không hợp lệ hoặc quá dài.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { allowed: false, code: 'INVALID_URL', reason: 'URL không hợp lệ.' };
  }

  if (!ALLOWED_SCHEMES.has(parsed.protocol)) {
    return {
      allowed: false,
      code: 'DISALLOWED_SCHEME',
      reason: `Giao thức "${parsed.protocol}" bị chặn; chỉ cho phép http/https.`,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      allowed: false,
      code: 'CREDENTIALS_IN_URL',
      reason: 'Không cho phép thông tin đăng nhập nhúng trong URL.',
    };
  }

  const host = normalizeHost(parsed.hostname);
  if (isCloudMetadataHost(host)) {
    return {
      allowed: false,
      code: 'METADATA_BLOCKED',
      reason: 'Truy cập endpoint metadata đám mây bị chặn.',
    };
  }

  const portalSet = new Set((config.portalOrigins ?? []).map((o) => new URL(o).origin));
  if (portalSet.has(parsed.origin)) {
    return {
      allowed: false,
      code: 'PORTAL_ORIGIN_BLOCKED',
      reason: 'Bot tuyệt đối không được truy cập origin của Portal.',
    };
  }

  const localTestHosts = new Set((config.allowedLocalTestHosts ?? []).map((h) => h.toLowerCase()));
  const hostWithPort = parsed.host.toLowerCase();
  const isExplicitLocalTest = localTestHosts.has(hostWithPort) || localTestHosts.has(host);

  if (isPrivateOrLoopbackHost(host) && !isExplicitLocalTest) {
    return {
      allowed: false,
      code: 'PRIVATE_IP_BLOCKED',
      reason: `Truy cập địa chỉ nội bộ/loopback "${host}" bị chặn.`,
    };
  }

  const allowedSet = new Set(
    config.allowedOrigins.map((o) => {
      try {
        return new URL(o).origin;
      } catch {
        return o;
      }
    }),
  );

  if (!allowedSet.has(parsed.origin)) {
    return {
      allowed: false,
      code: 'ORIGIN_NOT_ALLOWLISTED',
      reason: `Origin "${parsed.origin}" không nằm trong danh sách lab được phép.`,
    };
  }

  return {
    allowed: true,
    normalizedUrl: parsed.toString(),
    origin: parsed.origin,
  };
}

/**
 * BOT-010: Validate an HTTP redirect target (resolving relative URLs against current URL)
 * against the exact same allowlist & SSRF guardrails.
 */
export function validateBotRedirect(
  currentUrl: string,
  locationHeader: string,
  config: BotGuardrailConfig,
): UrlValidationResult {
  try {
    const resolved = new URL(locationHeader, currentUrl).toString();
    return validateBotTargetUrl(resolved, config);
  } catch {
    return { allowed: false, code: 'INVALID_URL', reason: 'URL chuyển hướng không hợp lệ.' };
  }
}
