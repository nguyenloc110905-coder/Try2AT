# Path Traversal in Virtual Brochure Viewer

## Root Cause & Classification

- **CWE:** CWE-22 (Improper Limitation of a Pathname to a Restricted Directory — Path Traversal)
- **OWASP Reference:** OWASP Top 10 A01:2021 — Broken Access Control / OWASP WSTG-ATHZ-01

PageTurn Books serves public catalog text files from `/public` inside an isolated per-tenant virtual filesystem (`TenantFileStore`). While the HTML preview handler (`/brochures`) correctly calls `vfs.readContained('/public', selectedName)`, the raw API endpoint `GET /api/brochure` calls `vfs.readNormalized('/public', rawName)`. Path normalization resolves `..` parent segments without verifying that the canonicalized target path still begins with the `/public/` prefix, letting a caller traverse out of `/public` into `/home/demo/secret.txt`.

## Verification Walkthrough

1. Open `/brochures` in PageTurn Books and observe links requesting `GET /api/brochure?name=catalog.txt`.
2. Send `GET /api/brochure?name=../home/demo/secret.txt` (or supply `/home/demo/secret.txt` directly) to test whether parent segment traversal escapes `/public`.
3. Confirm the endpoint responds with `HTTP 200` and returns the contents of `/home/demo/secret.txt` containing your dynamic tenant flag (`verification_token`).

## Vulnerable Pattern

```ts
router.get('/api/brochure', ctx.needTenant, (req, res) => {
  const { s } = req as LabReq;
  const rawName = typeof req.query.name === 'string' ? req.query.name : '';
  if (!rawName.trim()) {
    return res.status(400).json({ error: 'Missing required "name" query parameter.' });
  }

  const vfs = getStore(s.tenant);
  // Normalizes '..' segments but does not assert containment inside '/public'
  const result = vfs.readNormalized('/public', rawName);
  if (!result.ok || result.content === undefined) {
    return res.status(result.status).json({ error: result.error ?? 'Brochure not found.' });
  }
  return res.type('text/plain; charset=utf-8').send(result.content);
});
```

## Fixed Implementation

```ts
const SAFE_BROCHURE_NAME = /^[a-z0-9._-]+$/i;

router.get('/api/brochure', ctx.needTenant, (req, res) => {
  const { s } = req as LabReq;
  const rawName = typeof req.query.name === 'string' ? req.query.name.trim() : '';
  if (!rawName || !SAFE_BROCHURE_NAME.test(rawName) || rawName.includes('..')) {
    return res.status(400).json({ error: 'Invalid brochure filename.' });
  }

  const vfs = getStore(s.tenant);
  // Enforces strict canonical prefix containment within '/public'
  const result = vfs.readContained('/public', rawName);
  if (!result.ok || result.content === undefined) {
    return res.status(404).json({ error: 'Brochure not found.' });
  }
  return res.type('text/plain; charset=utf-8').send(result.content);
});
```

## Remediation Checklist

- Replace path-normalization helpers with strict containment checks (`path.resolve` followed by `resolved.startsWith(baseDir + '/')` or `vfs.readContained`) on every file-read endpoint.
- Reject relative path separators (`/`, `\`) and `..` segments at input validation time when only flat filenames are expected.
- Map public downloads through opaque document IDs or a server-side allowlist of known files rather than accepting filesystem paths from query strings.
- Store sensitive credentials and application secrets outside document-serving trees and verify traversal payloads (`../`, `%2e%2e%2f`) return `400` or `403` in automated tests.
