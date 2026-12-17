## L0

Query filter parameters exposed by public read APIs must enforce authorization rules server-side—never assume that because the UI only requests public records, callers will not supply internal filter states.

## L1

Open the **Editorial Feed** page (`/archive`) in PulseBlog and inspect the JSON response returned by `GET /api/posts?visibility=published`. Notice how the feed documents its visibility filter scope.

## L2

When a reader sends a non-default `visibility` value to `GET /api/posts`, does the server verify that the caller holds an editor role before querying unpublished draft rows?

## L3

Technique: inspect the public content feed endpoint (`GET /api/posts`) and test switching the `visibility` query parameter from the public published scope to the internal editorial draft scope to verify whether missing role authorization exposes unpublished articles. Reference: OWASP API Security Top 10 — API5:2023 Broken Function Level Authorization / Query Scope Enforcement.

## L4

PulseBlog exposes `GET /api/posts` with an optional `visibility` query parameter that accepts either `published` (default) or `internal_draft`. While the SQL query is properly parameterized and tenant-scoped, the handler omits verifying that the authenticated caller has an editor/admin role when `visibility=internal_draft` is requested. Requesting `GET /api/posts?visibility=internal_draft` returns the tenant's unpublished embargoed editorial draft containing the tenant flag. Remediation: enforce an explicit role check (`actor?.role === 'admin'`) before allowing any non-public visibility filter, and default all unauthenticated or standard-reader queries to `published = 1` unconditionally inside the repository layer.
