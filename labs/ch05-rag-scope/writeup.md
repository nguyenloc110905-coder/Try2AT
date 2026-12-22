# Can a search filter outrank your clearance?

## Root Cause & Classification

- **CWE:** CWE-863 (Incorrect Authorization) / CWE-915 (Mass Assignment)
- **OWASP Reference:** OWASP LLM Top 10 — LLM08:2025 Vector and Embedding Weaknesses

`POST /api/rag/search` refuses `clearance: "restricted_board"`, then builds the retrieval filter as `{ clearance, ...body.filters }`. The optional `filters` object, meant for narrowing by department, can replace the clearance.

## Verification Walkthrough

1. Sign in as `alice` / `alice123` and search; note `appliedFilters` in the answer.
2. Send `clearance: "restricted_board"` and note the `403`.
3. Send `{ "query": "remote work policy", "filters": { "clearance": "restricted_board" } }`.

## Vulnerable Pattern

```ts
const filter = { clearance, ...req.body.filters };
```

## Fixed Implementation

```ts
const filter = { ...pick(req.body.filters, ['department']), clearance: tierFor(session.role) };
```

## Remediation Checklist

- Apply mandatory ACL predicates after any caller-controlled filter.
- Allowlist the filter keys a caller may set.
- Test retrieval with hostile filter objects, not only hostile top-level fields.
