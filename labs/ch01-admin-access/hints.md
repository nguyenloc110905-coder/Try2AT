## L0

Vertical access control ensures that standard customer accounts cannot access administrative routes, even if they know the URL path. Hiding a route from the navigation bar or listing it in `robots.txt` is not an access control boundary.

## L1

Check standard web discovery files at the root of the VoltTech storefront while signed in as `alice`.

## L2

What file do websites often use to ask search engines not to index sensitive directories? After finding that path, what happens when you visit it as a normal customer?

## L3

Technique: inspect `/robots.txt` for disallowed paths and test whether the server enforces an admin role check on that route. Reference: OWASP WSTG Testing Directory Traversal and Missing Function Level Access Control.

## L4

Sign in as `alice` / `alice123`, request `/robots.txt` to discover `Disallow: /admin-console`, then visit `/admin-console` (or `GET /api/admin-console`). Because the handler only checks authentication and omits `actor.role === 'admin'`, it renders the console and reveals your flag. Remediation: enforce explicit role checks in middleware on every administrative endpoint.
