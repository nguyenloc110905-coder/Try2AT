# Who is fooled by a misspelled header?

## Root Cause & Classification

- **CWE:** CWE-444 (Inconsistent Interpretation of HTTP Requests)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

A lenient edge and a strict origin disagree, and trust rides on a header the attacker can learn.

## Verification Walkthrough

1. Find a spelling the edge treats as chunked and the origin ignores.
2. Smuggle an unfinished search to read the role header.
3. Smuggle the admin request.

## Vulnerable Pattern

```ts
chunked = value.includes('chunked'); // edge\nchunked = value === 'chunked'; // origin
```

## Fixed Implementation

```ts
if (!VALID_TE.test(line)) reject(400); // identical parser on both tiers
```

## Remediation Checklist

- Reject malformed header lines.
- Authenticate the edge to the origin instead of sending a plain role header.
