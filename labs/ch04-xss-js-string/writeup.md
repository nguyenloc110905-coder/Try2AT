# What if only half the quotes are escaped?

## Root Cause & Classification

- **CWE:** CWE-79 (Cross-site Scripting)
- **OWASP Reference:** OWASP A05:2025 Injection

Escaping adds a backslash before quotes without escaping backslashes first, so an attacker backslash neutralises the added one.

## Verification Walkthrough

1. Search a word with an apostrophe and read the script source.
2. Send a backslash followed by a quote to close the string.
3. Append a request to the exploit server and comment out the rest.

## Vulnerable Pattern

```ts
const to = q.replace(/'/g, "\\'");
```

## Fixed Implementation

```ts
const to = JSON.stringify(q).replace(/</g, '\\u003c');
```

## Remediation Checklist

- Serialize data with JSON.stringify and escape "<".
- Prefer data attributes over inline scripts.
