# Can a vector image read your files?

## Root Cause & Classification

- **CWE:** CWE-611 (XML External Entity Reference)
- **OWASP Reference:** OWASP A05:2025 Injection

Image formats based on XML inherit XML features.

## Verification Walkthrough

1. Upload a drawing with a label.
2. Add a DOCTYPE with an external entity used in the label.

## Vulnerable Pattern

```ts
parseXml(svg, { resolveEntities: true });
```

## Fixed Implementation

```ts
parseXml(svg, { resolveEntities: false, forbidDtd: true });
```

## Remediation Checklist

- Forbid DTDs.
- Rasterise uploads in an isolated process.
