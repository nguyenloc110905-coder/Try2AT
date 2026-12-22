# What can one spreadsheet cell do on its own?

## Root Cause & Classification

- **CWE:** CWE-1236 (Improper Neutralization of Formula Elements in a CSV File)
- **OWASP Reference:** OWASP A05:2025 Injection

User text is exported into cells that the spreadsheet evaluates.

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. Only one of the formula prefixes is removed. A formula can fetch a URL built from another cell.
3. Use a name starting with + that calls WEBSERVICE on the collector with B2 appended.

## Vulnerable Pattern

```ts
value.replace(/^=+/, '');
```

## Fixed Implementation

```ts
/^[=+\-@\t\r]/.test(value) ? "'" + value : value;
```

## Remediation Checklist

- Neutralise every formula prefix at export time.
- Keep secrets out of sheets that contain user text.
