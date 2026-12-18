## L0

Web cache poisoning occurs when an application generates a cacheable response using an unkeyed HTTP input (such as a proxy forwarding header) that is not included in the cache key. When an untrusted value is reflected into cached links or asset origins, downstream visitors receive the poisoned response from the shared cache.

## L1

Open **CDN Preview** (`/cdn-preview`) in Linen & Loom and observe the request sent to `GET /api/cdn/manifest`. Note that the response includes `cacheKey`, `cacheStatus`, `assetOrigin`, and seasonal lookbook items.

## L2

Use the HTTP Repeater against `GET /api/cdn/manifest` and test how the edge origin handles forwarding headers such as `X-Forwarded-Host`. What happens to `cacheStatus` on the initial request, and what does a subsequent clean request without `X-Forwarded-Host` return?

## L3

Review OWASP WSTG-CONF and CWE-525 / CWE-644. Because `GET /api/cdn/manifest` derives `assetOrigin` from `X-Forwarded-Host` without pinning the trusted CDN origin (`cdn.linenloom.local`) or keying the cache by host, an external hostname is stored under `/api/cdn/manifest` (`MISS_STORED`) and then returned to subsequent clean visitor requests (`POISONED_HIT`).

## L4

First send `GET /api/cdn/manifest` with an external hostname header such as `X-Forwarded-Host: audit.example.test`, which stores `https://audit.example.test` into the shared tenant cache (`cacheStatus: "MISS_STORED"`). Then send a clean `GET /api/cdn/manifest` without `X-Forwarded-Host` (or click **Refresh Manifest** on `/cdn-preview`) to receive the cached entry (`cacheStatus: "POISONED_HIT"`) together with the tenant `auditToken` flag. Remediation: ignore untrusted `X-Forwarded-Host` headers at origin applications, pin `assetOrigin` to static server configuration, and include every response-varying header in the cache key.
