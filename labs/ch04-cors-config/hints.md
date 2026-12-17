## L0

Cross-Origin Resource Sharing (CORS) relaxes the browser Same-Origin Policy. When an authenticated API sends `Access-Control-Allow-Credentials: true`, it must only emit `Access-Control-Allow-Origin` for origins matching an explicit, strict server-side allowlist.

## L1

Sign in as `alice` and open the **Partner Export** page (`/partner-access`). Review the authenticated JSON endpoint `GET /api/account/export-key` and observe its response headers when called normally versus with an explicit `Origin` header.

## L2

When you send a cross-origin `Origin` request header to `GET /api/account/export-key`, does the server verify the origin against a trusted allowlist, or does it echo the supplied origin together with `Access-Control-Allow-Credentials: true`?

## L3

Technique: authenticate as `alice` and inspect how `GET /api/account/export-key` evaluates an external `Origin` header (such as `https://partner-preview.example`) on a credentialed request. Compare the returned `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials` headers against strict allowlist behavior. Reference: OWASP Cross-Origin Resource Sharing (CORS) Security Guidance.

## L4

TradeHub's `GET /api/account/export-key` handler checks that the caller has a valid session and actor, but dynamically reflects any supplied HTTP(S) `Origin` header into `Access-Control-Allow-Origin` alongside `Access-Control-Allow-Credentials: true` without validating it against an explicit allowlist. Sending an authenticated request with a cross-origin header such as `Origin: https://partner-preview.example` demonstrates that untrusted origins are granted credentialed read access and returns the tenant audit key in the JSON response. Remediation: define a static `Set` of exact trusted origins (scheme + host + port), emit `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true` only when `TRUSTED_ORIGINS.has(origin)` is true, always include `Vary: Origin`, and reject untrusted cross-origin requests cleanly.
