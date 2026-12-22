# Can clean HTML overwrite JavaScript variables?

## Root Cause & Classification

- **CWE:** CWE-79 (DOM Clobbering)
- **OWASP Reference:** OWASP A05:2025 Injection

Allowing id and name lets markup stand in for a JavaScript object that the page script trusts.

## Verification Walkthrough

1. See that `id` and `name` survive sanitising.
2. Post two anchors with `id=siteConfig`, the second `name=stats`.
3. Host the script on the exploit server and wait.

## Vulnerable Pattern

```ts
var cfg = window.siteConfig || defaults;
```

## Fixed Implementation

```ts
const cfg = Object.freeze({ stats: '/static/stats.js' }); // and strip id/name from user HTML
```

## Remediation Checklist

- Declare configuration with const in script scope.
- Remove id and name from user markup.
- Add a script-src policy.
