# What is stored XSS?

## Root Cause & Classification

- **CWE:** CWE-79 (Cross-site Scripting)
- **OWASP Reference:** OWASP A05:2025 Injection

The public template encodes both fields; the moderation template forgets the display name.

## Verification Walkthrough

1. Post a review whose name holds markup.
2. Ask the moderator to check the queue.
3. Read the key from the access log.

## Vulnerable Pattern

```ts
'<h3>' + review.name + '</h3>';
```

## Fixed Implementation

```ts
'<h3>' + escapeHtml(review.name) + '</h3>';
```

## Remediation Checklist

- Use a template engine that encodes by default.
- Review internal and admin templates as strictly as public ones.
