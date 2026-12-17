# Try2AT Platform Architecture

End-to-end technical architecture of the **Try2AT Web Security Academy** platform, including trust boundaries, multi-tier lab isolation, VPS-less serverless deployment, data model, attack surfaces, and shared glossary.

> Mandatory prerequisite: read [12 Security Invariants](INVARIANTS.md) before modifying `core/`, `apps/portal/`, `apps/lab-shop/`, `apps/orchestrator/`, or `firestore.rules`.

---

## 1. End-to-End Architecture & Trust Boundaries

```mermaid
flowchart TB
  subgraph Untrusted["Zone 1: Untrusted Learner Browser"]
    Browser["Web Browser / Proxy (Burp, DevTools)"]
  end

  subgraph Edge["Zone 2: Public Web & Edge (No MASTER_SECRET)"]
    Web["apps/web (Next.js 15 App Router)"]
    Caddy["Reverse Proxy / Firebase Hosting"]
  end

  subgraph ControlPlane["Zone 3: Portal Control Plane (Holds MASTER_SECRET)"]
    Portal["apps/portal (Express API)"]
    Core["core/ (HMAC-PRF Flags, Hints, PortalStore)"]
    FBAuth["Firebase Auth (Google / GitHub / Facebook / Email)"]
    Firestore["Cloud Firestore (deny-all client rules)"]
  end

  subgraph LabPlane["Zone 4: Isolated Lab Runtimes (NO MASTER_SECRET)"]
    Hub["Class A: Multi-Lab Hub / Serverless Adapter (apps/lab-shop, apps/hr-portal)"]
    SQLite["Per-(lab, tenant) SQLite Files + Bound Session"]
    Orch["Class B: Orchestrator (apps/orchestrator)"]
    Docker["Ephemeral Docker Sandbox (read-only rootfs, no-new-privileges, single FLAG env)"]
  end

  Browser -->|HTTPS + HttpOnly psess cookie| Caddy
  Caddy --> Web
  Caddy -->|/api/*| Portal
  Web -->|SSR / API proxy| Portal
  Portal --> Core
  Portal -->|Verify ID token| FBAuth
  Portal -->|Admin SDK / Service Account| Firestore

  Browser -->|Signed launch token ?t=...| Hub
  Browser -->|Ephemeral subdomain| Orch
  Portal -.->|Per-lab derived labSecret only| Hub
  Portal -.->|Single user FLAG env + internal API key| Orch
  Hub --> SQLite
  Orch --> Docker
```

### Trust Boundary Summary

| Boundary                                                        | Allowed Inside                                                                         | Strictly Prohibited Inside                                                  |
| :-------------------------------------------------------------- | :------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------- |
| **Zone 1 (Browser / `apps/web` client bundle)**                 | Session cookie (`HttpOnly`, `SameSite=Lax`), public catalog metadata, learner progress | `MASTER_SECRET`, `labSecret`, `core/crypto.ts`, `firebase-admin`, raw flags |
| **Zone 3 (`apps/portal`)**                                      | `MASTER_SECRET`, `INTERNAL_API_KEY`, Firebase Admin credentials, `PortalStore`         | Executing untrusted learner payloads or lab templates                       |
| **Zone 4A (`apps/lab-shop`, `apps/hr-portal`, Serverless Hub)** | Per-lab `labSecret` (derived from `MASTER_SECRET`), isolated per-tenant SQLite         | `MASTER_SECRET`, Firestore credentials, cross-tenant file access            |
| **Zone 4B (`apps/orchestrator` & Class B Containers)**          | Single pre-computed `FLAG` string for one `(lab, user)`                                | `MASTER_SECRET`, `labSecret`, Docker socket, internet egress                |

---

## 2. VPS-Less Deployment vs Self-Hosted Docker Topology

Try2AT supports two deployment modes using the exact same `apps/lab-shop` and `apps/portal` codebases:

1. **VPS-Less Commercial Topology (Firebase Hosting + Cloud Functions / Cloud Run):**
   - `apps/web` is served via Firebase App Hosting or static/SSR edge.
   - `apps/portal` runs as a stateless Cloud Run / Cloud Functions HTTPS service backed by Cloud Firestore (`STORE=firestore`).
   - Class A labs mount through `apps/lab-shop/serverless.ts` (ephemeral in-memory/tmp SQLite per tenant with HMAC launch token verification), enabling zero-VPS Class A practice at near-zero idle cost.
2. **Self-Hosted Docker / VPS Topology (`deploy/`):**
   - `Caddy` terminates TLS (`deploy/Caddyfile`) and routes Portal, Web, Multi-Lab Hub, and wildcard Class B lab subdomains (`*.lab.example.com`) with static fallback (`deploy/caddy/instance-expired.html`).
   - `apps/orchestrator` manages Class B containers with concurrency caps, queue backpressure, idle reaping, and strict container hardening (see [ORCHESTRATOR.md](ORCHESTRATOR.md) and [ISOLATION.md](ISOLATION.md)).

---

## 3. Core Subsystem Architecture Map

| Subsystem                         | Primary Spec                               | Core Invariant / Design Choice                                                                                                                                                                                                                   |
| :-------------------------------- | :----------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Flag Cryptography**             | [FLAG-SYSTEM.md](FLAG-SYSTEM.md)           | Hierarchical HMAC-SHA256 PRF (`MASTER_SECRET -> labSecret -> FLAG{20 hex}`). Never stored in DB, seeds, or initial HTML. Constant-time compare prevents timing oracles.                                                                          |
| **Tenant Model (Class A)**        | [TENANT-ISOLATION.md](TENANT-ISOLATION.md) | **Hard boundary:** separate SQLite database per `(labId, tenantId)` resolved exclusively from HMAC-signed session cookie. **Soft boundary:** query parameters never select a tenant.                                                             |
| **Container Isolation (Class B)** | [ISOLATION.md](ISOLATION.md)               | Required for any RCE, SSTI, OS command injection, or sandbox escape lab. Enforces non-root UID, read-only rootfs, dropped Linux capabilities, memory/PID/CPU caps, and isolated Docker network.                                                  |
| **Orchestrator Lifecycle**        | [ORCHESTRATOR.md](ORCHESTRATOR.md)         | State machine: `queued -> starting -> running -> expiring -> stopped/reaped`. Exposes idempotent launch, TTL extension, and explicit teardown.                                                                                                   |
| **Data Model (Schema v4)**        | [DATA-MODEL.md](DATA-MODEL.md)             | Dual adapter (`MemoryStore` and `FirestoreStore`). Collections: `users`, `progress`, `submissions`, `notes`, `events`, `reviews`, `identities`, `sessions`, `apiTokens`, `certificates`, `auditLogs`, `rateLimits`, `invites`.                   |
| **Firestore Security Rules**      | [FIREBASE-SETUP.md](FIREBASE-SETUP.md)     | Strict **deny-all** (`allow read, write: if false;`) for all client SDK requests. Why: prevents learners from reading flags, tampering with progress/scores, forging certificates, or enumerating other users directly via Firebase client keys. |
| **API Contract**                  | [API-CONTRACT.md](API-CONTRACT.md)         | Versioned REST contract between `apps/web` and `apps/portal`, validated with Zod schemas and mirrored in [openapi.json](openapi.json).                                                                                                           |
| **Progressive Hints (`L0–L4`)**   | [HINT-SYSTEM.md](HINT-SYSTEM.md)           | Five-tier pedagogy (`L0` concept, `L1` area, `L2` guiding question, `L3` technique + external ref without payload, `L4` full writeup after solve or unlock window).                                                                              |

---

## 4. Screen Architecture Inventory (`SCR-01` – `SCR-13`)

Every route in `apps/web/app/` maps to a defined screen contract in [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) and [UX-ACCESSIBILITY.md](UX-ACCESSIBILITY.md):

| ID       | Route                                                               | Purpose                                                                                  | Access                   |
| :------- | :------------------------------------------------------------------ | :--------------------------------------------------------------------------------------- | :----------------------- |
| `SCR-01` | `/login`                                                            | Multi-provider authentication (Firebase OAuth, Email/Password, Open Signup, Invite Code) | Public                   |
| `SCR-02` | `/welcome`                                                          | First-run onboarding guide & Academy orientation                                         | Public                   |
| `SCR-03` | `/home`                                                             | Personalized learner dashboard, Daily Featured Lab, Mystery Lab CTA                      | Authenticated            |
| `SCR-04` | `/labs`                                                             | Full 31-topic OWASP/CWE lab catalog with difficulty, status, and search filters          | Authenticated            |
| `SCR-05` | `/labs/[id]`                                                        | Lab workbench: brief, launch control, flag submission, L0–L3 hints, reflection notes     | Authenticated            |
| `SCR-06` | `/labs/[id]/writeup`                                                | Official L4 structured writeup + community writeups                                      | Authenticated (unlocked) |
| `SCR-07` | `/paths/[pathId]`                                                   | Structured learning path track with sequential progress                                  | Authenticated            |
| `SCR-08` | `/progress`                                                         | 84-day activity heatmap, streak metrics, difficulty breakdown, certificates              | Authenticated            |
| `SCR-09` | `/leaderboard`                                                      | Opt-in Hall of Fame ranking                                                              | Authenticated            |
| `SCR-10` | `/profile` & `/account`                                             | Profile settings, leaderboard opt-in, API tokens, sessions, GDPR export & self-delete    | Authenticated            |
| `SCR-11` | `/u/[handle]` & `/verify/[certId]`                                  | Public learner portfolio and cryptographic certificate verification                      | Public                   |
| `SCR-12` | `/admin/*`                                                          | Operator console: users, invites, suspicious integrity queue, lab health, audit logs     | Staff only               |
| `SCR-13` | `/rules`, `/privacy`, `/terms`, `/maintenance`, `/instance-expired` | Legal compliance, rules acceptance flow, operational fallback pages                      | Public                   |

---

## 5. Target Application Attack Surfaces

Lab authors attach intentional vulnerabilities (marked `// VULN(<lab-id>): ...`) onto two realistic, multi-module business applications:

1. **Storefront App (`apps/lab-shop/`):**
   - Detailed reference: [SHOP-TEMPLATE.md](SHOP-TEMPLATE.md), [MODULES.md](MODULES.md), [THEMES.md](THEMES.md), and [specs/TEMPLATE-SHOP.md](specs/TEMPLATE-SHOP.md).
   - Available business surfaces: authentication/sessions, catalog & search, product reviews/comments, shopping cart & coupon checkout, wallet/transfers, order history & invoices, user profile/avatar, admin product/order panels, plus integrated practice tools (Webmail Inbox, Response Sandbox, Webhook Inspector).
2. **Internal Enterprise App (`apps/hr-portal/`):**
   - Detailed reference: [HR-PORTAL.md](HR-PORTAL.md) and [specs/TEMPLATE-HR.md](specs/TEMPLATE-HR.md).
   - Available business surfaces: employee directory & org chart, leave/PTO approval workflows, salary & payslip records, internal document sharing, role hierarchy (`employee -> manager -> hr_staff -> hr_admin -> vp`), and audit logs.

---

## 6. Local Setup, Deployment & Alerting Pointers

- **Run full stack locally in under 15 minutes:** see [ONBOARDING.md](ONBOARDING.md) and root [README.md](../README.md) (`npm install`, `npm run setup`, `npm run dev`).
- **Environment variables & secret ownership:** see [ENV.md](ENV.md).
- **CI/CD deployment & rollback:** see [CICD.md](CICD.md) and [runbooks/DEPLOYMENT.md](runbooks/DEPLOYMENT.md).
- **Dashboards, SLOs, and alert triage:** see [OBSERVABILITY.md](OBSERVABILITY.md) and [runbooks/README.md](runbooks/README.md).

---

## 7. Shared Platform Glossary (`DOC-006`)

| Term                    | Exact Meaning in Try2AT                                                                                                                                                                                                                |
| :---------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Class A Lab**         | Logic, access-control, injection, or client-side lab running on shared Node/Express runtime with **per-(lab, tenant) SQLite isolation**. Must NEVER allow arbitrary code execution.                                                    |
| **Class B Lab**         | RCE, OS command injection, SSTI, deserialization, or filesystem escape lab running in an **ephemeral per-user Docker container** managed by `apps/orchestrator`.                                                                       |
| **Tenant (`tenantId`)** | Cryptographically bound identifier for a learner's isolated Class A database instance, derived from the signed launch token and bound into the lab session cookie.                                                                     |
| **`MASTER_SECRET`**     | Root >=32-byte secret confined strictly to `apps/portal`. Derives per-lab `labSecret` values and signs session tokens. Never exposed to labs or clients.                                                                               |
| **`labSecret`**         | Lab-scoped HMAC key (`HMAC(MASTER_SECRET, "lab-secret:" + labId)`) supplied to Class A runtimes via `LAB_SECRETS_JSON`. Compromise of one `labSecret` affects only that single lab.                                                    |
| **Dynamic Flag**        | Per-user proof-of-exploit string `FLAG{<20 lowercase hex>}` computed at reveal time via `flagFor(labSecret, userId)`. Never hardcoded or persisted in seed databases.                                                                  |
| **Academy Chrome**      | Top utility bar injected into lab pages showing lab status, reset button, integrated tools (Webmail/Sandbox/Webhook), and return link to Portal.                                                                                       |
| **4-Stage Verifier**    | Automated lab quality gate (`cli/lab.ts verify`): (1) initial-flag-check (no flag on initial load), (2) `verify.intended.ts` (exploit succeeds), (3) `verify.negative.ts` (cross-tenant/out-of-scope blocked), (4) lint/schema checks. |
| **Capstone Lab**        | Exam-style multi-step lab with L0–L3 hints disabled, topic tags masked, and L4 writeup locked until solved.                                                                                                                            |
| **Mystery Lab**         | Practice mode (`?mystery=1`) hiding lab title, vulnerability category, and difficulty until the learner solves the challenge.                                                                                                          |
