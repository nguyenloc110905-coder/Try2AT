# Chapter 1 — Web Architecture & Defensive Foundations

This study guide introduces the core web architecture concepts and server-side security invariants practiced in Chapter 1. It focuses on how modern HTTP applications authenticate requests, authorize data access, maintain multi-step workflow integrity, handle errors safely, and enforce business rules on the server.

---

## 1. HTTP, Cookies & Server-Side Session Architecture

HTTP is a stateless protocol: each request arrives independently without inherent memory of prior requests. Web applications build stateful user experiences on top of HTTP using session tokens (typically carried in cookies or `Authorization` headers).

### Core Principles

- **Identity Is Always Server-Derived:** The server must determine _who_ is making a request solely from a cryptographically verified session token or signed credential—never from client-supplied fields such as `userId`, `role`, `isAdmin`, or `accountEmail` in the URL, query string, headers, or JSON body.
- **Hardened Session Cookies:** Issue session cookies with:
  - `HttpOnly` so client-side scripts cannot read the session token.
  - `SameSite=Lax` (or `Strict` for sensitive consoles) to reduce cross-site request forgery exposure.
  - `Secure` in HTTPS deployments so tokens are never transmitted over plaintext links.
  - Scoped `Path` and bounded expiration (`exp`) verified on the server.
- **Context Binding:** In multi-tenant applications, every session must be bound to both the authenticated user and the active tenant boundary, and every database query must scope records to that tenant.

### Common Pitfalls

- Relying on hidden form fields, localStorage flags, or client-side routing guards to determine user identity or privilege level.
- Accepting a valid cookie across tenants or services without verifying its audience/scope claim.

---

## 2. Access Control Design (Vertical & Horizontal)

Authentication proves _who_ a caller is; **authorization** enforces _what_ that caller is permitted to read or mutate. Broken access control consistently ranks as the highest-impact web vulnerability class because it bypasses business boundaries directly.

### Vertical Access Control (Role & Privilege Boundaries)

Vertical access control separates privilege tiers—such as standard customers, merchants, support staff, and system administrators.

- **Deny by Default:** Protect administrative, operational, and internal endpoints with centralized role/permission middleware (`requireRole('admin')` or `requirePermission(...)`) rather than scattering ad-hoc `if` checks inside individual handlers.
- **Never Rely on Obscurity:** Moving an administrative interface to an unlinked URL, omitting it from navigation menus, or listing it in `robots.txt` is **not** access control. Every route must enforce authorization identically regardless of how a caller discovered the path.
- **Verify on Every Method:** Ensure `GET`, `POST`, `PUT`, `PATCH`, and `DELETE` handlers on privileged resources all pass through the same authorization middleware.

### Horizontal Access Control (Object-Level Authorization)

Horizontal access control ensures that two users at the _same_ privilege level cannot access or modify each other's private resources (often called Broken Object Level Authorization, BOLA, or Insecure Direct Object Reference, IDOR).

- **Scope Queries to the Authenticated Actor:** Whenever fetching or mutating user-owned records (orders, invoices, profiles, tickets, messages), include the authenticated actor's ID directly in the query predicate or verify ownership explicitly before returning data:

```sql
SELECT id, total, status, note
FROM orders
WHERE tenant_id = ? AND id = ? AND user_id = ?;
```

- **Avoid Trusting Predictable or Unchecked Identifiers:** Using UUIDs or opaque tokens slows enumeration, but it does **not** replace ownership verification. If an identifier leaks through a shared link, log, or secondary endpoint, strict server-side ownership checks remain the only durable defense.
- **Authorize Indirect Actions Too:** Export endpoints, receipt downloads, fulfillment lookups, and secondary JSON APIs must enforce the exact same ownership rules as primary HTML pages.

---

## 3. Multi-Step Workflow State Integrity

Real commercial applications implement multi-step business workflows: checkout and payment confirmation, refund approvals, multi-level procurement sign-off, or account verification.

### Modeling Workflows as Server-Side State Machines

A browser can send HTTP requests in **any** order, repeat requests, or skip intermediate forms entirely. Defensive applications never assume users follow the UI sequence.

1. **Persist Explicit State Server-Side:** Store the authoritative workflow state in the database (for example: `draft -> pending_approval -> approved -> finalized`) rather than trusting hidden form parameters (`step=3`, `approved=true`, `verified=1`).
2. **Validate Preconditions at Every Transition:** Before executing Step N, verify in server-side code that Step N-1 actually completed and persisted the required state for the exact entity being modified.
3. **Execute State Transitions Atomically:** Wrap state checks and updates inside a database transaction (or conditional `UPDATE ... WHERE id = ? AND status = 'approved'`) so concurrent or replayed requests cannot bypass transitions or double-apply side effects.
4. **Preserve Recoverability:** Reject invalid transitions cleanly with `400` or `409` without mutating partial state, keeping records consistent and auditable.

---

## 4. Safe Error Handling & Diagnostics Hygiene

Error responses, HTTP headers, and operational endpoints are built to help engineers debug systems—but when exposed to untrusted clients, they frequently reveal internal architecture, credentials, or hidden attack surfaces.

### Defensive Practices

- **Separate Internal Logs from Client Responses:** Log detailed diagnostic context (stack traces, SQL errors, internal route diagnostics) only to protected server-side structured logs, and return generic, user-safe messages (`500 Internal server error`) to clients.
- **Scrub Sensitive Values Automatically:** Apply redaction filters to error loggers and response handlers so secrets, session tokens, API keys, and sensitive customer attributes never appear in logs or HTTP bodies.
- **Audit Operational Metadata:**
  - Review custom HTTP response headers (`X-*`, `Server`, `X-Powered-By`) so internal routes, debug flags, or backend hostnames are not broadcast to clients.
  - Keep `robots.txt` free of sensitive operational endpoints; treat anything listed in `robots.txt` as public information.
  - Disable debug modes, verbose framework error pages, and unauthenticated diagnostics routes in production environments.
- **Consistent Error Semantics:** Avoid leaking whether a privileged record or internal route exists when returning authorization errors where enumeration is a concern.

---

## 5. Pricing & Business-Logic Integrity

Business-logic vulnerabilities occur when an application performs valid technical operations that violate intended commercial rules—most notably trusting client-controlled financial parameters.

### Core Invariants

- **Single Source of Truth on the Server:** Always look up product prices, tax rates, shipping fees, and discount rules from server-side catalog tables using the item's `productId`. **Never** accept `unitPrice`, `total`, `discountAmount`, or `balanceDelta` from the client request body.
- **Validate Quantities & Boundaries:** Enforce strict schema validation on numeric inputs:
  - Quantities must be positive integers within an explicit upper bound (reject `0`, negative numbers, floats, `NaN`, and `Infinity`).
  - Currency values should be stored and computed in integer minor units (e.g., cents or VND) to prevent floating-point rounding drift.
- **Verify Funds & Deduct Atomically:** Check wallet balances and deduct the server-computed total inside a single atomic transaction (`UPDATE users SET balance = balance - ? WHERE id = ? AND balance >= ?`) before marking an order as paid or fulfilling digital items.
- **Validate Mass-Assignment & Allowed Fields:** Explicitly allowlist writable fields using strict schemas (e.g., Zod `.strict()`) so clients cannot inject privileged attributes such as `role`, `balance`, `status`, or `approved`.

---

## 6. Defensive Code-Review Checklist

Use this checklist when reviewing pull requests or auditing web endpoints:

### Authentication & Sessions

- [ ] Does every protected route verify a server-issued session or signed token?
- [ ] Are session cookies configured with `HttpOnly`, `SameSite`, scoped `Path`, and server-enforced expiration?
- [ ] Is the acting user ID always read from verified session state rather than `req.body` or `req.query`?

### Access Control

- [ ] Do all admin, internal, and operational routes enforce centralized role/permission middleware?
- [ ] Does every single-record read or mutation check object ownership (`user_id = session.actor`) and tenant scope (`tenant_id = session.tenant`)?
- [ ] Are secondary APIs (JSON endpoints, exports, fulfillment views) protected identically to primary UI routes?

### Workflow & Business Logic

- [ ] Are multi-step workflows enforced via persisted server-side state preconditions inside atomic transactions?
- [ ] Are all prices, discounts, and totals recomputed strictly from server-side catalog records?
- [ ] Are quantities, amounts, and enum transitions validated with strict positive integer bounds?

### Error Handling & Exposure

- [ ] Does the centralized error handler suppress stack traces, SQL errors, and internal file paths from HTTP responses?
- [ ] Are custom diagnostic headers, debug endpoints, and `robots.txt` free of sensitive internal paths or secrets?
- [ ] Are structured server logs redacted for credentials, tokens, and sensitive personal data?
