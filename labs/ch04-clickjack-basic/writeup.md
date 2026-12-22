# What is clickjacking?

## Root Cause & Classification

- **CWE:** CWE-1021 (Improper Restriction of Rendered UI Layers or Frames)
- **OWASP Reference:** OWASP A02:2025 Security Misconfiguration

The action needs one click and the page accepts being framed, so a transparent frame turns a decoy click into a delete.

## Verification Walkthrough

1. Note the button position on your own card page.
2. Frame it transparently, offset so the button covers the click point.
3. Deliver and check the objective.

## Vulnerable Pattern

```ts
res.send(cardPage); // no framing policy
```

## Fixed Implementation

```ts
res.set('content-security-policy', "frame-ancestors 'none'").send(cardPage);
```

## Remediation Checklist

- Send frame-ancestors 'none' (and X-Frame-Options: DENY).
- Confirm destructive actions.
