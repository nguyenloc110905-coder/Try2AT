# Try2AT Engineering & Design Conventions

This top-level conventions guide complements [docs/repo-standards.md](docs/repo-standards.md), [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md), and [docs/VISUAL-IDENTITY.md](docs/VISUAL-IDENTITY.md).

---

## 1. Repository & Code Standards

- **Commits:** Conventional Commits 1.0 (`feat(scope): ...`, `fix(scope): ...`, `docs(scope): ...`).
- **Identifiers:** 100% technical English (`camelCase`, `PascalCase`, `UPPER_SNAKE_CASE`, `kebab-case` file names).
- **Security Invariants:** Never commit flags, secrets, or `.env` credentials; all flags derive dynamically via `flagFor(secret, userId)` in `core/crypto.ts`.
- **Lab Isolation:** Class A labs use per-tenant SQLite (`apps/lab-shop/tenant.ts`) and disable strictly the single intended vulnerability marked with `// VULN(<lab-id>): ...`.

---

## 2. Design-to-Spec Synchronization Rule (`VIS-045`)

Whenever a product specification, screen contract (`SCR-01`..`SCR-13`), theme token, or module UI changes:

1. **Update Tokens & Guidelines First:** Reflect any new semantic color, spacing, icon, or screen state in `apps/web/app/globals.css`, `docs/DESIGN-SYSTEM.md`, and `docs/VISUAL-IDENTITY.md` in the **same pull request** — never leave spec docs trailing behind code.
2. **Preserve Mode Parity & Contrast:** Every new color token MUST be added to both `:root[data-theme='dark']` and `:root[data-theme='light']` and meet WCAG 2.1 AA (`>= 4.5:1` text, `>= 3.0:1` UI elements).
3. **Never Rely on Color Alone:** Any new status badge, card state, or tier emblem MUST pair color with a distinct geometric icon or explicit text label.
4. **Keep SVG Assets Original & Lightweight:** All brand/illustration assets under `apps/web/public/brand/` and `apps/web/components/BrandIcons.tsx` MUST be original inline/local SVGs (`< 16 KB` each, zero `<script>`, zero external raster hotlinks).
5. **Verify Before Merge:** Run `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run verify`, `npm.cmd run web:build`, and `npm.cmd run check:flags` — all 5 must exit `0`.

---

## 3. Documentation Writing & Deprecation Conventions (`DOC-038`, `DOC-042`)

- **Concise & Actionable (`DOC-038`):** Write short, direct sentences describing concrete behaviors, exact commands, and explicit **non-goals** (what the system intentionally does not do).
- **Same-PR Updates (`DOC-039`):** Any PR that changes a contract, route, environment variable, or workflow MUST update the corresponding document in the same PR.
- **Mark Stale Docs Immediately (`DOC-042`):** Never leave misleading docs unmarked. Place `> [!WARNING] DEPRECATED — Superseded by [<new-doc>](<path>)` at the top of any superseded file until archived.
- **Zero Signer/Reviewer Footers:** Do not add `Signed-off-by`, `Reviewed-by`, or reviewer/signer signature lines to documentation or decision logs.

---

## 4. Definition of Ready & Definition of Done (`TEA-008`, `TEA-009`)

### Definition of Ready (`TEA-008`)

- Concrete acceptance criteria ("Done when...") are written and testable.
- Upstream blockers are resolved or cleanly isolated.
- Security/isolation impact (`Class A`/`Class B`, secrets, auth, tenant boundary) is stated.
- Scope fits within `<= 400 LOC` per PR (split `L` items before coding).

### Definition of Done — 6 Mandatory Conditions (`TEA-009`)

1. Implementation satisfies exact acceptance criteria with zero unrelated churn.
2. Automated tests verify both happy paths and negative/isolation cases.
3. Full Verification Gate exits `0` (`typecheck`, `test`, `verify`, `check:flags`, `check:security`, and `web:build` when `apps/web` changes).
4. Zero regressions against [docs/INVARIANTS.md](docs/INVARIANTS.md).
5. Specs, OpenAPI, or guides are updated in the same PR.
6. Code review completed with zero unresolved `[blocking]` comments.
