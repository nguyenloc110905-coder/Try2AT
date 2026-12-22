# Where does a trusted address redirect?

## Root Cause & Classification

- **CWE:** CWE-918 (Server-Side Request Forgery)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

The allowlist covers the first URL only.

## Verification Walkthrough

1. Fetch a missing partner page.
2. Use `/r?to=`.

## Vulnerable Pattern

```ts
fetch(url, { redirect: 'follow' });
```

## Fixed Implementation

```ts
fetch(url, { redirect: 'error' });
```

## Remediation Checklist

- Do not follow redirects, or validate each hop.
