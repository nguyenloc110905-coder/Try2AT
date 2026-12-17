# Try2AT Documentation Hub (`docs/`)

Central index for all architecture specs, security boundaries, guides, legal policies, engineering governance SOPs, curriculum references, and operational runbooks for **Try2AT Web Security Academy** (`DOC-043`).

---

## Quick Start by Role

| Role                      | Start Here                                                                                                                                                        |
| :------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Learner**               | [Learner Guide](guides/LEARNER-GUIDE.md) · [How Labs Work (VN)](hoc-vien/nen-tang-hoat-dong-the-nao.md) · [Flags Guide (VN)](hoc-vien/flag-la-gi-va-nop-o-dau.md) |
| **Lab Author**            | [Lab Authoring Guide](guides/LAB-AUTHORING-GUIDE.md) · [Content Governance](governance/CONTENT-GOVERNANCE.md) · [12 Invariants](INVARIANTS.md)                    |
| **Engineer**              | [Onboarding](ONBOARDING.md) · [Architecture](ARCHITECTURE.md) · [Engineering Workflow](governance/ENGINEERING-WORKFLOW.md) · [Structure](STRUCTURE.md)            |
| **Instructor / Operator** | [Instructor Guide](guides/INSTRUCTOR-GUIDE.md) · [Runbook Index](runbooks/README.md) · [Observability](OBSERVABILITY.md)                                          |
| **Legal / Compliance**    | [Privacy Policy](legal/PRIVACY-POLICY.md) · [Terms & Rules](legal/TERMS-AND-RULES.md) · [Data Retention & GDPR](legal/DATA-RETENTION-AND-GDPR.md)                 |

---

## 1. Getting Started & Repository Standards

- [ONBOARDING.md](ONBOARDING.md) — Local environment setup for new contributors (zero Google/Firebase account required)
- [STRUCTURE.md](STRUCTURE.md) — Monorepo directory tree, package boundaries, and file placement rules
- [repo-standards.md](repo-standards.md) — Conventional Commits, branch naming, file/code naming, and quality gates
- [BRANCH-PROTECTION.md](BRANCH-PROTECTION.md) — Branch protection rules and merge controls
- [ENV.md](ENV.md) — Complete environment variable catalog, defaults, and secret ownership
- [04-DECISIONS.md](04-DECISIONS.md) — Append-only Architecture Decision Log (ADR)
- [CHANGELOG.md](CHANGELOG.md) — Platform release history (`v1.0` – `v4.0`)

---

## 2. Role Guides (`docs/guides/` & `docs/hoc-vien/`)

- [guides/LEARNER-GUIDE.md](guides/LEARNER-GUIDE.md) — Onboarding, VPS-less isolated labs, Academy Chrome, built-in tools, progressive hints & certificates
- [guides/INSTRUCTOR-GUIDE.md](guides/INSTRUCTOR-GUIDE.md) — Admin console (`/admin`), invite management, neutral integrity triage, lab health & maintenance mode
- [guides/LAB-AUTHORING-GUIDE.md](guides/LAB-AUTHORING-GUIDE.md) — End-to-end lab authoring: scaffolding, `lab.yaml`, `// VULN(...)`, 4-stage verifier, hints `L0–L4`, themes & modules
- [hoc-vien/nen-tang-hoat-dong-the-nao.md](hoc-vien/nen-tang-hoat-dong-the-nao.md) — Hướng dẫn học viên: cách nền tảng và phiên cô lập hoạt động
- [hoc-vien/flag-la-gi-va-nop-o-dau.md](hoc-vien/flag-la-gi-va-nop-o-dau.md) — Hướng dẫn học viên: nhận biết và nộp flag động

---

## 3. Architecture, Security & Data Model

- [INVARIANTS.md](INVARIANTS.md) — **12 Security Invariants** (mandatory reading before changing code)
- [ARCHITECTURE.md](ARCHITECTURE.md) — Complete commercial platform architecture, trust boundaries, VPS-less topology, screen map & glossary
- [ARCHITECTURE-EXTENDED.md](ARCHITECTURE-EXTENDED.md) — Extended subsystem topology (Portal, Web, Multi-Lab Hub, Orchestrator, Serverless)
- [SECURITY-ARCHITECTURE.md](SECURITY-ARCHITECTURE.md) — Threat model, defense-in-depth controls, and static security verification
- [FLAG-SYSTEM.md](FLAG-SYSTEM.md) — Hierarchical HMAC-PRF flag derivation, constant-time verification, and secret boundaries
- [TENANT-ISOLATION.md](TENANT-ISOLATION.md) — Class A per-tenant SQLite hard/soft boundary model
- [ISOLATION.md](ISOLATION.md) — Class B container sandboxing layers and resource containment
- [ORCHESTRATOR.md](ORCHESTRATOR.md) — Class B container orchestrator lifecycle, queue, and reaper
- [AUTH-RBAC.md](AUTH-RBAC.md) — Authentication providers, session cookies, API tokens, and RBAC rules
- [ANTI-CHEAT.md](ANTI-CHEAT.md) — Neutral integrity telemetry signals and human review workflow
- [API-CONTRACT.md](API-CONTRACT.md) — REST API contract between `apps/web` and `apps/portal` ([openapi.json](openapi.json))
- [INTERNAL-CONTRACTS.md](INTERNAL-CONTRACTS.md) — Internal service-to-service contracts (`INTERNAL_API_KEY`)
- [DATA-MODEL.md](DATA-MODEL.md) — Schema v4 collections (`PortalStore` Memory & Firestore adapters)
- [FIREBASE-SETUP.md](FIREBASE-SETUP.md) — Firebase Auth, deny-all `firestore.rules` rationale, TTL indexes & Emulator Suite

---

## 4. Lab Specifications, Surfaces & Design System

- [LAB-SPEC.md](LAB-SPEC.md) — Lab directory contract and template overview
- [LAB-CONTRACT.md](LAB-CONTRACT.md) — `@try2at/lab-contract` TypeScript runtime contract
- [LAB-VERIFIER.md](LAB-VERIFIER.md) — 4-stage automated verification runner
- [HINT-SYSTEM.md](HINT-SYSTEM.md) — Progressive `L0–L4` hint specification and anti-spoiler rules
- [HINTS-SYSTEM.md](HINTS-SYSTEM.md) — Progressive hints unlock mechanics and reflection notes
- [LAB-ACTIVITY.md](LAB-ACTIVITY.md) — Heartbeat active-time tracking and learning analytics
- [CAPSTONE.md](CAPSTONE.md) — Exam-style capstone lab rules and masking
- [SHOP-TEMPLATE.md](SHOP-TEMPLATE.md) — `apps/lab-shop` storefront attack surface reference
- [MODULES.md](MODULES.md) — Storefront business modules (orders, wallet, reviews, checkout, admin)
- [THEMES.md](THEMES.md) — Multi-theme storefront system and WCAG contrast standards
- [HR-PORTAL.md](HR-PORTAL.md) — `apps/hr-portal` internal enterprise app attack surface
- [ADMIN-BOT.md](ADMIN-BOT.md) — Automated victim/admin browser bot for XSS/CSRF labs
- [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) — UI tokens, typography, and component primitives
- [VISUAL-IDENTITY.md](VISUAL-IDENTITY.md) — Brand emblems, SVG standards, and light/dark parity
- [UX-ACCESSIBILITY.md](UX-ACCESSIBILITY.md) — WCAG 2.1 AA accessibility & keyboard navigation spec
- [curriculum/ch01-foundations.md](curriculum/ch01-foundations.md) — Chapter 1 foundations curriculum map
- [curriculum/ch02-auth-and-logic.md](curriculum/ch02-auth-and-logic.md) — Chapter 2 authentication, MFA state machines, OAuth & atomic logic guide
- [curriculum/ch03-data-and-query-safety.md](curriculum/ch03-data-and-query-safety.md) — Chapter 3 parameterized queries, filter scope authorization & data safety guide
- [curriculum/ch04-client-and-browser-defense.md](curriculum/ch04-client-and-browser-defense.md) — Chapter 4 Same-Origin Policy, CORS allowlists, CSP, cookies, encoding & CSRF defense guide
- [curriculum/ch05-api-and-modern-apps.md](curriculum/ch05-api-and-modern-apps.md) — Chapter 5 REST/GraphQL authorization, OpenAPI hygiene, file uploads & AI tool-gateway defense guide
- Formal specs: [specs/LAB-APP-CONTRACT.md](specs/LAB-APP-CONTRACT.md) · [specs/LAB-ISOLATION-BOUNDARY.md](specs/LAB-ISOLATION-BOUNDARY.md) · [specs/TEMPLATE-SHOP.md](specs/TEMPLATE-SHOP.md) · [specs/TEMPLATE-HR.md](specs/TEMPLATE-HR.md) · [specs/TEMPLATE-BLOG.md](specs/TEMPLATE-BLOG.md)

---

## 5. Infrastructure, QA & Operational Runbooks (`docs/runbooks/`)

- [ZERO-COST-DEPLOY.md](ZERO-COST-DEPLOY.md) — Zero-cost production deployment guide (Vercel Free + Render Free + Firebase Spark)
- [INFRASTRUCTURE.md](INFRASTRUCTURE.md) — Cloud & VPS infrastructure architecture
- [CICD.md](CICD.md) — CI/CD pipelines, staging/production deploys, and rollback strategy
- [OBSERVABILITY.md](OBSERVABILITY.md) — Structured logging, metrics, SLOs, and alerting rules
- [QA-STRATEGY.md](QA-STRATEGY.md) — Unit, integration, E2E, load, and security verification pyramid
- [runbooks/README.md](runbooks/README.md) — **Master Runbook Index** (<60s incident lookup)
  - [runbooks/INCIDENT-RESPONSE.md](runbooks/INCIDENT-RESPONSE.md) — Triage, severity levels, portal/lab/container/host playbooks
  - [runbooks/DEPLOYMENT.md](runbooks/DEPLOYMENT.md) — Deployment, rollback & rebuild from scratch
  - [runbooks/BACKUP-RESTORE.md](runbooks/BACKUP-RESTORE.md) — Backup & Firestore disaster recovery
  - [runbooks/SECRET-LEAK.md](runbooks/SECRET-LEAK.md) — Emergency rotation for `MASTER_SECRET`, `labSecret`, SA keys
  - [runbooks/DISK-FULL.md](runbooks/DISK-FULL.md) — Disk exhaustion and container cleanup

---

## 6. Legal, Privacy & Compliance (`docs/legal/`)

- [legal/PRIVACY-POLICY.md](legal/PRIVACY-POLICY.md) — Schema v4 personal data inventory, minimization audit, instructor visibility & cookie disclosure
- [legal/TERMS-AND-RULES.md](legal/TERMS-AND-RULES.md) — Authorized sandbox scope, portal out-of-scope, collaboration boundary, enforcement & rules versioning
- [legal/DATA-RETENTION-AND-GDPR.md](legal/DATA-RETENTION-AND-GDPR.md) — Retention windows, scheduled purges, GDPR export/deletion, 72h breach notification & stage checklists
- [legal/LICENSES-AND-ATTRIBUTION.md](legal/LICENSES-AND-ATTRIBUTION.md) — MIT license rationale, dependency allowlist, SVG/font provenance, contributor IP & synthetic seed policy

---

## 7. Engineering & Content Governance (`docs/governance/`)

- [governance/ENGINEERING-WORKFLOW.md](governance/ENGINEERING-WORKFLOW.md) — Topic ownership, 5-state board, WIP limits, PR <=400 LOC, DoR/DoD, cadence, onboarding & change governance
- [governance/CONTENT-GOVERNANCE.md](governance/CONTENT-GOVERNANCE.md) — Lab lifecycle, proposal rubric, external contribution review & telemetry calibration

---

## 8. Documentation Freshness & Review Policy (`DOC-040` – `DOC-042`)

- **Automated Link Integrity (`DOC-040`):** `core/docs-legal.test.ts` runs in CI on every PR to verify every indexed path and relative `.md` link resolves cleanly on disk.
- **Stage-Gate Review (`DOC-041`):** At each stage gate, documentation owners audit architecture specs, runbooks, and legal policies against running code.
- **Stale / Deprecated Marking (`DOC-042`):** Outdated documents MUST immediately receive a top banner (`> [!WARNING] DEPRECATED: Superseded by <link>`) rather than remaining unmarked.

---

> Root repository files: [README.md](../README.md) · [CONTRIBUTING.md](../CONTRIBUTING.md) · [CONVENTIONS.md](../CONVENTIONS.md) · [SECURITY.md](../SECURITY.md) · [LICENSE](../LICENSE)
