# How do you type a command without spaces?

## Root Cause & Classification

- **CWE:** CWE-78 (OS Command Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

Blocklists cannot enumerate shell syntax.

## Verification Walkthrough

1. Inject with `;` and list with `ls`.
2. Use `${IFS}` for spaces, quotes to split `cat`, and a glob for the name.

## Vulnerable Pattern

```ts
if (!/cat|flag| /.test(host)) exec('resolve ' + host);
```

## Fixed Implementation

```ts
if (/^[a-z0-9.-]{1,253}$/i.test(host)) execFile('resolve', [host]);
```

## Remediation Checklist

- Allowlist the value format.
- Do not invoke a shell.
