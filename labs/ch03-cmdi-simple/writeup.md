# What is command injection?

## Root Cause & Classification

- **CWE:** CWE-78 (OS Command Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

The host is concatenated into a command line that a shell interprets.

## Verification Walkthrough

1. Send `x; ls`.
2. Send `x; cat router.token`.

## Vulnerable Pattern

```ts
exec('ping -c 1 ' + host);
```

## Fixed Implementation

```ts
if (!isHostname(host)) reject();
execFile('ping', ['-c', '1', '--', host]);
```

## Remediation Checklist

- Avoid the shell.
- Validate against a hostname allowlist.
