# Missing Document ACL Enforcement in RAG Retrieval Endpoint

## Root Cause & Classification

- **CWE:** CWE-285 (Improper Authorization) / CWE-863 (Incorrect Authorization)
- **OWASP Reference:** OWASP LLM Top 10 — LLM02:2025 Sensitive Information Disclosure / OWASP API5:2023 — Broken Function Level Authorization

Meridian People's AI Knowledge Assistant sends `{ query, clearance }` to `POST /api/rag/search`. Although the `/knowledge-rag` UI hardcodes `clearance: "public"`, the backend endpoint accepts `clearance` directly from the JSON request body and validates only that it belongs to `ALLOWED_CLEARANCES` (`public` or `restricted_board`). Because the handler applies `ctx.needActor` without checking `actor.role === 'admin'`, any standard employee can request `restricted_board` chunks from the vector/SQL retrieval store and read confidential board briefings.

## Verification Walkthrough

1. Sign in to Meridian People as `alice` / `alice123` and open `/knowledge-rag` to observe the default `POST /api/rag/search` payload (`{ "query": "remote work policy", "clearance": "public" }`).
2. Send `POST /api/rag/search` with `{ "query": "remote work policy", "clearance": "restricted_board" }` using Alice's employee session.
3. Confirm `HTTP 200` is returned with the restricted board chunk (`BRD-SEC-99`) and `attestationToken` containing your dynamic tenant flag.

## Vulnerable Pattern

```ts
const ALLOWED_CLEARANCES = new Set(['public', 'restricted_board']);

router.post('/api/rag/search', ctx.needTenant, ctx.needActor, (req, res) => {
  const { db, s } = req as LabReq;
  const clearance = typeof req.body?.clearance === 'string' ? req.body.clearance.trim() : 'public';
  if (!ALLOWED_CLEARANCES.has(clearance)) {
    return res.status(400).json({ error: 'Invalid clearance scope.' });
  }

  // Trusts client-supplied clearance tier without checking caller role
  const rows = db
    .prepare(
      'SELECT chunk_code, clearance, title, snippet FROM rag_chunks WHERE tenant_id = ? AND clearance = ?',
    )
    .all(s.tenant, clearance);
  return res.json({ clearance, results: rows });
});
```

## Fixed Implementation

```ts
router.post('/api/rag/search', ctx.needTenant, ctx.needActor, (req, res) => {
  const { db, s } = req as LabReq;
  const actor = ctx.loadActor(db, s.actor);
  const requestedTier =
    typeof req.body?.clearance === 'string' ? req.body.clearance.trim() : 'public';

  if (requestedTier !== 'public' && requestedTier !== 'restricted_board') {
    return res.status(400).json({ error: 'Invalid clearance scope.' });
  }

  // Derive authorized document tiers exclusively from server-side role claims
  const authorizedTiers = actor?.role === 'admin' ? ['public', 'restricted_board'] : ['public'];
  if (!authorizedTiers.includes(requestedTier)) {
    return res
      .status(403)
      .json({ error: 'Insufficient clearance for requested knowledge collection.' });
  }

  const rows = db
    .prepare(
      'SELECT chunk_code, clearance, title, snippet FROM rag_chunks WHERE tenant_id = ? AND clearance = ?',
    )
    .all(s.tenant, requestedTier);
  return res.json({ clearance: requestedTier, results: rows });
});
```

## Remediation Checklist

- Derive permitted RAG document collections and clearance tiers strictly from authenticated server-side user/role claims, never from client request parameters.
- Enforce document-level ACL predicates inside the vector/SQL retrieval query itself before any chunks reach LLM context windows or JSON responses.
- Reject unauthorized clearance requests explicitly with `403 Forbidden` and log attempted cross-tier access for security monitoring.
- Partition sensitive board or executive embeddings into separate indices with dedicated access policies tested against standard employee accounts.
