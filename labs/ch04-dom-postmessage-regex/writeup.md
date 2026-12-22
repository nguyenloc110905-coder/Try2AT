# What is the origin check's pattern missing?

## Root Cause & Classification

- **CWE:** CWE-346 (Origin Validation Error)
- **OWASP Reference:** OWASP A05:2025 Injection

The unanchored pattern accepts https://northwind.example.attacker.example.

## Verification Walkthrough

1. Read the pattern.
2. Move your page to a host beginning with `northwind.example.`.
3. Send a `goto` message with a javascript: address.

## Vulnerable Pattern

```ts
/^https:\/\/([a-z0-9-]+\.)?northwind\.example/.test(e.origin);
```

## Fixed Implementation

```ts
if (e.origin !== 'https://partner.northwind.example') return;
```

## Remediation Checklist

- Compare the origin for equality.
- Reject non-http(s) navigation targets.
