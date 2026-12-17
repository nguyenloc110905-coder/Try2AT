# Changelog

All notable milestones of the **Try2AT Web Security Academy** platform are documented in this file following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) conventions.

---

## [4.0.0] — Schema v4, VPS-Less Serverless, Hardening & Governance

### Added

- **VPS-Less Class A Serverless Adapter:** `apps/lab-shop/serverless.ts` enabling stateless Cloud Functions / Cloud Run hosting for Class A labs without dedicated VPS instances.
- **Documentation Hub & Guides:** Indexed `docs/README.md`, `docs/ARCHITECTURE.md`, `docs/guides/LEARNER-GUIDE.md`, `docs/guides/INSTRUCTOR-GUIDE.md`, `docs/guides/LAB-AUTHORING-GUIDE.md`.
- **Legal, Privacy & Compliance Suite:** Public `/terms`, enhanced `/privacy` (Schema v4 inventory, retention schedule, instructor visibility notice, strictly essential cookie disclosure), interactive `/rules` acceptance flow, optional `REQUIRE_RULES_ACCEPTANCE=1` server gate, and `docs/legal/` policy suite.
- **Engineering & Content Governance:** `docs/governance/ENGINEERING-WORKFLOW.md` and `docs/governance/CONTENT-GOVERNANCE.md`.
- **Automated Documentation & Legal Integrity Tests:** `core/docs-legal.test.ts` validating doc link integrity, zero signer/reviewer lines, zero hardcoded flags in docs, zero real PII in seed data, and public legal route availability.
- **Observability & Security Gates:** `cli/security-check.ts`, `deploy/scripts/preflight-check.ts`, structured JSON logs, Prometheus-style metrics, and full operational runbook suite (`docs/runbooks/`).

---

## [3.0.0] — Commercial Academy Portal, Analytics & Multi-Theme Storefronts

### Added

- **31-Topic OWASP / CWE / API / LLM / MCP Catalog:** Full searchable catalog with difficulty filters (`Apprentice`, `Practitioner`, `Expert`), Daily Featured Lab, and Mystery Lab Challenge (`?mystery=1`).
- **Progress Analytics & Verifiable Certificates:** 84-day activity heatmap, learning streaks, weekly goals, Learning Paths (`/paths/[pathId]`), downloadable PDF certificates, and public `/verify/[certId]` verification.
- **Hall of Fame & Public Profiles:** Opt-in `/leaderboard`, public portfolios `/u/[handle]`, bookmarks, API token management, active session revocation, GDPR JSON export (`GET /api/me/export`), and account self-deletion (`DELETE /api/me`).
- **Admin Console (`/admin`):** User management, formula-safe CSV exports, invite management, neutral academic integrity queue (`/admin/suspicious`), lab health checks, and immutable audit logs.
- **Multi-Theme Storefronts & Practice Tools:** Distinct storefront themes (`MiniMart`, `VoltTech`, `LinenLoom`, `PageTurn`, `TradeHub`, `HubMarket`) and integrated Webmail, Response Sandbox, and Webhook Inspector tools.

---

## [2.0.0] — Class B Orchestrator, HR Portal, Progressive Hints & Anti-Cheat

### Added

- **Class B Container Orchestrator (`apps/orchestrator/`):** Queueing, resource quotas, idle reaping, hardened non-root containers, and static `/instance-expired` fallback.
- **Second Target Application (`apps/hr-portal/`):** Enterprise HR portal (Meridian Corp) with multi-tier RBAC, org chart, leave approvals, and payroll attack surfaces.
- **Progressive Hints (`L0–L4`) & Reflection Notes:** Anti-spoiler linter (`cli/lab-hints-lint.ts`), capstone masking, and L4 writeup unlock rules.
- **Multi-Lab Hub & Firebase Suite:** Single-port Multi-Lab Hub (`:4100`), Firebase Auth multi-provider login, deny-all `firestore.rules`, and Firestore emulator test suite.

---

## [1.0.0] — Core Monorepo, Flag Cryptography & Class A Tenant Isolation

### Added

- **Monorepo Foundation:** `core/`, `apps/portal/`, `apps/web/`, `apps/lab-shop/`, `cli/`, `labs/` on Node 24 LTS + TypeScript + npm workspaces.
- **Hierarchical HMAC-PRF Flag System:** Dynamic `FLAG{<20 hex>}` derivation (`core/crypto.ts`), constant-time verification, and `npm run check:flags` static security scanner.
- **Per-Tenant SQLite Isolation:** Isolated SQLite database per `(lab, tenant)` with HMAC-signed launch token binding.
- **4-Stage Lab Verifier:** `initial-flag-check`, `verify.intended.ts`, `verify.negative.ts`, and `lab.yaml` schema validation.
