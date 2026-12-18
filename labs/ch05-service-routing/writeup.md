# Server-Side Request Forgery (SSRF) in Partner Feed Fetcher

## Root Cause & Classification

- **CWE:** CWE-918 (Server-Side Request Forgery — SSRF)
- **OWASP Reference:** OWASP Top 10 A10:2021 — Server-Side Request Forgery / OWASP API7:2023 — Server Side Request Forgery

PageTurn Books' `POST /api/feed/fetch` endpoint accepts a client-supplied `url` string to preview publisher release catalogs. The handler verifies only that `new URL(rawUrl)` succeeds without validating the URL scheme (`https:`), port, or hostname against an approved partner allowlist. Because syntax parsing accepts `http:` and internal service-mesh hostnames, the server router dispatches requests to `http://internal.status.local/audit-token` and returns private internal telemetry to the authenticated user.

## Verification Walkthrough

1. Sign in to PageTurn Books as `alice` / `alice123` and open `/feed-preview` to observe normal requests to `POST /api/feed/fetch` with `https://feeds.pageturn.example/new-releases.json`.
2. Submit `POST /api/feed/fetch` with `{ "url": "http://internal.status.local/audit-token" }`.
3. Confirm the server routes the request to the private-mesh status service (`pageturn-internal-status`) and returns `HTTP 200` with `auditToken` containing your dynamic tenant flag.

## Vulnerable Pattern

```ts
router.post('/api/feed/fetch', ctx.needTenant, ctx.needActor, (req, res) => {
  const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).json({ error: 'Invalid feed URL.' });
  }

  // Only checks URL syntax; permits http:// and internal .local mesh hosts
  return routeVirtualFeedRequest(parsed.href, res);
});
```

## Fixed Implementation

```ts
const APPROVED_FEED_ORIGINS = new Set(['https://feeds.pageturn.example']);
const BLOCKED_HOST_SUFFIXES = ['.local', '.internal', '.localhost'];

router.post('/api/feed/fetch', ctx.needTenant, ctx.needActor, async (req, res) => {
  const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).json({ error: 'Invalid feed URL.' });
  }

  if (
    parsed.protocol !== 'https:' ||
    parsed.username ||
    parsed.password ||
    BLOCKED_HOST_SUFFIXES.some((sfx) => parsed.hostname.toLowerCase().endsWith(sfx)) ||
    !APPROVED_FEED_ORIGINS.has(parsed.origin.toLowerCase())
  ) {
    return res
      .status(403)
      .json({ error: 'Feed URL host or scheme is not in the approved partner allowlist.' });
  }

  return routePublicPartnerFeed(parsed, res);
});
```

## Remediation Checklist

- Enforce a strict outbound URL allowlist permitting only `https:` scheme, empty credentials, default port `443`, and exact approved partner hostnames.
- Reject `.local`, `.internal`, loopback (`127.0.0.0/8`, `::1`), link-local (`169.254.0.0/16`), and RFC1918 private IP ranges after resolving DNS once, and disable automatic HTTP redirects.
- Require service-to-service authentication (such as mTLS or signed internal tokens) on internal status endpoints so network reachability alone never grants access.
- Add automated SSRF regression tests confirming `http://`, `file://`, metadata IPs, and `.local` hosts are rejected with `400` or `403`.
