# How do you pass for an insider?

## Root Cause & Classification

- **CWE:** CWE-444 (Inconsistent Interpretation of HTTP Requests)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Smuggled requests bypass whatever the front-end adds or checks.

## Verification Walkthrough

1. See the refusal.
2. Cover only the chunk size line with Content-Length.
3. Send a follow-up and read its response.

## Vulnerable Pattern

```ts
allow = !req.headers['x-forwarded-for'];
```

## Fixed Implementation

```ts
allow = session.isAdmin; // and one framing rule end to end
```

## Remediation Checklist

- Do not infer trust from missing headers.
- Agree on framing.
