# Can one odd property change how a command runs?

## Root Cause & Classification

- **CWE:** CWE-1321 (Prototype Pollution)
- **OWASP Reference:** OWASP A05:2025 Injection

An inherited `shell` option turns an argument into shell source.

## Verification Walkthrough

1. Read the launch description.
2. Pollute `shell` through the merge.
3. Name the report `$REPORT_TOKEN`.

## Vulnerable Pattern

```ts
spawn('render', [name], options);
```

## Fixed Implementation

```ts
spawn('render', [name], Object.assign(Object.create(null), { cwd, shell: false }));
```

## Remediation Checklist

- Set every security-relevant option explicitly.
- Block dangerous keys in merges.
