# You approved the tool, but did you approve the arguments?

## Root Cause & Classification

- **CWE:** CWE-863 (Incorrect Authorization)
- **OWASP Reference:** OWASP A06:2025 Insecure Design

The approval records only the tool name.

## Verification Walkthrough

1. Get approval for a tiny refund.
2. Execute with a different amount.

## Vulnerable Pattern

```ts
if (approval.tool === req.body.tool) run(req.body.args);
```

## Fixed Implementation

```ts
run(approval.args); // the stored, approved call
```

## Remediation Checklist

- Bind approvals to the exact arguments.
- Make approvals single use and short lived.
