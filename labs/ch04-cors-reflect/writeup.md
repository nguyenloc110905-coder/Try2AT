# Why would a server echo your Origin?

## Root Cause & Classification

- **CWE:** CWE-942 (Permissive Cross-domain Policy with Untrusted Domains)
- **OWASP Reference:** OWASP A02:2025 Security Misconfiguration

Reflecting the Origin is the same as trusting every site.

## Verification Walkthrough

1. Send an Origin header and read the response headers.
2. Fetch with `credentials: "include"` from your page.
3. Log the body.

## Vulnerable Pattern

```ts
res.set('access-control-allow-origin', req.headers.origin);
```

## Fixed Implementation

```ts
if (ALLOWED.has(req.headers.origin)) res.set('access-control-allow-origin', req.headers.origin);
```

## Remediation Checklist

- Allowlist exact origins.
- Do not combine wildcard behaviour with credentials.
