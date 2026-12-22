# What does "Did you mean" reveal?

## Root Cause & Classification

- **CWE:** CWE-209 (Information Exposure Through an Error Message)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Suggestions rebuild the schema that disabling introspection was meant to hide.

## Verification Walkthrough

1. Misspell fields to collect suggestions.
2. Find the partner list and its reference.
3. Query the settlement.

## Vulnerable Pattern

```ts
didYouMean: true;
```

## Fixed Implementation

```ts
didYouMean: false; // and authorise partnerSettlement
```

## Remediation Checklist

- Disable suggestions in production.
- Do not rely on hidden names.
