# Can two different names be the same name?

## Root Cause & Classification

- **CWE:** CWE-178 (Improper Handling of Case Sensitivity)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

Uniqueness and account lookup use different canonical forms.

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. One path folds compatibility characters such as full width letters, the other does not.
3. Register a username written with a full width letter, sign in with it, change the password, then sign in as admin.

## Vulnerable Pattern

```ts
users.find((u) => nfkc(u.name) === nfkc(session.name));
```

## Fixed Implementation

```ts
users.byId(session.userId); // and reject names whose canonical form already exists
```

## Remediation Checklist

- Canonicalise identifiers in one place.
- Bind sessions to ids, not names.
