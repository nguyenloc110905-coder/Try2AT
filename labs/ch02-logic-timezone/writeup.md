# What day is it, and who says so?

## Root Cause & Classification

- **CWE:** CWE-807 (Reliance on Untrusted Inputs in a Security Decision)
- **OWASP Reference:** OWASP A06:2025 Insecure Design

The once-per-day rule keys on a date derived from a request header.

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. At one instant, different places on Earth are on different calendar dates.
3. Claim with offset -12, then with offset 14, then redeem.

## Vulnerable Pattern

```ts
const day = new Date(Date.now() + Number(req.headers['x-timezone-offset']) * 3600000);
```

## Fixed Implementation

```ts
const day = dateInZone(Date.now(), account.timeZone); // stored, rate limited to rare changes
```

## Remediation Checklist

- Keep the clock and the calendar on the server.
- Rate limit rewards by elapsed time, not by a label the caller controls.
