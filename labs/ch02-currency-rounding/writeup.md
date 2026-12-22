# Who gets the half cent?

## Root Cause & Classification

- **CWE:** CWE-682 (Incorrect Calculation)
- **OWASP Reference:** OWASP A06:2025 Insecure Design

Converting 120 VND yields a whole cent worth 240 VND.

## Verification Walkthrough

1. Exchange both ways and watch the totals.
2. Find the 120 VND threshold.
3. Repeat until you can buy the pass.

## Vulnerable Pattern

```ts
const cents = Math.round(vnd / 240);
```

## Fixed Implementation

```ts
const cents = Math.floor(vnd / 240);
if (cents < MIN) reject();
```

## Remediation Checklist

- Round in the house favour.
- Set minimum amounts and watch for cycles.
