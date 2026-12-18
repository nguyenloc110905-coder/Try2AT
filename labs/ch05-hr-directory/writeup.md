# Missing Role Authorization on HR Compliance Directory Scope

## Root Cause & Classification

- **CWE:** CWE-862 (Missing Authorization) / CWE-285 (Improper Authorization)
- **OWASP Reference:** OWASP API Security Top 10 — API5:2023 Broken Function Level Authorization / OWASP Top 10 A01:2021

Meridian People's directory feed endpoint `GET /api/directory` enforces `ctx.needTenant` and `ctx.needActor` and validates the `department` query parameter against `ALLOWED_DEPARTMENTS = new Set(['public', 'executive_compliance'])`. Although the SQL query is parameterized and tenant-isolated, the handler never checks whether the signed-in employee holds HR Compliance administrator privileges before querying `hr_compliance_records`. Relying on the frontend `/directory-feed` page to request only `department=public` leaves restricted compliance registers accessible to any employee.

## Verification Walkthrough

1. Sign in to Meridian People as `employee` / `employee123` and open `/directory-feed`, noting the default request `GET /api/directory?department=public`.
2. Request `GET /api/directory?department=executive_compliance` using the same employee session.
3. Confirm the server responds with `HTTP 200`, returning restricted compliance records and the `verificationToken` containing your dynamic tenant flag.

## Vulnerable Pattern

```ts
const ALLOWED_DEPARTMENTS = new Set(['public', 'executive_compliance']);

router.get('/api/directory', ctx.needTenant, ctx.needActor, (req, res) => {
  const { db, s } = req as LabReq;
  const dept = typeof req.query.department === 'string' ? req.query.department.trim() : 'public';
  if (!ALLOWED_DEPARTMENTS.has(dept)) {
    return res.status(400).json({ error: 'Unsupported department filter.' });
  }

  // Omits role check before querying restricted executive_compliance table
  if (dept === 'public') return res.json(loadPublicEmployees(db, s.tenant));
  return res.json(loadExecutiveComplianceRecords(db, s.tenant));
});
```

## Fixed Implementation

```ts
router.get('/api/directory', ctx.needTenant, ctx.needActor, (req, res) => {
  const { db, s } = req as LabReq;
  const dept = typeof req.query.department === 'string' ? req.query.department.trim() : 'public';
  if (dept !== 'public' && dept !== 'executive_compliance') {
    return res.status(400).json({ error: 'Unsupported department filter.' });
  }

  if (dept === 'executive_compliance') {
    const actor = ctx.loadActor(db, s.actor);
    if (actor?.role !== 'hr_compliance_admin' && actor?.role !== 'admin') {
      return res.status(403).json({ error: 'HR Compliance administrator role required.' });
    }
    return res.json(loadExecutiveComplianceRecords(db, s.tenant));
  }

  return res.json(loadPublicEmployees(db, s.tenant));
});
```

## Remediation Checklist

- Derive permissible data scopes from the authenticated caller's server-side role rather than trusting query string filters (`department`) as an authorization boundary.
- Return `403 Forbidden` whenever a non-privileged employee requests `executive_compliance` or any restricted HR scope.
- Separate public employee directory DTOs and restricted compliance registers into distinct endpoints and repository functions with independent authorization middleware.
- Maintain negative authorization tests verifying standard employee accounts cannot query restricted compliance scopes.
