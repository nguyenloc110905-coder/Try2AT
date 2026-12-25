# How do you ask when nothing is printed?

## Root Cause & Classification

- **CWE:** CWE-78 (OS Command Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

Input reaches a shell; unrestricted outbound requests turn blind execution into disclosure.

## Verification Walkthrough

1. Read your Echo address.
2. Append a command that calls that address, and confirm the ping arrives.
3. Put the key file into the request with command substitution and read it from Echo.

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
- Block outbound traffic from workers that never need it.
