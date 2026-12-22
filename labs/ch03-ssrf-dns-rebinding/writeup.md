# Can an address change after it was checked?

## Root Cause & Classification

- **CWE:** CWE-918 (Server-Side Request Forgery)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Check and use resolve independently.

## Verification Walkthrough

1. Observe two lookups in the log.
2. Alternate public and private answers.

## Vulnerable Pattern

```ts
if (isPublic(await lookup(host))) await fetch(url);
```

## Fixed Implementation

```ts
const ip = await lookup(host);
check(ip);
await connect(ip, { servername: host });
```

## Remediation Checklist

- Pin the resolved address for the connection.
