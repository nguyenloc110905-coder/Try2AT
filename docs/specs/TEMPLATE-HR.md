# Corporate HR Portal Template Specification (`SPL-005`, `SPL-017`..`SPL-022`, `SPL-028`)

> **Runtime:** `apps/lab-shop/templates/hr.ts` (SSR lab template, theme `corporate`) and `apps/hr-portal/index.ts` (standalone HR/SSO/PDF domain service)

The `hr` template models an enterprise internal people-operations portal (**Meridian Corp HR**) for testing organizational RBAC, IDOR on confidential HR documents, approval delegation flaws, SSO/JWT assertion bypasses, and server-side PDF/import vulnerabilities.

---

## 1. Roles & Organizational Hierarchy (`SPL-005`, `SPL-018`)

| Role       | Directory Scope                                                           | Confidential Documents                                                   | Leave Approvals                                           | Employee Import & SSO Admin                             |
| ---------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------- | ------------------------------------------------------- |
| `employee` | Read public company directory (`name`, `department`, `title`, `location`) | Own non-confidential & own payslips only                                 | Submit own leave requests; view own status                | `403 Forbidden`                                         |
| `manager`  | Read directory + direct reports' org metadata                             | Direct reports' performance reviews (no exec/board files)                | Approve/reject direct reports' leave (or delegated scope) | `403 Forbidden`                                         |
| `hr_admin` | Full employee directory & HR profiles                                     | Full HR document repository (except sealed legal hold unless authorized) | Override / audit all leave approvals                      | Bulk JSON/CSV import, attendance PDF export, SSO config |

### Org Tree Visibility Rule (`SPL-018`)

- Every employee record links to `department` and `manager_name` (or `manager_id`).
- A manager `M` may inspect employee `E` iff `E` is in `M`'s direct/transitive reporting subtree or `M` holds an active, unexpired delegation grant from `E`'s manager.

---

## 2. Data Schema (`SPL-017`)

### SSR Template Tables (`apps/lab-shop/templates/hr.ts`)

| Table               | Columns                                                                                                                                                | Tenant Constraint                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| `hr_employees`      | `id PK`, `tenant_id`, `employee_code`, `full_name`, `email`, `department`, `title`, `location`, `manager_name`, `phone`, `start_date`, `bio`, `status` | Indexed by `(tenant_id, department)` |
| `hr_documents`      | `id PK`, `tenant_id`, `owner_employee_id`, `category`, `title`, `period`, `summary`, `confidential`, `created_at`                                      | Indexed by `(tenant_id, category)`   |
| `hr_leave_requests` | `id PK`, `tenant_id`, `employee_name`, `leave_type`, `start_date`, `end_date`, `reason`, `status`, `created_at`                                        | Indexed by `(tenant_id, id DESC)`    |

### Attendance & SSO Service Models (`apps/hr-portal/index.ts`)

- `Employee`: `{ id, name, department, role: 'employee' | 'hr_admin' }`
- `AttendanceRecord`: `{ id, employeeId, checkInAt, checkOutAt? }`

---

## 3. Core Flows (`SPL-019`, `SPL-020`, `SPL-021`)

### Leave & Document Approval + Delegation Flow (`SPL-019`)

1. Employee submits leave request (`POST /leave` or `POST /api/hr/leave`) -> initial state `Pending`.
2. Assigned manager (or active delegate within `[validFrom, validTo]`) reviews and transitions `Pending -> Approved | Rejected`.
3. Self-approval (`approver === requester`) and expired delegations are rejected with `403`.

### Sandboxed PDF Report Export (`SPL-020`)

- Implemented via pure in-process PDF-1.4 generator (`renderAttendancePdf()` in `apps/hr-portal/index.ts`) or isolated worker with **zero outbound network access** (`network: none`).
- Never launches arbitrary shell commands or external headless browsers with unsanitized URLs.
- Sanitizes PDF stream delimiters (`(` / `)`) and bounds payload size to prevent DoS.

### Simulated Single Sign-On (SSO) Flow (`SPL-021`)

1. Identity Provider issues signed assertion token (`issueSsoAssertion(ssoSecret, { sub, email, role })`, TTL `300s`).
2. HR Portal Assertion Consumer Service verifies signature, expiration (`exp`), audience/issuer, and role claim via `verifySsoAssertion(ssoSecret, token)`.
3. On valid assertion, HR Portal binds the session actor to the verified `sub` and `role`. Unsigned, expired, or wrong-secret assertions return `401`.

---

## 4. HR API Surface (`SPL-022`)

| Method & Path                                     | Auth                     | Purpose                                                                                     |
| ------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------- |
| `GET /`                                           | `needTenant`             | Executive HR overview dashboard (headcount, quick links, announcements).                    |
| `GET /directory` & `GET /api/hr/employees`        | `needTenant`             | Filterable employee directory (`?department=&q=`).                                          |
| `GET /documents` & `GET /api/hr/documents/:id`    | `needTenant + needActor` | Payslips, policies, and confidential memos (enforces `owner_employee_id` or `hr_admin`).    |
| `GET /leave` & `POST /leave`                      | `needTenant + needActor` | Submit and review PTO / leave requests.                                                     |
| `POST /api/hr/import`                             | `hr_admin`               | Structured JSON/CSV bulk employee import with schema validation (`400` on invalid records). |
| `POST /api/hr/attendance/check-in` & `/check-out` | Authenticated employee   | Records shift check-in/check-out (`400` if already clocked in or missing open shift).       |
| `GET /api/hr/attendance/export.pdf`               | `hr_admin`               | Returns valid `%PDF-1.4` binary attendance report (`Content-Type: application/pdf`).        |
| `POST /api/hr/sso/callback`                       | Signed SSO assertion     | Exchanges verified assertion for an authenticated HR session.                               |

---

## 5. One-Page Template Comparison: Shop vs HR Portal (`SPL-028`)

| Dimension                 | Shop Template (`template: shop`)                                               | HR Portal Template (`template: hr`)                                                                |
| ------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| **Domain**                | B2C / B2B e-commerce storefront                                                | Internal enterprise HR & people operations                                                         |
| **Primary Roles**         | `customer`, `staff`, `admin`                                                   | `employee`, `manager`, `hr_admin`                                                                  |
| **Core Entities**         | `products`, `orders`, `cart_items`, `coupons`, `reviews`                       | `hr_employees`, `hr_documents`, `hr_leave_requests`, attendance                                    |
| **Themes**                | `minimart`, `volttech`, `fashion`, `bookstore`, `marketplace`                  | `corporate`                                                                                        |
| **Best Fit Vuln Classes** | IDOR, SQLi, XSS, Checkout/Payment Business Logic, Race Conditions, API Testing | Org-Tree RBAC/BOLA, Document IDOR, Approval Delegation Bypass, SSO/JWT Flaws, CSV/PDF Export Flaws |
| **Isolation Model**       | Per-tenant SQLite / `:memory:` (`ctx.needTenant`)                              | Per-tenant SQLite / `:memory:` (`ctx.needTenant`)                                                  |
