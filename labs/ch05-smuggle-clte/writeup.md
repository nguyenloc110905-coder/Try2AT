# What is request smuggling?

## Root Cause & Classification

- **CWE:** CWE-444 (Inconsistent Interpretation of HTTP Requests)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Bytes after the chunk terminator stay on the connection and absorb the next user’s request.

## Verification Walkthrough

1. Disagree on framing with both headers.
2. Smuggle a comment with a length larger than its body.
3. Let the victim browse and read the comment.

## Vulnerable Pattern

```ts
front: length = contentLength;
back: chunked = te === 'chunked';
```

## Fixed Implementation

```ts
if (hasContentLength && hasTransferEncoding) reject(400);
```

## Remediation Checklist

- Reject requests carrying both headers.
- Normalise at the edge.
