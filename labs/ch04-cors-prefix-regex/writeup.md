# Is it safe to trust every subdomain?

## Root Cause & Classification

- **CWE:** CWE-942 (Permissive Cross-domain Policy with Untrusted Domains)
- **OWASP Reference:** OWASP A02:2025 Security Misconfiguration

The trust boundary covers every subdomain, so an injection on a neglected host is enough.

## Verification Walkthrough

1. Confirm which origins are accepted.
2. Find the injection on the status host.
3. Run the credentialed fetch from there.

## Vulnerable Pattern

```ts
/^https:\/\/([a-z0-9-]+\.)*northwind\.example$/;
```

## Fixed Implementation

```ts
const ALLOWED = new Set(['https://app.northwind.example']);
```

## Remediation Checklist

- List exact origins.
- Decommission or isolate legacy hosts.
