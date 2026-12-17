# Open-Source Licenses, Asset Provenance & Synthetic Seed Data Policy

Licensing compliance, third-party dependency verification, media/font attribution, contributor IP conventions, and synthetic seed data rules for **Try2AT Web Security Academy** (`LEG-020` – `LEG-025`, `LEG-027` – `LEG-029`).

---

## 1. Project License Selection (`LEG-020`)

- **Selected License:** **MIT License** (see root [`LICENSE`](../../LICENSE)).
- **Rationale:** MIT is permissive, widely understood by academic institutions and enterprise security teams, compatible with all runtime dependencies (`express`, `next`, `react`, `firebase`, `better-sqlite3`, `yaml`, `zod`), and removes legal friction for educational adoption and community lab contributions.

---

## 2. Approved Third-Party Dependency License Policy (`LEG-021`, `LEG-022`)

### Approved License Allowlist

Only dependencies licensed under the following SPDX identifiers are permitted in production or development bundles without explicit legal exception:

- `MIT`
- `ISC`
- `BSD-2-Clause`
- `BSD-3-Clause`
- `Apache-2.0`
- `0BSD`
- `CC0-1.0`
- `Unlicense`
- `Python-2.0` / `Zlib` (for low-level native build toolchains)

Copyleft licenses that impose incompatible distribution terms (`GPL-*`, `AGPL-*`, `SSPL-*`) are **not permitted** in runtime dependencies.

### Direct Production Dependency Audit (`package.json`)

| Package                       | License    | Status   |
| :---------------------------- | :--------- | :------- |
| `better-sqlite3`              | MIT        | Approved |
| `express`                     | MIT        | Approved |
| `firebase` / `firebase-admin` | Apache-2.0 | Approved |
| `next`                        | MIT        | Approved |
| `react` / `react-dom`         | MIT        | Approved |
| `yaml`                        | ISC        | Approved |
| `zod`                         | MIT        | Approved |

CI security workflows (`.github/workflows/security-audit.yml`) and `npm audit` verify dependency health on every PR and nightly schedule.

---

## 3. Visual Assets & Typography Provenance (`LEG-023`, `LEG-024`)

- **Visual Assets & Icons (`LEG-023`):** All brand marks, topic emblems, tier badges, storefront logos, and illustrations under `apps/web/public/brand/`, `apps/web/components/BrandIcons.tsx`, and `apps/lab-shop/themes/` are **100% original inline/local SVGs** authored specifically for Try2AT (each `< 16 KB`, zero external raster hotlinks, zero third-party stock photography).
- **Typography (`LEG-024`):** UI typography relies on clean system UI sans-serif/monospace font stacks and open-licensed fonts (`Inter` / `JetBrains Mono`, SIL Open Font License 1.1) — fully permitted for commercial and educational web embedding without per-seat royalties.

---

## 4. Contributor Content Ownership (`LEG-025`)

By submitting a Pull Request (code, lab content, documentation, or themes) to Try2AT:

- Contributors retain copyright to their original work and grant the project a perpetual, worldwide, royalty-free license under the repository's **MIT License** ("inbound = outbound").
- Contributors affirm that all submitted lab writeups, hints, and curriculum material are **100% original** and do not copy proprietary training content from third-party academies (see [CONTRIBUTING.md](../../CONTRIBUTING.md)).

---

## 5. Synthetic Seed Data Policy & Audit (`LEG-027`, `LEG-028`, `LEG-029`)

To guarantee zero real personal data (PII) ever enters lab databases, screenshots, or unit tests:

### Mandatory Rules for Safe Sample Data (`LEG-029`)

1. **Reserved Synthetic Domains Only:** Every seeded email address MUST use reserved non-routable/fictional domains (`.local`, `.test`, `.example`, or `.corp` such as `@minimart.local`, `@volttech.local`, `@meridian.corp`). Consumer providers (`@gmail.com`, `@yahoo.com`, `@hotmail.com`, `@outlook.com`) are strictly forbidden.
2. **Fictional Personas Only:** Use clearly synthetic characters (e.g., `Alice Chen`, `Bob`, `Elena Rostova`, `Marcus Vance`). Never copy real employee, student, or customer records.
3. **Synthetic Identifiers:** Order numbers, phone numbers (`555-01xx`), and addresses must follow RFC 2606 / NANP fictional ranges. Never include real SSNs, national IDs, or payment card numbers.
4. **Deterministic Generation:** Prefer `core/crypto.ts` deterministic helpers (`derive`, `deriveVictimRecordId`, `deriveApiKey`) and `apps/lab-shop/seed.ts` / `apps/hr-portal/seed.ts` generators.

### Audit Verification (`LEG-027`, `LEG-028`)

- All storefront seed files (`labs/*/seed.ts`, `apps/lab-shop/`) and internal HR portal seeds (`apps/hr-portal/seed.ts`) have been audited and confirmed 100% synthetic.
- Ongoing compliance is enforced automatically on every test run by `core/docs-legal.test.ts`.
