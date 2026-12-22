# Can a nonce-based CSP still be beaten?

## Root Cause & Classification

- **CWE:** CWE-79 (Cross-site Scripting)
- **OWASP Reference:** OWASP A05:2025 Injection

The nonce protects which tags run, but the trusted tag loads a relative URL and the injected base element redirects it to an attacker host.

## Verification Walkthrough

1. Read the policy and the trusted script tag on the profile.
2. Host JavaScript on the exploit server.
3. Save a `base` element pointing there and wait for the moderator.

## Vulnerable Pattern

```ts
script-src 'nonce-…'   // no base-uri
<script nonce="…" src="static/app.js"></script>
```

## Fixed Implementation

```ts
script-src 'nonce-…'; base-uri 'none'; object-src 'none'
<script nonce="…" src="/static/app.js"></script>
```

## Remediation Checklist

- Set base-uri 'none'.
- Use root-relative or absolute script URLs.
- Sanitize rich text with an allowlist.
