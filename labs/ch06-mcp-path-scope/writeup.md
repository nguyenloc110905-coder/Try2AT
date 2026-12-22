# Same prefix, same folder?

## Root Cause & Classification

- **CWE:** CWE-22 (Path Traversal)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

The scope test compares strings, not path segments.

## Verification Walkthrough

1. Search the log for hints of other folders.
2. Read through the sibling with the shared prefix.

## Vulnerable Pattern

```ts
path.startsWith(root);
```

## Fixed Implementation

```ts
path === root || path.startsWith(root + '/');
```

## Remediation Checklist

- Compare whole path segments.
- Give each workspace its own sandbox.
