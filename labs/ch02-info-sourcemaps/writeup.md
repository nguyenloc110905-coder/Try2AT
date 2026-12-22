# What do source maps tell strangers?

## Root Cause & Classification

- **CWE:** CWE-540 (Inclusion of Sensitive Information in Source Code)
- **OWASP Reference:** OWASP A02:2025 Security Misconfiguration

The source map republishes comments containing a support key.

## Verification Walkthrough

1. Follow the sourceMappingURL.
2. Read the internal source.
3. Call the route with the header.

## Vulnerable Pattern

```ts
build: {
  sourcemap: true;
}
```

## Fixed Implementation

```ts
build: {
  sourcemap: 'hidden';
} // upload maps to the error tracker only
```

## Remediation Checklist

- Keep maps private.
- Keep secrets out of source.
