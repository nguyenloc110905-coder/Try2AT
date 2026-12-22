# Who really sent this message?

## Root Cause & Classification

- **CWE:** CWE-20 (Improper Input Validation)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Authorisation is read from client data.

## Verification Walkthrough

1. Read the history frames.
2. Add `role` to your own frame.

## Vulnerable Pattern

```ts
const role = frame.role ?? session.role;
```

## Fixed Implementation

```ts
const role = session.role;
```

## Remediation Checklist

- Bind identity at the handshake.
