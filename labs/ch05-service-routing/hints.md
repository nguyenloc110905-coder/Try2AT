## L0

Server-Side Request Forgery (SSRF) occurs when an application accepts a user-supplied URL and issues a server-side fetch without restricting the destination scheme, host allowlist, or resolved network range. Checking only that a string parses as a valid URL does not prevent callers from targeting internal service hostnames.

## L1

Open the **Feed Preview** page (`/feed-preview`) in PageTurn Books and sign in as `alice`. Observe how the Partner Feed Previewer submits a `url` parameter to `POST /api/feed/fetch` to retrieve publisher release catalogs such as `https://feeds.pageturn.example/new-releases.json`.

## L2

Inspect how `POST /api/feed/fetch` validates and routes the requested feed URL. Does the backend enforce an explicit allowlist of approved partner HTTPS hostnames, or does it dispatch any syntactically valid URL across the internal virtual service network?

## L3

Review OWASP A10:2021 (Server-Side Request Forgery) and OWASP API7:2023 (Server Side Request Forgery). Notice that parsing with `new URL()` alone permits non-HTTPS schemes and internal private-mesh hostnames (such as `.local` status services) instead of pinning requests exclusively to approved public partner domains.

## L4

PageTurn Books' `POST /api/feed/fetch` endpoint checks URL syntax with `new URL(url)` without enforcing a scheme (`https:`) or hostname allowlist before routing to virtual services. Submitting `http://internal.status.local/audit-token` to `POST /api/feed/fetch` as `alice` reaches the private-mesh status service (`pageturn-internal-status`) and returns your tenant `auditToken` flag. Remediation: validate outbound URLs against a strict allowlist of HTTPS schemes and exact approved partner hostnames (`feeds.pageturn.example`), resolve DNS once and block loopback/link-local/private IP ranges and `.local` suffixes, disable automatic redirects, and require service-level authentication on internal status endpoints.
