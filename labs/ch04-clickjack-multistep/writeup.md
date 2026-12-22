# How do you trick someone into two clicks?

## Root Cause & Classification

- **CWE:** CWE-1021 (Improper Restriction of Rendered UI Layers or Frames)
- **OWASP Reference:** OWASP A02:2025 Security Misconfiguration

A second click in a different place is not a defence: the framing page is told when to move the frame.

## Verification Walkthrough

1. Do the transfer on your own account and note both button positions.
2. Align the first button under the first click.
3. On the second load event, move the frame for the confirm button.

## Vulnerable Pattern

```ts
// confirmation page, still framable
```

## Fixed Implementation

```ts
res.set('content-security-policy', "frame-ancestors 'none'"); // on every step, plus password re-entry
```

## Remediation Checklist

- Deny framing on every step.
- Require the password for irreversible actions.
