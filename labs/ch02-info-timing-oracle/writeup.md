# Can response time talk?

## Root Cause & Classification

- **CWE:** CWE-208 (Observable Timing Discrepancy)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

An early-exit comparison leaks the length of the matching prefix.

## Verification Walkthrough

1. Compare the timing of different first digits.
2. Recover each position in turn (at most 60 attempts).

## Vulnerable Pattern

```ts
for (i…) if (guess[i] !== code[i]) return reject();
```

## Fixed Implementation

```ts
timingSafeEqual(Buffer.from(guess), Buffer.from(code)); // plus lockout
```

## Remediation Checklist

- Compare in constant time.
- Lock after a few failures.
