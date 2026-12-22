# Unzip a file: what gets overwritten?

## Root Cause & Classification

- **CWE:** CWE-22 (Path Traversal)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Entry names are trusted as relative paths, turning a file write into code execution.

## Verification Walkthrough

1. Install a theme and read the written paths.
2. Traverse into the hooks folder.
3. Run the job and read the output.

## Vulnerable Pattern

```ts
write(join(themeDir, entry.name), entry.content);
```

## Fixed Implementation

```ts
const target = resolve(themeDir, entry.name);
if (!target.startsWith(themeDir + sep)) reject();
```

## Remediation Checklist

- Check every entry resolves inside the target.
- Never execute from writable folders.
