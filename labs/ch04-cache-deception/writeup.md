# Can a private page slip into the cache?

## Root Cause & Classification

- **CWE:** CWE-524 (Use of Cache Containing Sensitive Information)
- **OWASP Reference:** OWASP A06:2025 Insecure Design

Cache rule and router disagree on normalisation.

## Verification Walkthrough

1. Confirm static responses are cached.
2. Encode a dot segment back to the account.
3. Have the member open it first.

## Vulnerable Pattern

```ts
if (rawPath.startsWith('/static/')) cache();
```

## Fixed Implementation

```ts
const path = normalize(rawPath); // used for both rule and routing
```

## Remediation Checklist

- Normalise identically.
- Mark private responses no-store and honour it.
