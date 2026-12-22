# How random is that random number?

## Root Cause & Classification

- **CWE:** CWE-338 (Cryptographically Weak PRNG)
- **OWASP Reference:** OWASP A04:2025 Cryptographic Failures

Two outputs determine all future ones.

## Verification Walkthrough

1. Request two codes.
2. Solve for the increment.
3. Predict the director code.

## Vulnerable Pattern

```ts
seed = (a * seed + c) % m;
```

## Fixed Implementation

```ts
const code = randomInt(1_000_000);
```

## Remediation Checklist

- Use a CSPRNG.
- Expire and limit codes.
