# Who is that cached answer for?

## Root Cause & Classification

- **CWE:** CWE-524 (Sensitive Information in a Shared Cache)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Answers computed with higher clearance are replayed to anyone whose wording reduces to the same key.

## Verification Walkthrough

1. Observe the cache key on your own questions.
2. Run the digest.
3. Ask with the same significant words.

## Vulnerable Pattern

```ts
const key = normalize(question);
```

## Fixed Implementation

```ts
const key = hash(user.clearance, user.tenant, normalize(question));
```

## Remediation Checklist

- Scope caches by permission.
- Do not cache restricted answers.
