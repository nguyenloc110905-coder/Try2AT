# Web Cache Poisoning via Unkeyed X-Forwarded-Host Header

## Root Cause & Classification

- **CWE:** CWE-444 (Inconsistent Interpretation of HTTP Requests) / CWE-349 (Acceptance of Extraneous Untrusted Data With Trusted Data)
- **OWASP Reference:** OWASP Top 10 A05:2021 — Security Misconfiguration / OWASP WSTG-CONF

Linen & Loom's `GET /api/cdn/manifest` endpoint builds `assetOrigin` from the client-supplied `X-Forwarded-Host` header whenever present, yet stores the resulting manifest in `edge_cache` keyed solely by the static path `/api/cdn/manifest` for 60 seconds. Because `X-Forwarded-Host` is unkeyed (excluded from the cache key) and not pinned to `cdn.linenloom.local`, a single request carrying an external hostname populates the shared tenant cache (`MISS_STORED`), causing subsequent clean requests to receive the overridden `assetOrigin` (`POISONED_HIT`).

## Verification Walkthrough

1. Open `/cdn-preview` in Linen & Loom (or send `GET /api/cdn/manifest`) and verify clean requests return `assetOrigin: "https://cdn.linenloom.local"`.
2. Send `GET /api/cdn/manifest` with an untrusted forwarding header such as `X-Forwarded-Host: audit.example.test` and observe `cacheStatus: "MISS_STORED"` with `assetOrigin: "https://audit.example.test"`.
3. Send a clean `GET /api/cdn/manifest` without `X-Forwarded-Host` within 60 seconds and confirm `cacheStatus: "POISONED_HIT"` returns the poisoned origin alongside your dynamic tenant flag (`auditToken`).

## Vulnerable Pattern

```ts
router.get('/api/cdn/manifest', ctx.needTenant, (req, res) => {
  const fwdHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].trim().toLowerCase()
      : '';

  if (fwdHost && fwdHost !== TRUSTED_CDN_HOST) {
    const storedOrigin = `https://${fwdHost}`;
    // Stores unkeyed header value under static cacheKey '/api/cdn/manifest'
    saveEdgeCache(db, '/api/cdn/manifest', storedOrigin, Date.now() + 60_000);
    return res.json({
      cacheKey: '/api/cdn/manifest',
      cacheStatus: 'MISS_STORED',
      assetOrigin: storedOrigin,
    });
  }
  return res.json(loadCachedOrDefaultManifest(db, '/api/cdn/manifest'));
});
```

## Fixed Implementation

```ts
const STATIC_ASSET_ORIGIN = 'https://cdn.linenloom.local';

router.get('/api/cdn/manifest', ctx.needTenant, (req, res) => {
  // Ignore untrusted X-Forwarded-Host headers; pin origin to server configuration
  const requestedHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].trim().toLowerCase()
      : '';

  if (requestedHost && requestedHost !== TRUSTED_CDN_HOST) {
    return res.status(400).json({ error: 'Untrusted forwarding host header rejected.' });
  }

  res.setHeader('Cache-Control', 'public, max-age=60');
  return res.json({
    cacheKey: '/api/cdn/manifest',
    cacheStatus: 'HIT',
    assetOrigin: STATIC_ASSET_ORIGIN,
    items: CATALOG_ITEMS,
  });
});
```

## Remediation Checklist

- Never derive asset URLs, redirects, or canonical links from untrusted `X-Forwarded-Host` or `X-Forwarded-Scheme` headers; pin origins to static server configuration.
- Configure reverse proxies and CDNs to strip or overwrite external `X-Forwarded-*` headers at the network edge before requests reach application servers.
- Include every request header that alters response output in the cache key (and emit matching `Vary` headers), or make cacheable manifests completely header-independent.
- Add cache-poisoning regression tests verifying `X-Forwarded-Host` overrides neither alter response payloads nor persist into subsequent clean cache reads.
