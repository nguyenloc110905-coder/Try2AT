# Should software believe its own logs?

## Root Cause & Classification

- **CWE:** CWE-117 (Improper Output Neutralization for Logs)
- **OWASP Reference:** OWASP A09:2025 Security Logging and Alerting Failures

An append only text log doubles as the source of truth for approvals.

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. The newline is removed, but the reader splits on another line separator too.
3. Put a carriage return in the reason followed by an APPROVED line for your request id.

## Vulnerable Pattern

```ts
log.push('REFUND_REQUEST reason=' + reason.replace(/\n/g, ' '));
```

## Fixed Implementation

```ts
approvals.insert({ refundId, managerId }); // log as JSON, never parse it back for decisions
```

## Remediation Checklist

- Do not make decisions from log text.
- Encode all control characters when logging.
