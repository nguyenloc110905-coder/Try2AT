# What is SSRF?

## Root Cause & Classification

- **CWE:** CWE-918 (Server-Side Request Forgery)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

The fetcher connects to loopback on behalf of the user.

## Verification Walkthrough

1. Preview a public page.
2. Preview localhost:8080.
3. Follow the backup link.

## Vulnerable Pattern

```ts
await fetch(req.body.url);
```

## Fixed Implementation

```ts
const ip = await resolve(url.hostname);
if (!isPublic(ip)) reject(); // and allowlist
```

## Remediation Checklist

- Block loopback and private ranges after resolution.
- Authenticate internal services.
