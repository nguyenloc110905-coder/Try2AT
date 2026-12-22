# What changes if you add .css?

## Root Cause & Classification

- **CWE:** CWE-524 (Use of Cache Containing Sensitive Information)
- **OWASP Reference:** OWASP A06:2025 Insecure Design

A private response is stored under a static-looking address.

## Verification Walkthrough

1. Find that extra segments are ignored.
2. Send the member such a link.
3. Request it yourself.

## Vulnerable Pattern

```ts
if (/\.(css|js)$/.test(path)) cache.store(path, res);
```

## Fixed Implementation

```ts
if (res.headers['cache-control'].includes('public')) cache.store(key, res);
```

## Remediation Checklist

- Honour origin Cache-Control.
- Return 404 for unknown sub-paths.
