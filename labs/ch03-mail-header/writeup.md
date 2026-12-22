# Can a name send an extra email?

## Root Cause & Classification

- **CWE:** CWE-93 (CRLF Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

Only the CRLF pair is rejected while the mail writer treats LF as a line end.

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. Line endings are filtered, but not every kind of line ending.
3. Put a line feed followed by a Bcc header in your name.

## Vulnerable Pattern

```ts
if (name.includes('\r\n')) reject();
```

## Fixed Implementation

```ts
if (/[\x00-\x1f\x7f]/.test(name)) reject();
```

## Remediation Checklist

- Reject control characters.
- Never compose mail by string concatenation.
