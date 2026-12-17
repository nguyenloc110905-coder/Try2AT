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
