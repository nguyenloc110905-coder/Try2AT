# How do you ask when nothing is printed?

## Root Cause & Classification

- **CWE:** CWE-78 (OS Command Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

Input reaches a shell; a writable public folder turns blind execution into disclosure.

## Verification Walkthrough

1. Confirm injection through the ok flag.
2. Redirect the key into the public folder.
3. Download it.

## Vulnerable Pattern

```ts
exec('test -f backups/' + label + '.tar');
```

## Fixed Implementation

```ts
existsSync(join(BACKUPS, basename(label) + '.tar'));
```

## Remediation Checklist

- Use filesystem APIs instead of a shell.
