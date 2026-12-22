# Is unlisted the same as locked?

## Root Cause & Classification

- **CWE:** CWE-639 (Authorization Bypass Through User-Controlled Key)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Only the list resolver filters unpublished rows.

## Verification Walkthrough

1. List the articles.
2. Notice the missing id.
3. Fetch it with `article(id:)`.

## Vulnerable Pattern

```ts
article: ({ id }) => db.articles.find(id);
```

## Fixed Implementation

```ts
article: ({ id }) => db.articles.findPublished(id);
```

## Remediation Checklist

- Authorise in every resolver.
