# Arbitrary Origin Reflection with Credentials in CORS Configuration

## Root Cause & Classification

- **CWE:** CWE-942 (Permissive Cross-domain Policy with Untrusted Domains) / CWE-346 (Origin Validation Error)
- **OWASP Reference:** OWASP Top 10 A05:2021 — Security Misconfiguration / OWASP API8:2023 — Security Misconfiguration

TradeHub's authenticated endpoint `GET /api/account/export-key` (and its `OPTIONS` preflight handler) checks `isCrossOriginHeader(rawOrigin, host)` only to verify syntactic validity (`^https?://...`) and cross-origin status. It then echoes any supplied `Origin` header directly into `Access-Control-Allow-Origin` alongside `Access-Control-Allow-Credentials: true`, bypassing the intended restriction to `https://partners.tradehub.local`. Any third-party website visited by a signed-in TradeHub user can instruct the browser to read authenticated export keys cross-origin.

## Verification Walkthrough

1. Sign in to TradeHub as `alice` / `alice123` and inspect `/partner-access` to note the intended trusted origin (`https://partners.tradehub.local`).
2. Send an authenticated `GET /api/account/export-key` request with an untrusted origin header such as `Origin: https://partner-preview.example`.
3. Observe `Access-Control-Allow-Origin: https://partner-preview.example` and `Access-Control-Allow-Credentials: true` in the response headers along with the JSON `auditKey` holding your dynamic tenant flag.

## Vulnerable Pattern

```ts
router.get('/api/account/export-key', ctx.needTenant, ctx.needActor, (req, res) => {
  const rawOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (isCrossOriginHeader(rawOrigin, req.headers.host)) {
    // Reflects any syntactically valid Origin with credentials enabled
    res.setHeader('Access-Control-Allow-Origin', rawOrigin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  return res.json({ account: actor.username, auditKey: getAuditKey(s.tenant) });
});
```

## Fixed Implementation

```ts
const TRUSTED_PARTNER_ORIGINS = new Set(['https://partners.tradehub.local']);

router.get('/api/account/export-key', ctx.needTenant, ctx.needActor, (req, res) => {
  const rawOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  res.setHeader('Vary', 'Origin');

  if (rawOrigin) {
    let normalizedOrigin = '';
    try {
      normalizedOrigin = new URL(rawOrigin).origin.toLowerCase();
    } catch {
      return res.status(403).json({ error: 'Invalid origin header' });
    }
    if (!TRUSTED_PARTNER_ORIGINS.has(normalizedOrigin)) {
      return res
        .status(403)
        .json({ error: 'Cross-origin access is not permitted for this origin' });
    }
    res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }

  return res.json({ account: actor.username, auditKey: getAuditKey(s.tenant) });
});
```

## Remediation Checklist

- Maintain a strict server-side `Set` of exact trusted origins (scheme, hostname, and port) and emit `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true` only on exact matches.
- Always include `Vary: Origin` on responses whose CORS headers depend on the request `Origin` so intermediate caches never serve one origin's headers to another.
- Never trust `Origin: null` or partial substring/regex checks (such as `endsWith('tradehub.local')`) that can be satisfied by attacker-registered domains.
- Apply identical origin allowlist enforcement to both `OPTIONS` preflight handlers and actual endpoint responses, tested with untrusted-origin unit tests.
