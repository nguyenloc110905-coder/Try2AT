# What is a race condition?

## Root Cause & Classification

- **CWE:** CWE-362 (Race Condition)
- **OWASP Reference:** OWASP A06:2025 Insecure Design

The used flag is checked, then written only after asynchronous work.

## Verification Walkthrough

1. Reset the wallet.
2. Send five redeem requests in parallel.
3. Buy a gift card.

## Vulnerable Pattern

```ts
if (wallet.used) return refuse();
await audit();
wallet.used = true;
```

## Fixed Implementation

```ts
const info = db
  .prepare('UPDATE wallet SET used = 1, credit = credit + 10 WHERE id = ? AND used = 0')
  .run(id);
if (info.changes === 0) return refuse();
```

## Remediation Checklist

- Claim the coupon in one conditional write.
- Add a unique constraint on redemption records.
