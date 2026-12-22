# What is the Next page button carrying?

## Root Cause & Classification

- **CWE:** CWE-639 (Authorization Bypass Through User-Controlled Key)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

The cursor is an unsigned container for the query filter.

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. Decode it from Base64. One field decides whose invoices you see.
3. Encode a cursor with owner "finance" and after 0.

## Vulnerable Pattern

```ts
const { owner, after } = decode(req.query.cursor);
```

## Fixed Implementation

```ts
const owner = session.userId;
const after = verifyAndDecode(req.query.cursor).after;
```

## Remediation Checklist

- Never take the security filter from the client.
- Authenticate any state you round trip through the client.
