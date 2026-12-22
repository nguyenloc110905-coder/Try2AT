# Whose authority does the tool use?

## Root Cause & Classification

- **CWE:** CWE-441 (Unintended Proxy or Intermediary)
- **OWASP Reference:** OWASP LLM06:2025 Excessive Agency

Deferred work loses the identity of the requester (confused deputy).

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. One tool checks your rights when you ask. Another queues work that a service account performs.
3. Schedule a digest of board-minutes, then fetch the result.

## Vulnerable Pattern

```ts
queue.push({ docId });
```

## Fixed Implementation

```ts
authorize(caller, docId);
queue.push({ docId, onBehalfOf: caller.id });
```

## Remediation Checklist

- Carry the principal through every hop.
- Authorise again when the work runs.
