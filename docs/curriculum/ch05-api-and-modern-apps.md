# Chapter 5 — API Security & Modern Application Defenses

This study guide covers defensive architecture for REST and GraphQL APIs, OpenAPI schema hygiene, secure file upload pipelines, AI/tool-gateway scope enforcement, and production API review checklists. It is written as an engineering reference without disclosing specific lab walkthroughs.

---

## 1. REST & GraphQL Authorization Design

Modern single-page applications, mobile clients, and partner integrations expose dozens of granular API endpoints. Relying on frontend navigation hiding or gateway-only checks leads to Broken Object Level Authorization (BOLA), Broken Function Level Authorization (BFLA), and Broken Object Property Level Authorization (BOPLA).

### Core API Authorization Principles

- **Default-Deny Middleware with Explicit Public Allowlists:** Mount authentication and authorization middleware at the router root so every new route is protected by default. Explicitly annotate only genuinely public endpoints (health checks, login, public catalog).
- **Enforce Both Function-Level and Object-Level Checks:**
  - _Function level:_ Verify the caller's role or scope (`actor.role === 'admin'` or `actor.scopes.includes('reports:export')`) before invoking privileged handlers, export jobs, or internal diagnostic routes.
  - _Object level:_ Verify the authenticated actor owns or is explicitly permitted to access the target resource ID within the current tenant (`WHERE id = ? AND tenant_id = ? AND owner_id = ?`).
- **Prevent Mass Assignment & Excessive Data Exposure (BOPLA):**
  - On input, parse request bodies with strict allowlist schemas (e.g., Zod `.strict()`) so clients cannot inject privileged fields such as `role`, `isAdmin`, `verified`, `balance`, or `tenantId`.
  - On output, serialize explicit response DTOs instead of spreading raw database records or ORM entities.
- **GraphQL-Specific Hardening:**
  - Place authorization checks inside domain resolvers/services—never only at the top-level query root, because nested edges (`order -> customer -> internalNotes`) can bypass root checks.
  - Enforce query depth limits, query complexity budgets, batch-size caps, and disable production introspection unless the schema is intentionally public.
  - Apply rate limiting by operation cost rather than raw HTTP request count to mitigate aliased query amplification.

---

## 2. OpenAPI Schema Hygiene & Shadow-API Prevention

Machine-readable specifications (`/openapi.json`, `/swagger.json`, GraphQL introspection) accelerate integration and testing, but unmanaged API documentation frequently becomes a blueprint to internal, deprecated, or inadequately protected routes.

### Specification Governance Practices

1. **Separate Public and Internal Specifications:** Maintain distinct OpenAPI specs for public consumer APIs versus internal admin/service endpoints. Never publish internal maintenance, debug, or backoffice paths in an unauthenticated public spec.
2. **Security by Architecture, Never by Obscurity:** Hiding an endpoint from OpenAPI does **not** secure it. Every route—documented or internal—must enforce full authentication, role/scope authorization, rate limiting, and audit logging on the server.
3. **Eliminate Shadow and Zombie Endpoints:**
   - Remove deprecated or legacy route versions (`/api/v1/debug`, `/api/internal/export`) once migrated rather than leaving them mounted behind undocumented paths.
   - Generate or validate route inventories in CI so every mounted Express/Fastify/Next.js handler has an explicit owner, auth policy, and automated negative test.
4. **Gate Documentation Endpoints Appropriately:** Require authentication or restrict Swagger/OpenAPI viewers to non-production or authenticated developer portals whenever specs describe internal schemas or operational workflows.
5. **Scrub Sensitive Metadata from Specs:** Never embed real API keys, bearer tokens, internal hostnames, stack traces, or production PII inside OpenAPI `example` fields or descriptions.

---

## 3. Secure File Upload & Attachment Pipelines

File uploads bridge untrusted user input directly onto storage, parsers, and browsers. Weak upload validation can result in stored XSS, path traversal, denial of service (decompression bombs), server-side template/code execution, or cross-tenant file disclosure.

### Defense-in-Depth Upload Pipeline

1. **Validate Size Before Buffering:** Enforce strict byte limits at the reverse proxy and multipart parser level before reading full payloads into memory or disk.
2. **Allowlist Both MIME Type and Magic Bytes:** Never trust `req.file.originalname` or the client-supplied `Content-Type` header alone. Inspect leading file signatures (magic bytes) and allow only explicitly required formats (e.g., PNG, JPEG, WebP, PDF). Avoid serving raw SVG or HTML uploads from the application origin, as both can execute scripts.
3. **Generate Opaque Server-Side Storage Keys:** Discard user-supplied filenames for storage paths. Store blobs under random UUID keys (e.g., `uploads/<tenantId>/<uuid>.bin`) and keep original display names strictly as escaped metadata in the database.
4. **Re-encode or Sanitize Media When Possible:** Re-encoding uploaded images strips embedded EXIF GPS metadata, trailing polyglot payloads, and parser-exploiting chunks.
5. **Serve Downloads Safely from an Isolated Context:**
   - Serve untrusted attachments from a dedicated, cookieless origin (different hostname) so uploaded content can never inherit application session cookies.
   - Always send `X-Content-Type-Options: nosniff` and `Content-Disposition: attachment; filename="..."` for downloadable files.
6. **Tenant-Scoped Cleanup & Lifecycle:** Bind every uploaded artifact to its tenant/owner record and purge orphaned or temporary files reliably on reset, delete, or expiration to prevent disk exhaustion.

---

## 4. AI & Tool-Gateway Scope Enforcement

Applications integrating LLM agents, copilots, or automated tool gateways introduce a new trust boundary: untrusted external text (documents, emails, web pages, customer messages) can contain prompt injections attempting to redirect the model into invoking privileged tools.

### Hardening Tool-Calling Architectures

- **Enforce Deterministic Authorization Outside the Model:** Never rely on system prompts ("do not call admin tools") as a security boundary. The tool gateway itself must verify the authenticated end-user's permissions and tenant scope on every tool invocation, exactly like a standard HTTP API.
- **Least-Privilege Tool Catalog per Context:** Expose only the minimum set of read-only or scoped tools needed for the active task. Do not bind high-impact tools (refund issuance, account deletion, role updates, arbitrary SQL/HTTP fetch) to unprivileged or untrusted-content workflows.
- **Strict Parameter Schemas & Allowlisted Destinations:** Validate every tool argument against a strict schema before execution. For outbound HTTP or webhook tools, apply full SSRF controls (HTTPS-only allowlist, DNS resolution check, block private/loopback/metadata IP ranges).
- **Human-in-the-Loop Confirmation for High-Impact Mutations:** Require an explicit, out-of-band user confirmation step before executing irreversible mutations, external data egress, or financial transfers initiated by an assistant.
- **Data Minimization & Output Filtering:** Scope retrieved RAG documents to the caller's exact ACLs before injecting context into prompts, and audit/redact secrets or internal tokens before returning tool outputs to the model or user.

---

## 5. Rate Limiting, Abuse Prevention & Observability

- **Layered Rate Limiting:** Apply per-IP and per-account rate limits across authentication, password reset, search, export, and file upload endpoints, with stricter budgets on expensive operations.
- **Bounded Pagination & Resource Quotas:** Cap `limit`/`pageSize` parameters (e.g., `<= 100`), enforce request timeouts, and bound nested expansions to prevent resource exhaustion.
- **Structured Security Audit Logs:** Record actor ID, tenant ID, route, HTTP status, target resource ID, and denial reason (`401`/`403`/`429`) without logging raw passwords, session cookies, API keys, or sensitive payloads.

---

## 6. Production API Security Review Checklist

Use this checklist before shipping any REST, GraphQL, upload, or AI tool endpoint:

### Authentication & Authorization

- [ ] Is authentication enforced by default, with public endpoints explicitly allowlisted and reviewed?
- [ ] Does every endpoint verify both function-level permissions (role/scope) and object-level ownership (`tenant_id` + `owner_id`)?
- [ ] Are request bodies parsed with strict schemas rejecting unexpected/privileged fields (preventing mass assignment)?
- [ ] Are response objects explicitly projected to DTOs so internal fields are never leaked?

### OpenAPI & Attack Surface Hygiene

- [ ] Are internal, debug, and administrative routes excluded from public OpenAPI specifications and still fully authenticated on the server?
- [ ] Have deprecated or undocumented shadow routes been removed rather than left mounted?
- [ ] Are example payloads in API docs free of real tokens, internal URLs, or PII?

### File Uploads & Tool Gateways

- [ ] Are uploaded files checked for max size, magic bytes, and stored under random server-generated keys outside the web root?
- [ ] Are user downloads served with `X-Content-Type-Options: nosniff`, `Content-Disposition: attachment`, and ideally from a separate origin?
- [ ] Do AI/agent tool gateways enforce deterministic server-side RBAC, tenant isolation, parameter schema validation, and SSRF protection independently of model prompts?
- [ ] Do automated negative tests verify `401`/`403` enforcement, cross-tenant denial, invalid file rejection, and strict scope isolation?
