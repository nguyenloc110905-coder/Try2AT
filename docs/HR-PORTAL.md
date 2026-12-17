# Try2AT Corporate Internal HR Portal (`HRP`)

Architecture, domain model, RBAC matrix, baseline security audit, lab-authoring surface guide, and template comparison for **Meridian People HRIS** (`apps/hr-portal/` and `apps/lab-shop/templates/hr.ts`).

---

## 1. Architecture & Dual-Mode Deployment

The HR Portal exists in two synchronized layers sharing the same domain invariants and zero-dependency PDF/SSO primitives:

1. **Standalone / Containerized HRIS Service (`apps/hr-portal/`)**:
   - `index.ts` — Express server (`createHrApp`) providing both REST API (`/api/hr/*`, `/api/auth/*`, `/sso/*`, `/api/sso/callback`, `/healthz`) and dense server-rendered enterprise intranet views (`/`, `/directory`, `/employees/:id`, `/attendance`, `/approvals`, `/documents`).
   - `store.ts` — Multi-tenant `HrStore` with strict `tenantId` partitioning on every collection.
   - `rbac.ts` — Four-role RBAC permission matrix (`employee`, `manager`, `hr_staff`, `hr_admin`) and field-level employee profile projection.
   - `pdf.ts` — Allowlisted server-side report template engine (`renderReportTemplate`), `%PDF-1.4` document builder (`buildPdfDocument`), and isolated `worker_threads` PDF generator (`renderPdfIsolated`).
   - `sso.ts` — In-instance Mock Enterprise OIDC/SSO IdP (`MockSsoIdp`) with zero outbound network calls.
   - `seed.ts` — 100% synthetic 3-level corporate organization (18 employees, 6 departments, attendance, requests, payslips, policies, announcements).
   - `views.ts` — Dense table-first enterprise intranet UI using WCAG AA/AAA `corporate-intranet` theme tokens.
   - `Dockerfile` — Non-root `node` container hardened for `--read-only --cap-drop=ALL --security-opt=no-new-privileges --network=internal`.
2. **Embedded `lab-shop` Template (`apps/lab-shop/templates/hr.ts`)**:
   - Reuses `lab-shop`'s per-tenant SQLite (`Tenants`, `TenantRepo`), `corporate.json` theme tokens, and `lab.yaml` module loader (`template: hr`, `theme: corporate`).
   - Exposes `/`, `/directory`, `/employee/:id`, `/org`, `/attendance`, `/documents`, `/documents/:id/pdf`, `/leave`, and `/leave/:id/decision`.

---

## 2. Domain & Data Model (`HRP-006`..`HRP-009`)

Every record is partitioned by `tenant_id` (bound exclusively to the authenticated signed session cookie — NEVER accepted from request query/body/params):

| Entity          | Key Fields                                                                                                                   | Notes                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `departments`   | `id, tenantId, code, name, costCenter, parentDepartmentId, headEmployeeId`                                                   | 6 business units (`EXEC`, `ENG`, `SEC`, `HR`, `FIN`, `OPS`)                            |
| `employees`     | `id, tenantId, employeeCode, name, email, departmentId, title, managerId, role, status, salaryBand, taxId, bankAccountLast4` | Forms 3-level org tree (`managerId` -> ancestor chain, direct reports, subtree, peers) |
| `attendance`    | `id, tenantId, employeeId, date, checkInAt, checkOutAt, workMinutes, note`                                                   | Prevents overlapping shifts; aggregates monthly hours & overtime                       |
| `requests`      | `id, tenantId, employeeId, type (leave \| business_trip \| procurement), status, payload, approvalChain[], currentStepIndex` | Follows org tree: Direct Manager -> Department Director -> HR/Finance                  |
| `delegations`   | `id, tenantId, delegatorId, delegateId, startsAt, endsAt, reason, active`                                                    | Time-bound approval delegation; logged in audit trail & approval step                  |
| `documents`     | `id, tenantId, ownerEmployeeId, category (payslip \| policy \| handbook \| contract), period, confidential`                  | Confidential payslips accessible only to owner or HR roles                             |
| `notifications` | `id, tenantId, recipientEmployeeId, kind, title, body, relatedRequestId, read`                                               | Emitted on submission, escalation, approval, rejection, return, delegation             |
| `auditLogs`     | `id, tenantId, actorId, action, targetType, targetId, detail, ts`                                                            | Immutable append-only audit history per tenant                                         |

### Synthetic Seed Compliance (`HRP-034`, `HRP-035`)

- All 18 seeded employees use synthetic corporate identities (`@meridian.corp`), NANP fictional `555-01xx` phone numbers, and `SYN-901-xxxx` tax identifiers. Zero real PII exists in the repository.

---

## 3. RBAC Matrix (`HRP-010`, `HRP-011`, `HRP-023`)

| Permission                                            | `employee` |     `manager`      | `hr_staff` | `hr_admin` |
| ----------------------------------------------------- | :--------: | :----------------: | :--------: | :--------: |
| `directory:read` / `profile:read_public`              |    Yes     |        Yes         |    Yes     |    Yes     |
| `profile:read_sensitive` (salary, tax ID, bank)       | Self only  |     Self only      |    Yes     |    Yes     |
| `profile:edit_self` (bio, phone only)                 |    Yes     |        Yes         |    Yes     |    Yes     |
| `attendance:self`                                     |    Yes     |        Yes         |    Yes     |    Yes     |
| `attendance:read_subordinates` (org-tree check)       |     No     |    Subtree only    |    Yes     |    Yes     |
| `attendance:read_all`                                 |     No     |         No         |    Yes     |    Yes     |
| `requests:self` (create/edit/cancel own)              |    Yes     |        Yes         |    Yes     |    Yes     |
| `requests:approve_subordinates` / `requests:delegate` |     No     | Assigned/Delegated |    Yes     |    Yes     |
| `documents:read_own_payslip`                          |  Own only  |      Own only      |    Yes     |    Yes     |
| `documents:read_all_payslips`                         |     No     |         No         |    Yes     |    Yes     |
| `hr:manage_employees` / `hr:import_data`              |     No     |         No         |    Yes     |    Yes     |
| `hr:change_roles`                                     |     No     |         No         |     No     |    Yes     |
| `reports:generate` / `reports:export_pdf`             |     No     |        Yes         |    Yes     |    Yes     |

---

## 4. Baseline Security Audit Report (`HRP-040`..`HRP-043`)

All baseline security invariants are verified by `apps/hr-portal/hr-portal.test.ts` with zero unintended vulnerabilities in default configuration:

| Control Area                                                    | Verification & Default Posture                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tenant Isolation (`HRP-002`, `HRP-036`)**                     | `tenantId` is extracted solely from the HMAC-signed `hr_session` cookie. Cross-tenant reads on employees, directory, payslips, requests, and reports return `404`.                                                                                                                                |
| **Access Control & Org Tree (`HRP-011`, `HRP-015`, `HRP-019`)** | Every route runs `requireAuth` / `requirePerm`. Subordinate timesheets check `isManagerOf`. Approvals verify current chain step or active unexpired delegation.                                                                                                                                   |
| **Template Engine Audit (`HRP-026`, `HRP-042`)**                | `renderReportTemplate()` allows ONLY `ALLOWED_REPORT_TEMPLATES` (`attendance_summary`, `leave_summary`, `department_headcount`, `payslip_statement`). Performs pure regex `{{key}}` string replacement — zero `eval`/`new Function`, rejects arbitrary user templates.                            |
| **PDF Generator Audit (`HRP-028`, `HRP-041`)**                  | `renderPdfIsolated()` executes inside a dedicated `worker_threads` Worker with `env: {}`, `globalThis.fetch` disabled, 64 MB memory limit, 3s timeout, and pre-render regex rejection of `http://`, `https://`, `file://`, `gopher://`, and embedded HTML tags (`<iframe>`, `<img>`, `<script>`). |
| **SSO / OIDC Flow Audit (`HRP-030`, `HRP-031`, `HRP-043`)**     | `MockSsoIdp` runs entirely in-process (no external network). Enforces exact `redirect_uri` allowlist, HMAC-SHA256 constant-time verification (`safeEqual`), strict `iss` & `aud` checks, `nonce` verification, expiration, and single-use `jti` replay protection.                                |
| **Structured Import Audit (`HRP-029`)**                         | Rejects batches > 200 rows, invalid IDs, CSV/spreadsheet formula prefixes (`=`, `+`, `-`, `@`), and prototype-pollution keys (`__proto__`, `constructor`, `prototype`).                                                                                                                           |
| **Structured Request Logging (`HRP-039`)**                      | Emits JSON `{ ts, service, tenantId, actorId, method, path, status, durationMs }` while scrubbing secrets and never logging cookies or credentials.                                                                                                                                               |

---

## 5. Lab Authoring Surface Guide (`HRP-044`)

When building Chapter 3 labs on top of `apps/hr-portal/`, use `HrFlawHooks` (all `false` by default) to introduce **only the single intended vulnerability**:

### Safe Surfaces for Intentional Lab Flaws

- **Hierarchical RBAC / IDOR**: Subordinate timesheet check, approval step ownership, field-level profile projection (`salaryBand`/`taxId`), or confidential payslip download.
- **SSTI (Server-Side Template Injection)**: Opt-in report template override in a dedicated lab route (while keeping core routes safe).
- **SSRF via PDF Export**: Opt-in `flaws.allowPdfExternalReferences` inside an isolated Class B container with an internal-only mock metadata service.
- **SSO / OAuth / OIDC Misconfiguration**: Opt-in `flaws.skipSsoSignatureVerify`, `flaws.skipSsoIssuerVerify`, or relaxed `redirect_uri` validation inside the local `MockSsoIdp`.
- **Structured File Import**: CSV/JSON parser edge cases in a dedicated import lab.

### Invariants Lab Authors MUST NEVER Break

- **NEVER disable tenant isolation**: Cross-tenant reads/writes between two real learners MUST remain impossible.
- **NEVER hardcode flags**: Always derive flags dynamically via `flagFor(secret, userId)` from `core/crypto.ts`.
- **NEVER allow real outbound internet egress** from PDF workers or mock SSO IdPs.

---

## 6. Template Comparison: `lab-hr` vs `lab-shop` (`HRP-045`)

| Dimension                       | `lab-hr` (Corporate HR Portal)                                                                                                                     | `lab-shop` (E-Commerce Storefront)                                                                                                         |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Visual Language**             | Dense tables, sidebar navigation, KPI strips, minimal imagery (`corporate-intranet` / `corporate`)                                                 | Product cards, hero banners, category pills, shopping cart (`bookstore`, `volttech`, `fashion`, `minimart`, `marketplace`)                 |
| **Primary Users & Roles**       | 4 internal roles (`employee`, `manager`, `hr_staff`, `hr_admin`) with org hierarchy                                                                | Public guest, `customer`, `support`, `admin`                                                                                               |
| **Core Workflows**              | Org tree, attendance & timesheets, multi-level leave/trip/procurement approvals, delegations, payslips, HR import, SSO                             | Catalog search, product reviews, cart, wallet/coupons, multi-step checkout, order tracking, returns                                        |
| **Ideal Vulnerability Classes** | Hierarchical/org-tree BAC & IDOR, field-level privilege escalation, SSTI in reports, SSRF in PDF export, OIDC/SSO flaws, structured import parsing | SQLi in catalog/filters, XSS in reviews/comments, CSRF on profile/checkout, business logic (price/coupon/race condition), JWT/session auth |
| **Typical Curriculum Chapter**  | Chapter 2 (Advanced BAC) & Chapter 3 (Enterprise SSRF, SSTI, OIDC/SSO, Capstone)                                                                   | Chapter 1 & Chapter 2 (Foundations, Injection, XSS, CSRF, Business Logic)                                                                  |
