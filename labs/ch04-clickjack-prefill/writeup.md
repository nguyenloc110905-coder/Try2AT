# Fill the box first, who presses the button?

## Root Cause & Classification

- **CWE:** CWE-1021 (Improper Restriction of Rendered UI Layers or Frames)
- **OWASP Reference:** OWASP A02:2025 Security Misconfiguration

A link can preset the value and a single framed click commits it.

## Verification Walkthrough

1. Load `/site/security?email=x@y` and see the field.
2. Frame that URL and align the button.
3. Deliver and check.

## Vulnerable Pattern

```ts
value = '${req.query.email}';
```

## Fixed Implementation

```ts
value = '${currentRecoveryEmail}'; // plus frame-ancestors 'none' and re-authentication
```

## Remediation Checklist

- Do not prefill sensitive values from the URL.
- Deny framing.
- Re-authenticate for recovery changes.
