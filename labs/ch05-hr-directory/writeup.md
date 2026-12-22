# Send a parameter twice: which one wins?

## Root Cause & Classification

- **CWE:** CWE-235 (Improper Handling of Extra Parameters) / CWE-863 (Incorrect Authorization)
- **OWASP Reference:** OWASP API Security Top 10 — API5:2023 Broken Function Level Authorization

`GET /api/directory` does check the HR Compliance role, but it checks the **first** `department` value and queries with the **last** one. A request carrying both values passes the gate as `public` and reads `executive_compliance`.

## Verification Walkthrough

1. Sign in as `employee` / `employee123`.
2. Request `GET /api/directory?department=executive_compliance` and note the `403`.
3. Request `GET /api/directory?department=public&department=executive_compliance`.

## Vulnerable Pattern

```ts
const values = [req.query.department].flat();
if (values[0] !== 'public') requireComplianceRole();
return query(values.at(-1));
```

## Fixed Implementation

```ts
if (typeof req.query.department !== 'string') return res.status(400).end();
const department = req.query.department;
if (department !== 'public') requireComplianceRole();
return query(department);
```

## Remediation Checklist

- Reject repeated parameters where one value is expected.
- Authorise the exact value that is used to fetch data.
- Add negative tests with duplicated and reordered parameters.
