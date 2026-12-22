# What did the editor leave behind?

## Root Cause & Classification

- **CWE:** CWE-530 (Exposure of Backup File)
- **OWASP Reference:** OWASP A02:2025 Security Misconfiguration

A backup copy is treated as a static asset.

## Verification Walkthrough

1. Learn the config file name from the status.
2. Request a backup of it.
3. Use the token.

## Vulnerable Pattern

```ts
app.use('/files', express.static(projectDir));
```

## Fixed Implementation

```ts
app.use('/files', express.static(publicDir, { dotfiles: 'deny' }));
```

## Remediation Checklist

- Serve only a dedicated public folder.
- Rotate exposed tokens.
