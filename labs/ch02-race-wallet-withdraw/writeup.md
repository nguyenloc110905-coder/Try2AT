# Two devices withdraw at once: what is left?

## Root Cause & Classification

- **CWE:** CWE-367 (TOCTOU Race Condition)
- **OWASP Reference:** OWASP A06:2025 Insecure Design

Concurrent requests with different device ids each read the same balance.

## Verification Walkthrough

1. Withdraw in parallel and see the lock.
2. Vary `X-Device-Id` with `{{n}}`.
3. Claim the voucher.

## Vulnerable Pattern

```ts
lock(deviceId);
if (amount <= balance) {
  await pay();
  balance -= amount;
}
```

## Fixed Implementation

```ts
UPDATE accounts SET balance = balance - ? WHERE id = ? AND balance >= ?
```

## Remediation Checklist

- Make check and debit one atomic statement.
- Lock on the protected resource.
