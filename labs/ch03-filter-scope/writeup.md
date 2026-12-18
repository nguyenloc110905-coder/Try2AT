# Missing Role Authorization on Content Visibility Query Filter

## Root Cause & Classification

- **CWE:** CWE-862 (Missing Authorization) / CWE-285 (Improper Authorization)
- **OWASP Reference:** OWASP Top 10 A01:2021 — Broken Access Control / OWASP API5:2023 — Broken Function Level Authorization

PulseBlog's public feed endpoint `GET /api/posts` accepts a `visibility` query parameter validated against an allowlist (`published` or `internal_draft`). While the SQLite query is parameterized and properly tenant-scoped, the handler treats syntactic allowlist validation as sufficient and omits checking whether the caller holds an editor or administrator role before setting `published = 0`. Because the frontend `/archive` UI only requests `visibility=published`, developers assumed `internal_draft` remained unreachable, exposing embargoed drafts to unauthenticated or standard-reader callers.

## Verification Walkthrough

1. Open the Editorial Feed (`/archive`) in PulseBlog and observe the companion request `GET /api/posts?visibility=published`.
2. Send `GET /api/posts?visibility=internal_draft` as an unauthenticated visitor or standard reader (`reader` / `reader123`).
3. Confirm the server returns `HTTP 200` with unpublished editorial draft rows containing your dynamic tenant flag.

## Vulnerable Pattern

```ts
const ALLOWED_VISIBILITIES = new Set(['published', 'internal_draft']);

router.get('/api/posts', ctx.needTenant, (req, res) => {
  const { db, s } = req as LabReq;
  const rawVisibility =
    typeof req.query.visibility === 'string' ? req.query.visibility.trim() : 'published';
  if (!ALLOWED_VISIBILITIES.has(rawVisibility)) {
    return res.status(400).json({ error: 'Unsupported visibility filter.' });
  }

  // Missing role check before allowing internal_draft query scope
  const publishedFlag = rawVisibility === 'published' ? 1 : 0;
  const rows = db
    .prepare(
      'SELECT id, slug, title, body, published FROM posts WHERE tenant_id = ? AND published = ?',
    )
    .all(s.tenant, publishedFlag);
  return res.json({ visibility: rawVisibility, posts: rows });
});
```

## Fixed Implementation

```ts
router.get('/api/posts', ctx.needTenant, (req, res) => {
  const { db, s } = req as LabReq;
  const rawVisibility =
    typeof req.query.visibility === 'string' ? req.query.visibility.trim() : 'published';

  if (rawVisibility !== 'published' && rawVisibility !== 'internal_draft') {
    return res.status(400).json({ error: 'Unsupported visibility filter.' });
  }

  const actor = ctx.loadActor(db, s.actor);
  const isEditorOrAdmin = actor?.role === 'admin' || actor?.role === 'editor';
  if (rawVisibility === 'internal_draft' && !isEditorOrAdmin) {
    return res
      .status(403)
      .json({ error: 'Editor or administrator privileges required for draft posts.' });
  }

  const publishedFlag = rawVisibility === 'published' ? 1 : 0;
  const rows = db
    .prepare(
      'SELECT id, slug, title, body, published FROM posts WHERE tenant_id = ? AND published = ?',
    )
    .all(s.tenant, publishedFlag);
  return res.json({ visibility: rawVisibility, posts: rows });
});
```

## Remediation Checklist

- Authorize every non-public query filter, sort scope, or status parameter against the authenticated caller's server-side role rather than trusting input allowlists alone.
- Default public repository queries unconditionally to `published = 1` and place unpublished or draft queries in a separate admin-only repository method.
- Avoid coupling public syndication endpoints and internal editorial CMS APIs behind the same unauthenticated route handler.
- Add automated regression tests verifying that unauthenticated users and standard readers receive `403 Forbidden` for `visibility=internal_draft`.
