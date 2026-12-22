# Who is the "null" origin?

## Root Cause & Classification

- **CWE:** CWE-942 (Permissive Cross-domain Policy with Untrusted Domains)
- **OWASP Reference:** OWASP A02:2025 Security Misconfiguration

The null origin is not an identity: any site can create it with a sandboxed frame.

## Verification Walkthrough

1. Try `Origin: null`.
2. Run the request inside a sandboxed iframe.
3. Log the response.

## Vulnerable Pattern

```ts
if (origin === APP || origin === 'null') allow(origin);
```

## Fixed Implementation

```ts
if (origin === APP) allow(origin);
```

## Remediation Checklist

- Remove null from allowlists.
- Authenticate helpers with tokens, not origins.
