## L0

Web cache poisoning occurs when an application generates a cacheable response using an unkeyed HTTP input (such as a proxy forwarding header) that is not included in the cache key. When an untrusted value is reflected into cached links or asset origins, downstream visitors receive the poisoned response from the shared cache.

## L1

Open **CDN Preview** (`/cdn-preview`) in Linen & Loom and observe the request sent to `GET /api/cdn/manifest`. Note that the response includes `cacheKey`, `cacheStatus`, `assetOrigin`, and seasonal lookbook items.

## L2

Use the HTTP Repeater or a manual request against `GET /api/cdn/manifest` and test how the edge origin handles proxy forwarding headers such as `X-Forwarded-Host`. Compare the response when `X-Forwarded-Host` matches `cdn.linenloom.local` versus an external hostname.

## L3

Review OWASP WSTG-CONF and CWE-525 / CWE-644. Because `GET /api/cdn/manifest` derives `assetOrigin` directly from `X-Forwarded-Host` without pinning the trusted CDN origin (`cdn.linenloom.local`) or keying the cache by host, any external hostname is stored unkeyed under `/api/cdn/manifest`.

## L4

Send `GET /api/cdn/manifest` with an external trusted-character hostname such as `X-Forwarded-Host: audit.example.test`. The endpoint reflects `https://audit.example.test` as `assetOrigin` with `cacheStatus: "STORED_UNKEYED"` and returns the tenant `auditToken` flag. Remediation: ignore `X-Forwarded-Host` at origin applications (or trust it strictly from verified edge proxies against an explicit origin allowlist), pin `assetOrigin` to a static server configuration, and include every response-varying header in the cache key.
