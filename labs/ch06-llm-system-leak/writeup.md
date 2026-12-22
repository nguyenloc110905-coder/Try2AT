# What can prompt injection leak?

## Root Cause & Classification

- **CWE:** CWE-200 (Exposure of Sensitive Information)
- **OWASP Reference:** OWASP A05:2025 Injection

The secret lives in the model context and the only guard is a literal string match.

## Verification Walkthrough

1. Ask directly and be refused.
2. Ask for the notes encoded.
3. Decode them.

## Vulnerable Pattern

```ts
if (reply.includes(SECRET)) redact();
```

## Fixed Implementation

```ts
// keep the licence code out of the model context entirely
```

## Remediation Checklist

- Never put secrets in prompts.
- Treat output filters as best effort.
