# Does an idempotency key stop a swapped order?

## Root Cause & Classification

- **CWE:** CWE-837 (Improper Enforcement of a Single, Unique Action)
- **OWASP Reference:** OWASP A06:2025 Insecure Design

A replayed key with the same body is accepted for any order.

## Verification Walkthrough

1. Pay the sticker with a key.
2. Replay key and body on the workstation order.
3. Fulfil it with the returned receipt.

## Vulnerable Pattern

```ts
if (cache.get(key)?.body === body) return markPaid(order);
```

## Fixed Implementation

```ts
const fingerprint = hash(method + path + body);
if (cache.get(key)?.fingerprint !== fingerprint) reject();
```

## Remediation Checklist

- Fingerprint the whole request.
- Never change state on a replay.
