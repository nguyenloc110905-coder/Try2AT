# Is blocking shell characters enough?

## Root Cause & Classification

- **CWE:** CWE-78 (OS Command Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

The term can be parsed as an option.

## Verification Walkthrough

1. Trigger the option error.
2. Use `--all-files`.

## Vulnerable Pattern

```ts
exec('logsearch ' + term + ' app.log');
```

## Fixed Implementation

```ts
execFile('logsearch', ['--', term, 'app.log']);
```

## Remediation Checklist

- Put "--" before user operands.
- Reject values starting with "-".
