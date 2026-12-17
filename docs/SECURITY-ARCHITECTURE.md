# Try2AT Platform Security Architecture & Threat Model

Comprehensive defensive architecture, HTTP header policy, trust boundaries, secret management, threat models, vulnerability parity audit, and verification matrix for all 12 platform invariants (`SEC-001` – `SEC-060`).

---

## 1. Defense-in-Depth HTTP Security Headers (`SEC-001` – `SEC-008`)

Enforced consistently across three layers:

1. **Portal API (`apps/portal/security-headers.ts`)** — mounted globally in `apps/portal/app.ts`.
2. **Next.js Frontend (`apps/web/next.config.mjs`)** — applied to `/:path*`.
3. **Edge / Hosting (`firebase.json`, `deploy/Caddyfile.production`)** — edge TLS termination & HTTP→HTTPS redirect (`SEC-004`).

| Header                         | Policy Value                                                                                                                                                                                                                                          | Controls                                                      |
| :----------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------ |
| `X-Frame-Options`              | `DENY` (Portal & Next.js)                                                                                                                                                                                                                             | `SEC-001` Anti-clickjacking                                   |
| `X-Content-Type-Options`       | `nosniff`                                                                                                                                                                                                                                             | `SEC-002` Anti-MIME sniffing                                  |
| `Referrer-Policy`              | `strict-origin-when-cross-origin`                                                                                                                                                                                                                     | `SEC-003` Never leaks URL paths/queries to external origins   |
| `Strict-Transport-Security`    | `max-age=31536000; includeSubDomains` (TLS / prod)                                                                                                                                                                                                    | `SEC-004` Forces HTTPS                                        |
| `Content-Security-Policy`      | Portal API: `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'` <br> Web App: strict `'self'` + Firebase Auth popup origins + `object-src 'none'; frame-ancestors 'none'`. Supports `CSP_REPORT_ONLY=1` rollout toggle. | `SEC-005`, `SEC-006`, `SEC-007`                               |
| `Permissions-Policy`           | `camera=(), microphone=(), geolocation=()`                                                                                                                                                                                                            | `SEC-008` Disables unused browser sensors                     |
| `Cross-Origin-Resource-Policy` | `same-origin` (`cross-origin` only on public certificate verify / avatar routes)                                                                                                                                                                      | Cross-origin resource isolation                               |
| `Cross-Origin-Opener-Policy`   | `same-origin-allow-popups` (Web App)                                                                                                                                                                                                                  | Protects browsing context while allowing Firebase Auth popups |

---

## 2. Cookie Isolation, Domain Separation, CSRF & Input Hardening (`SEC-009` – `SEC-022`, `SEC-029`)

- **Cookie Attributes (`SEC-009`)**: Session cookie `psess` is signed with HMAC-SHA256 (`core/crypto.ts`), scoped `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` in production (`cfg.secureCookies`).
- **Portal vs Lab Domain Separation (`SEC-010`, `SEC-029`)**:
  - Portal runs on a completely separate registrable domain (e.g. `academy.try2at.dev`) from Lab instances (e.g. `*.try2at-labs.net`).
  - Because they share no parent eTLD+1, Portal session cookies (`psess`) are **never** transmitted to any lab subdomain even if a learner triggers XSS inside an intentional lab.
- **CSRF Protection (`SEC-011`)**: `csrf(cfg)` in `apps/portal/http.ts` enforces both custom header `X-Requested-With: fetch` AND strict `Origin`/`Referer` matching `cfg.webOrigin` on every state-changing `/api` route. Service-to-service routes (`/api/internal/*`, `POST /api/labs/:id/steps`) never accept session cookies and authenticate strictly via `X-Internal-Key`.
- **Schema Validation & Body Limits (`SEC-012`, `SEC-013`)**:
  - Every API route validates input with strict Zod schemas (`parse()` in `apps/portal/http.ts`).
  - Early body-size rejection before full buffering: **32 KB** global JSON cap, **16 KB** on lab reflection notes (`413 payload_too_large`).
- **XSS / Markdown / Open Redirect / Path Traversal (`SEC-014` – `SEC-017`)**:
  - `apps/web/components/Markdown.tsx` renders safe React nodes with **zero `dangerouslySetInnerHTML`** (enforced statically by `cli/security-check.ts` and `apps/web/ux-design.test.ts`).
  - Redirect targets (`apps/web/middleware.ts`, `next` parameter) only permit relative paths beginning with single `/` (blocking `//`, `\`, and `http(s)://`).
  - User input is never interpolated into filesystem paths; lab IDs are validated against the loaded catalog allowlist.
- **Multi-Layer Rate Limiting & Anti-Enumeration (`SEC-018` – `SEC-022`)**:
  - Layer 1 (Edge/Proxy): Caddy / Cloud Armor rate limits per IP before requests reach Node.js (`SEC-018`).
  - Layer 2 (Application): `checkRateLimit()` enforces per-user and per-IP windows on flag submissions, lab launches/resets, notes, and unauthenticated endpoints (`/api/login`, `/api/auth/social`, invite claim) with `X-RateLimit-*` and `Retry-After` headers (`SEC-019`, `SEC-020`).
  - **Invite-Code Entropy (`SEC-021`)**: Admin-generated invite codes use >= 128 bits of CSPRNG entropy (`randomBytes(16)` / base64url) combined with IP rate-limiting (10 req / 15 min), making offline or online brute force computationally infeasible ($> 10^{30}$ years).
  - **Anti-Account Enumeration (`SEC-022`)**: Auth, invite, and error responses return uniform canonical codes (`invalid_invite`, `invalid_identity`) without revealing whether an email or account exists.

---

## 3. Secret Inventory, Least Privilege & Rotation Schedule (`SEC-023` – `SEC-028`, `SEC-059`)

### 3.1 Complete Secret Inventory (`SEC-023`)

| Secret Name                     | Scope / Owner                           | Storage                                                                      | Rotation Cadence (`SEC-028`)                                                     |
| :------------------------------ | :-------------------------------------- | :--------------------------------------------------------------------------- | :------------------------------------------------------------------------------- |
| `MASTER_SECRET`                 | Portal API ONLY                         | GCP Secret Manager / Prod Env                                                | 180 days (or immediate on suspected leak) via dual-key `PREVIOUS_MASTER_SECRETS` |
| `INTERNAL_API_KEY`              | Portal ↔ Orchestrator / Metrics Scraper | GCP Secret Manager                                                           | 90 days via dual-key `PREVIOUS_INTERNAL_API_KEYS` (distinct per env: `SEC-032`)  |
| `LAB_SECRET` (per lab)          | Single Lab Container ONLY               | Derived at launch (`labSecret(MASTER, labId, keyVersion)`)                   | On-demand per lab via `LAB_KEY_VERSIONS` (`FLG-044`)                             |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Portal Backend / Cloud Functions        | GCP Secret Manager / Workload Identity                                       | 90 days (prefer keyless ADC / Workload Identity)                                 |
| Backup Encryption Key (KMS)     | Off-site Firestore Backup Encryption    | Isolated GCP KMS project (separate from backup bucket: `SEC-055`, `SEC-056`) | Annual KMS key auto-rotation                                                     |

### 3.2 Access Control & Offboarding (`SEC-024` – `SEC-026`, `SEC-059`)

- **Service Account Least Privilege (`SEC-024`)**: Portal SA holds only `roles/datastore.user` and Firebase Auth Admin claim scope — no `Editor`/`Owner`, no IAM admin, no GCS backup key access.
- **Quarterly Access Audit (`SEC-025`, `SEC-059`)**: Conducted on the 1st business week of Q1/Q2/Q3/Q4 reviewing GitHub repo collaborators, Firebase/GCP IAM bindings, VPS SSH authorized_keys, DNS registrar access, and alert channel membership.
- **Member Offboarding Checklist (`SEC-026`)**: Revoke within 24 hours of departure:
  1. GitHub repository & organization access.
  2. Firebase / GCP IAM roles & active tokens.
  3. VPS SSH keys & bastion access.
  4. Domain / DNS registrar & Cloudflare/Caddy credentials.
  5. Ops alert channels & secret manager read grants; rotate any shared secrets the departing member accessed.

---

## 4. Trust Boundaries & Portal Vulnerability Parity (`SEC-030` – `SEC-034`)

- **Zero Portal Credentials in Lab Containers (`SEC-030`)**: Lab containers receive ONLY their scoped `LAB_SECRET` — never `MASTER_SECRET`, `INTERNAL_API_KEY`, or Firebase Admin credentials (verified by `cli/check-flag-security.ts`).
- **Untrusted Lab Boundary (`SEC-031`)**: Portal treats all inbound calls from labs/orchestrator (`/api/internal/*`, `POST /api/labs/:id/steps`) as untrusted input — enforcing `requireInternalKey`, strict Zod schemas (`StepBody.strict()`), and optional private-network IP restriction (`INTERNAL_REQUIRE_PRIVATE_IP=1`, `SEC-033`).
- **Environment Key Separation (`SEC-032`)**: Dev, staging, and production use independent `MASTER_SECRET` and `INTERNAL_API_KEY` values; `assertSafeEnvironment()` blocks non-prod runtimes from connecting to production Firebase projects.
- **Portal Vulnerability Parity Audit (`SEC-034`)**: Every vulnerability class taught in the Try2AT curriculum is explicitly mitigated on the Portal:
  - _IDOR / Broken Access Control_: `uid` derived solely from verified `psess` / API token (`requireAuth`), never request params; staff routes enforce `requireStaff`.
  - _SQLi / NoSQLi_: Zero SQL in Portal; all Firestore queries go through typed `PortalStore` + `core/store-codec.ts` Zod validation.
  - _XSS_: React escaping + zero `dangerouslySetInnerHTML` + strict CSP.
  - _CSRF_: Custom header + Origin/Referer check + `SameSite=Lax`.
  - _SSRF / Open Redirect_: Outbound calls use fixed configured `orchestratorUrl` with `fetchWithTimeout`; redirects restricted to single-slash relative paths.
  - _Mass Assignment_: Strict Zod schemas strip unknown fields; role mutations isolated to `requireStaff` admin endpoints.

---

## 5. Threat Models & Offensive Testing (`SEC-035` – `SEC-041`)

### 5.1 Portal Threat Model (`SEC-035`)

- **Adversaries**: Curious/adversarial learners attempting to steal flags without solving labs, escalate to `staff`, read other learners' PII, or farm leaderboard XP.
- **Controls**: Admin-SDK-only Firestore (`firestore.rules` deny-all), HMAC-derived on-demand flags (`core/crypto.ts`), constant-time `safeEqual`, custom-claims RBAC, CSRF + strict CSP, rate limiting, and `reviewQueue` cross-user flag sharing detection.
- **Accepted Residual Risk**: Authenticated learners can view public leaderboard handles of opted-in learners; mitigated by opt-in privacy controls (`leaderboardOptIn`).

### 5.2 Lab Tier Threat Model (`SEC-036`)

- **Adversaries**: Learners executing arbitrary payloads inside intentional vulnerability labs (including Class B RCE / SSRF labs) attempting container escape, lateral movement to other tenants, or cloud metadata theft (`169.254.169.254`).
- **Controls**: Non-root containers (`USER node` / `botuser`), `--read-only` rootfs, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, custom seccomp profile (`deploy/isolation/seccomp-lab.json`), `--pids-limit`, memory/CPU cgroups, `--network=lab-isolated` (zero internet/metadata egress), per-tenant SQLite isolation in Class A (`verify.negative.ts`).

### 5.3 Infrastructure Threat Model (`SEC-037`)

- **Adversaries**: External internet scanners, supply-chain attackers, credential stuffing bots, or DDoS against Firebase/VPS.
- **Controls**: Pinned container base images (`SEC-052`), pinned npm lockfile (`SEC-049`), weekly dependency/container scans (`SEC-047`, `SEC-051`), private internal network for orchestrator (`SEC-033`), encrypted off-site backups with separated KMS keys (`SEC-055`, `SEC-056`), zero production data on developer machines (`SEC-054`).

### 5.4 Review Cadence & Red-Team Drills (`SEC-038` – `SEC-041`)

- Threat models are re-reviewed at every major stage gate (`SEC-038`).
- Internal red-team exercises test Portal RBAC/CSRF/injection (`SEC-039`) and Lab container escape/cross-tenant isolation via `deploy/isolation/Dockerfile.probe` (`SEC-040`).
- External independent security review (`SEC-041`) is scheduled prior to public GA launch; all findings are tracked to closure before release.

---

## 6. Supply Chain & Data Handling Standards (`SEC-047` – `SEC-056`)

- **Dependency Scanning & SLA (`SEC-047`, `SEC-048`)**: Weekly `npm audit` + Dependabot/CI workflow. Remediation SLAs: Critical **48h**, High **7 days**, Medium **30 days**, Low **90 days**.
- **Pinned Versions & New Dependency Policy (`SEC-049`, `SEC-050`)**: `package-lock.json` is committed and installed via `npm ci`. Adding any new runtime dependency requires justification, OSI-compatible license check, maintenance/reputation audit, and bundle/attack-surface review.
- **Container Image Scanning & Pinning (`SEC-051`, `SEC-052`)**: All Dockerfiles pin exact base versions (e.g. `node:24.12.0-slim`, `alpine:3.21.3` — zero `:latest` tags, enforced by `cli/security-check.ts`); Trivy scans every changed image in CI.
- **No Production Data on Local Machines (`SEC-054`)**: Developers MUST NEVER copy production Firestore exports or user PII to local laptops. Debugging uses synthetic fixtures (`core/test-fixtures.ts`) and Firebase Emulator Suite (`npm run emulator`).
- **Backup Encryption & Key Separation (`SEC-055`, `SEC-056`)**: Scheduled Firestore exports are encrypted with a dedicated CMEK/KMS key stored in a separate GCP project/vault with restricted IAM access.

---

## 7. Twelve Invariants Verification Matrix (`SEC-058`)

| #   | Invariant (`docs/INVARIANTS.md`)                                  | Automated Verification / Enforcement                                                                |
| :-- | :---------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------- |
| 1   | Never store flags anywhere; derive via `flagFor()`                | `npm run check:flags` (`FLG-039`, `FLG-040`), `core/flag-system.test.ts`                            |
| 2   | Separate `MASTER_SECRET` & `labSecret`                            | `npm run check:flags` (`FLG-036`), `deploy/docker-compose.yml` scan                                 |
| 3   | Per-tenant isolation on all data paths                            | `apps/lab-shop/tenant-isolation.test.ts`, `labs/*/verify.negative.ts`                               |
| 4   | Class A vs Class B separation                                     | `core/spec.test.ts`, `apps/orchestrator/isolation.test.ts`                                          |
| 5   | Disable only the single intended protection                       | `npm run verify` (`verify.intended.ts` + `verify.negative.ts`)                                      |
| 6   | Never import server-only modules into `apps/web`                  | ESLint `no-restricted-imports`, `core/client-boundary.test.ts`, `npm run check:flags`               |
| 7   | All Firestore access through `PortalStore`; deny-all client rules | `firestore.rules`, `npm run check:security`, `core/firebase-config.test.ts`                         |
| 8   | CSRF protection & HttpOnly/SameSite session cookies               | `apps/portal/http.ts`, `apps/portal/observability-security.test.ts`, `apps/portal/auth-e2e.test.ts` |
| 9   | Validate all inputs (Zod), store codecs, safe Markdown            | `core/store-codec.test.ts`, `apps/web/ux-design.test.ts`, `npm run check:security`                  |
| 10  | Hide unverified labs in production                                | `apps/portal/labs-service.ts`, `apps/portal/portal.test.ts`                                         |
| 11  | Detect cross-user flags without auto-punishing                    | `apps/portal/hints-anticheat.test.ts`, `core/crypto.ts`                                             |
| 12  | Both `verify.intended` and `verify.negative` green                | `npm run verify` (`cli/lab.ts verify --all`)                                                        |

---

## 8. Stage-Gate Security Review Checklist & Audit Log (`SEC-057`, `SEC-060`)

Before promoting any release to production:

- [ ] `npm run typecheck` passes with 0 errors.
- [ ] `npm test` passes 100% (including `apps/portal/observability-security.test.ts`).
- [ ] `npm run verify` passes 100% for all published labs (intended + negative).
- [ ] `npm run check:flags` passes with 0 violations.
- [ ] `npm run check:security` passes with 0 violations.
- [ ] `npm run web:build` succeeds cleanly with production security headers.
- [ ] `firestore.rules` and `storage.rules` verified deny-by-default.
- [ ] New secrets added to Section 3.1 inventory; zero secrets in logs or repo.

### Recorded Security Review Log (`SEC-060`)

| Date       | Stage Gate                 | Scope Reviewed                                                                                                                      | Automated Checks                                                            | Result |
| :--------- | :------------------------- | :---------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------- | :----- |
| 2026-12-17 | Stage 3 Platform Hardening | HTTP headers, CSP, CSRF, body limits, logger redaction, Prometheus metrics auth, Firebase rules, container hardening, 12 invariants | `typecheck`, `test`, `verify`, `check:flags`, `check:security`, `web:build` | Pass   |
