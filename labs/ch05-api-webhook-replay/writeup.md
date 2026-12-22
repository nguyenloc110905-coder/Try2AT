# One message, two readings?

## Root Cause & Classification

- **CWE:** CWE-436 (Interpretation Conflict)
- **OWASP Reference:** OWASP A06:2025 Insecure Design

Signer and consumer disagree about duplicate keys.

## Verification Walkthrough

1. Sign a normal event.
2. Sign text with two `amount` keys.
3. Deliver it.

## Vulnerable Pattern

```ts
// signer: first key, consumer: JSON.parse (last key)
```

## Fixed Implementation

```ts
const event = strictParse(payload); // rejects duplicates, used by both sides
```

## Remediation Checklist

- Reject duplicate keys.
- Parse once and sign what you parsed.
