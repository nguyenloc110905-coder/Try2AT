# Approved, then edited: who checks again?

## Root Cause & Classification

- **CWE:** CWE-367 (Time-of-check Time-of-use)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Authorisation is checked at creation while the target stays writable.

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. The edit path was written for renaming, but it writes whatever job fields you send.
3. Queue a sales export, PATCH its report to payroll, run it.

## Vulnerable Pattern

```ts
Object.assign(job, req.body);
```

## Fixed Implementation

```ts
job.label = req.body.label; // and authorize(user, job.report) again inside run()
```

## Remediation Checklist

- Authorise at the moment of use.
- Accept an explicit list of editable fields.
