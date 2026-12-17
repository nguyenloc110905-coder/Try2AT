# Chapter 3 — Data Access, Query Safety & Server-Side Boundaries

This study guide covers defensive patterns for database access, query parameter safety, allowlisted filtering, strict input schema validation, least-privilege data exposure, and server-side resource boundaries. It is written as an engineering reference without disclosing specific lab walkthroughs.

---

## 1. Parameterized Queries & Structural Separation

Injection vulnerabilities occur whenever untrusted data is concatenated into an interpreted grammar—SQL statements, NoSQL operators, shell commands, template expressions, or XML parsers—allowing input to alter execution structure.

### Non-Negotiable Query Rules

- **Always Bind Values with Placeholders:** Pass every user-supplied value through parameterized placeholders (`?`, `$1`, `:param`) supported natively by the database driver. Never interpolate strings or template literals into SQL clauses:

```ts
// Safe: structure is fixed; values are bound by the driver
const rows = db
  .prepare(
    `SELECT id, slug, title, summary, category, author_name, created_at
     FROM posts
     WHERE tenant_id = ? AND published = 1 AND category = ?
     ORDER BY created_at DESC`,
  )
  .all(tenantId, category);
```

- **Strict Allowlists for Non-Bindable SQL Identifiers:** Database drivers cannot parameterize table names, column names, or sort directions (`ASC`/`DESC`). Map client-supplied sort keys or filter modes through an explicit static `Record` or `Map` to trusted constant SQL fragments, rejecting any unknown key with `400 Bad Request`:

```ts
const SORT_COLUMNS: Record<string, string> = {
  newest: 'created_at DESC',
  title: 'title ASC',
};
const orderClause = SORT_COLUMNS[requestedSort];
if (!orderClause) {
  return res.status(400).json({ error: 'Invalid sort option' });
}
```

- **Avoid Dynamic Raw Expressions in ORMs:** Audit any usage of `.raw()`, `$queryRawUnsafe`, `whereRaw`, or string-built `LIKE` / `IN` clauses with the same scrutiny as hand-written SQL.

---

## 2. Repository Query Binding & Mandatory Scope Predicates

Even when every SQL query is properly parameterized, **scope bugs** occur when a query omits a required authorization or tenant predicate—exposing unpublished records, soft-deleted rows, archived drafts, or records belonging to another user or tenant.

### Defense-in-Depth Repository Design

- **Make Tenant & Visibility Scope Required Parameters:** Encapsulate data access in typed repository methods that always bind `tenant_id` (and `actor_id` or `published = 1` for public queries) inside the repository itself rather than expecting every route handler to assemble SQL predicates manually.
- **Separate Public Read Repositories from Editorial/Admin Repositories:** Avoid sharing a single `listPosts({ visibility })` helper across both unauthenticated public endpoints and privileged editorial consoles. Split the contract explicitly:
  - `listPublishedPosts(tenantId, filters)` — hardcodes `AND published = 1` in SQL.
  - `listEditorialDrafts(tenantId, adminActor)` — requires a verified privileged actor context before querying `published = 0`.
- **Default to Restrictive Scope on Missing or Ambiguous Input:** Whenever an optional filter parameter is omitted, empty, or unexpected, fail closed (return `400` or enforce the strictest public scope)—never fall back to returning unfiltered rows (`all`).

---

## 3. Allowlisted Filter Predicates & Query Authorization

Modern JSON APIs commonly expose rich query parameters (`visibility`, `status`, `include`, `fields`, `ownerId`, `expand`) to power frontend filters and dashboards. Treating query parameters as harmless UI state is a frequent source of Broken Function Level Authorization and Excessive Data Exposure.

### Securing API Query Parameters

1. **Authorize Every Filter Value, Not Just the Route:** A caller allowed to hit `GET /api/posts` with `visibility=published` is **not** automatically authorized to pass `visibility=internal_draft`, `status=archived`, or `include=auditNotes`. Verify the caller's role or permission explicitly before unlocking privileged filter states:

```ts
if (visibility === 'internal_draft' && actor?.role !== 'admin') {
  return res.status(403).json({ error: 'Editorial privileges required' });
}
```

2. **Reject Unknown Parameters & Operator Injection:** Parse query parameters and JSON filters through strict schemas so nested objects (`{ "$ne": null }`), array coercion (`?visibility=published&visibility=internal_draft`), or unexpected fields cannot slip past string equality checks.
3. **Avoid Returning Raw Database Rows (`SELECT *`):** Explicitly project only the public columns required by the response DTO. Internal metadata (`secret_kind`, `password_hash`, `mfa_code`, `internal_note`, `review_token`) should never be serialized into public API responses.

---

## 4. Strict Input Schema Validation

Input validation complements—never replaces—parameterized queries and authorization checks. Validating structure, types, and bounds at the HTTP boundary stops malformed requests before they reach business logic or storage.

### Validation Standards

- **Validate Type, Shape, Length, and Character Set:** Use a schema validator (such as Zod) at every route boundary to coerce and validate query strings, path parameters, headers, and JSON bodies.
  - Verify `typeof req.query.visibility === 'string'` so Express array/object query parsing (`?visibility[]=...`) cannot cause unexpected truthy behavior.
  - Bound string lengths, pagination limits (`limit <= 100`), numeric ranges, and enum values explicitly.
- **Canonicalize Paths & File Identifiers Before Checking Boundaries:** Whenever handling file downloads, attachments, or static assets, resolve canonical paths (`path.resolve`) and verify the resolved target remains strictly inside the intended base directory—or better, map opaque database IDs to server-controlled storage keys instead of accepting client filenames.
- **Prevent Server-Side Request Forgery (SSRF) on Outbound Fetches:** If a server feature fetches external URLs (webhooks, link previews, imports), enforce an explicit `https://` scheme allowlist, resolve DNS before connecting, block loopback (`127.0.0.0/8`, `::1`), link-local (`169.254.0.0/16`), and private RFC 1918 ranges, and disable unvalidated HTTP redirects.

---

## 5. Least-Privilege Data Access & Boundary Isolation

Assume that any single layer can experience a coding error; design storage and runtime boundaries so a bug in one handler cannot cascade across tenants or host infrastructure.

### Layered Containment Practices

- **Per-Tenant Storage & Scoped Queries:** Combine per-tenant database isolation (or row-level security policies) with mandatory `WHERE tenant_id = ?` predicates so cross-tenant reads remain impossible even if an identifier leaks.
- **Least-Privilege Database Accounts:** Separate read-only reporting credentials from write credentials and prevent application database users from executing DDL statements (`DROP`, `ALTER`), reading system tables unnecessarily, or writing files to the host filesystem.
- **Zero Dynamic Code Evaluation on Untrusted Input:** Avoid `eval`, `new Function`, dynamic template compilation on user strings, and unsafe deserialization formats. Prefer strict JSON parsing with explicit schema validation.
- **Negative & Authorization Regression Tests:** For every public listing, search, export, or detail endpoint, write automated negative tests verifying that:
  - Unauthenticated callers receive `401`.
  - Default queries never include unpublished, soft-deleted, or internal records.
  - Non-privileged callers attempting privileged filter values receive `403` or `400`.
  - Cross-tenant requests never disclose another tenant's records.

---

## 6. Defensive Code-Review Checklist

Use this checklist when reviewing data-access code, API endpoints, and filter logic:

### Query Safety & Parameterization

- [ ] Are all SQL/NoSQL queries strictly parameterized with zero string interpolation of untrusted values?
- [ ] Are dynamic sort fields, filter modes, and column selectors mapped through explicit static allowlists?
- [ ] Are `SELECT *` queries avoided in favor of explicit public column projections?

### Filter Scope & Authorization

- [ ] Does every non-public filter state (`draft`, `internal`, `archived`, `all`) require an explicit server-side role or permission check?
- [ ] Do public read repositories hardcode visibility and tenant predicates (`tenant_id = ? AND published = 1`) rather than relying on callers?
- [ ] Does omitting or supplying an invalid filter fail closed (`400` or public-only default)?

### Input Schemas & Boundaries

- [ ] Are query parameters verified to be single strings (rejecting array/object parameter pollution) and validated with strict enum/length schemas?
- [ ] Are file paths, template variables, and outbound URLs canonicalized and checked against strict allowlists?
- [ ] Do automated negative tests cover unauthenticated access, default public listings, invalid filters, and cross-tenant isolation?
