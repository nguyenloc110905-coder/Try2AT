# How risky is a custom error page?

## Root Cause & Classification

- **CWE:** CWE-1336 (Server-Side Template Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

A blocklist on source text cannot stop computed property names.

## Verification Walkthrough

1. List the scope.
2. Build the property name from parts.

## Vulnerable Pattern

```ts
if (/secrets/.test(tpl)) reject();
render(tpl, { shop });
```

## Fixed Implementation

```ts
render(tpl, { shop: { name: shop.name } });
```

## Remediation Checklist

- Give templates only what they need.
