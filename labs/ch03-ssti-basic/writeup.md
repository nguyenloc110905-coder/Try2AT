# What is template injection?

## Root Cause & Classification

- **CWE:** CWE-1336 (Improper Neutralization in a Template Engine)
- **OWASP Reference:** OWASP A05:2025 Injection

The greeting is concatenated into the template source and rendered with server settings in scope.

## Verification Walkthrough

1. Send `{{ this }}`.
2. Send `{{ settings }}`.
3. Send `{{ settings.signingKey }}`.

## Vulnerable Pattern

```ts
render(greeting + footer, { customer, settings });
```

## Fixed Implementation

```ts
render('{{ greeting }}' + footer, { greeting, shop: publicShop });
```

## Remediation Checklist

- Keep template source static.
- Give templates only the fields they need.
