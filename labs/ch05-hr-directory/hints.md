## L0

Query filter parameters exposed on internal directory APIs must enforce role authorization on the server. Never assume callers will only request the public filter value wired into the frontend view.

## L1

Open the **Directory Feed** page (`/directory-feed`) in Meridian People and observe the JSON feed loaded from `GET /api/directory?department=public`. Notice how the response tags each record with a `department` scope.

## L2

Review how `GET /api/directory` validates the `department` query parameter. When a caller passes a restricted department scope instead of `public`, check whether the handler verifies HR Compliance administrator privileges before querying restricted rows.

## L3

Review the query scope boundary on `GET /api/directory`: verify whether switching the `department` parameter from `public` to `executive_compliance` is authorized against the caller's role in the session, in line with OWASP API Security Top 10 (API5:2023 Broken Function Level Authorization).

## L4

Meridian People's `GET /api/directory` handler validates that `department` belongs to the allowlist (`public`, `executive_compliance`), which keeps the SQL query parameterized and tenant-scoped, yet omits an HR Compliance admin role check before querying `hr_compliance_records`. Requesting `GET /api/directory?department=executive_compliance` returns the restricted compliance records including the tenant verification token. Remediation: derive permitted scopes strictly from the authenticated user's server-side role (`actor?.role === 'admin'`), reject unauthorized scope values with `403 Forbidden`, and separate public directory DTOs from restricted compliance endpoints at the repository layer.
