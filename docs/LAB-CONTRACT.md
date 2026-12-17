# Try2AT Lab Contract Specification (`lab.yaml` v1)

> **Contract Version:** `1` · **Frozen:** `2026-04-01` · **Canonical Types:** `@try2at/lab-contract` · **Validator:** `core/spec.ts` & `cli/lab.ts`

This document defines the authoritative schema, file layout, authoring conventions, catalog synchronization rules, and schema migration lifecycle for every hands-on lab under `labs/<id>/`.

---

## 1. Directory & File Naming Conventions (`CON-038`, `CON-039`)

Every lab lives in its own directory under `labs/<id>/`. The directory name **MUST** exactly match the `id` field inside `lab.yaml` and conform to the strict canonical pattern:

```text
^ch\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$
```

Examples: `ch01-orders-idor`, `ch01-admin-access`, `ch05-api-docs`.

### Required 7 Files (`CON-015`, `CON-039`)

| File                 | Purpose                                               | Enforcement                                                        |
| -------------------- | ----------------------------------------------------- | ------------------------------------------------------------------ |
| `lab.yaml`           | Declarative lab metadata & contract                   | Zod strict schema (`LabSpecStrictSchema`), line-pinned errors      |
| `brief.md`           | Realistic learner scenario, objective & credentials   | Non-empty Markdown, zero hardcoded flags                           |
| `hints.md`           | Guided L0–L4 progressive hints (or capstone notice)   | `lintHintsContent()` anti-spoiler check; capstone forbids L1–L4    |
| `seed.ts`            | Per-tenant SQLite seed data                           | Must NEVER call `flagFor()` or embed `FLAG{...}`                   |
| `routes.ts`          | Custom Express route registrar & vulnerability wiring | Must contain `// VULN(<id>): ...` annotation; zero hardcoded flags |
| `verify.intended.ts` | Positive exploit verification script                  | Must recover `ctx.flag(userId)` via the intended exploit           |
| `verify.negative.ts` | Normal-path & security invariant script               | Must prove anon/normal users cannot obtain flags                   |

---

## 2. Complete `lab.yaml` Field Reference (`CON-001`..`CON-005`)

| Field              | Type                                         | Required            | Default                | Constraints & Rationale                                                                                                    |
| ------------------ | -------------------------------------------- | ------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `version`          | `integer`                                    | Optional            | `1`                    | Positive integer schema version (`LAB_SPEC_VERSION`). Enables backward-compatible migrations.                              |
| `id`               | `string`                                     | **Yes**             | —                      | Matches `^ch\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$`, globally unique, equals folder name.                                         |
| `chapter`          | `integer`                                    | **Yes**             | —                      | Positive integer (`>= 1`) mapping to curriculum chapter.                                                                   |
| `order`            | `integer`                                    | Optional            | `undefined`            | Positive integer display order within a chapter; `(chapter, order)` must be unique when set (`CON-016`).                   |
| `class`            | `'A' \| 'B' \| 'C' \| 'D'`                   | **Yes**             | —                      | Isolation tier: `A` (multi-tenant SQLite/`:memory:`), `B` (per-session container), `C` (browser sandbox), `D` (stateless). |
| `template`         | `'shop' \| 'blog' \| 'hr'`                   | **Yes**             | —                      | Base target application template (`apps/lab-shop`).                                                                        |
| `theme`            | `string`                                     | **Yes**             | —                      | Kebab-case theme slug matching an existing JSON theme under `apps/lab-shop/themes/<theme>.json`.                           |
| `mode`             | `'guided' \| 'capstone'`                     | **Yes**             | —                      | `capstone` MUST declare `tags: []` and zero guided hints (`L1`–`L4`).                                                      |
| `title`            | `string`                                     | **Yes**             | —                      | Concise, non-spoiler Academy title (`3..160` chars).                                                                       |
| `difficulty`       | `'apprentice' \| 'practitioner' \| 'expert'` | Optional            | `'practitioner'`       | Academy difficulty tier badge.                                                                                             |
| `topic`            | `string`                                     | Optional            | Derived from `tags[0]` | Display category label in Academy Chrome (`1..80` chars).                                                                  |
| `tags`             | `string[]`                                   | Optional            | `[]`                   | Kebab-case topic tags for `guided` labs; **MUST be empty** for `capstone` (`CON-011`).                                     |
| `modules`          | `('wallet' \| 'shop')[]`                     | Optional            | `[]`                   | Toggleable domain modules validated against `AVAILABLE_MODULES` (`CON-013`). Deduplicated automatically.                   |
| `ttlMinutes`       | `integer`                                    | Optional            | `60`                   | Session / sandbox lifetime in minutes (`5..480`).                                                                          |
| `estimatedMinutes` | `integer`                                    | Optional            | `20`                   | Estimated learner completion time (`5..240`).                                                                              |
| `prerequisites`    | `string[]`                                   | Optional            | `[]`                   | Lab IDs recommended prior to this lab; validated to exist in catalog.                                                      |
| `author`           | `string`                                     | Optional            | `undefined`            | Author-safe display name (`2..80` chars). Rejects emails (`@`), secrets, or flag strings.                                  |
| `resources`        | `object`                                     | **Yes for Class B** | `undefined`            | Required for `class: B`: `{ cpu, memory, image?, network?: 'none' \| 'internal', timeoutSec? }` (`CON-012`).               |
| `seed`             | `string`                                     | **Yes**             | —                      | Relative path to seed script (convention: `seed.ts`). Must exist on disk.                                                  |
| `flag`             | `'hmac' \| 'container-env'`                  | **Yes**             | —                      | Flag derivation strategy. Class A labs MUST use `hmac`.                                                                    |
| `hints`            | `string`                                     | **Yes**             | —                      | Relative path to hints Markdown (convention: `hints.md`). Must exist on disk.                                              |
| `brief`            | `string`                                     | Optional            | `'brief.md'`           | Relative path to learner brief Markdown.                                                                                   |
| `verify.intended`  | `string`                                     | **Yes**             | —                      | Relative path to positive verification script (`verify.intended.ts`).                                                      |
| `verify.negative`  | `string`                                     | **Yes**             | —                      | Relative path to negative verification script (`verify.negative.ts`).                                                      |

---

## 3. Contract Freeze & Versioning Policy (`CON-006`, `CON-036`, `CON-037`)

`lab.yaml` v1 was frozen on **2026-04-01**. Any breaking change follows a strict 4-step protocol:

1. **Additive changes (non-breaking):** Add optional fields with explicit defaults in `packages/lab-contract/src/index.ts` and `core/spec.ts` without incrementing `LAB_SPEC_VERSION`.
2. **Breaking changes (new version):** Increment `LAB_SPEC_VERSION` (e.g., `1 -> 2`), keep v1 normalization in `core/spec.ts`, and ship a dry-run-capable migration script (`--dry-run`) before removing v1 support.
3. **Catalog compatibility:** Portal and verifier read normalized `LabSpec` via `loadLab()` so adding or editing a lab requires **zero** portal code changes (`CON-040`..`CON-043`).
4. **CI enforcement:** Pull requests failing `npm run lab -- validate --all` are blocked automatically (`CON-018`, `CON-044`).

---

## 4. Authoring CLI (`cli/lab.ts`) (`CON-017`..`CON-031`)

```bash
# List all labs as a table or structured JSON
npm run lab -- list
npm run lab -- list --json

# Validate all labs (reports every error across every file with field & line numbers)
npm run lab -- validate --all
npm run lab -- validate ch01-orders-idor --json

# Scaffold a clean starter lab with all 7 files + // VULN(...) marker
npm run lab -- scaffold ch02-sqli-filter --template shop --theme minimart --dry-run
npm run lab -- scaffold ch02-sqli-filter --template shop --theme minimart --tags sqli --title "SQL injection in product filter"

# Run the 4-stage Auto Lab Verifier on one or all labs
npm run lab -- verify ch01-orders-idor
npm run lab -- verify --all --json --report data/verify-report.json
```

### Pre-Commit & CI Integration (`CON-018`, `CON-019`)

- **Pre-commit hook (`.githooks`):** Runs `tsx cli/lab.ts validate <changed-lab-ids>` only for modified lab directories under `labs/`, finishing in under 500ms.
- **CI workflow:** Runs `npm run lab -- validate --all`, `npm run check:flags`, and `npm run verify`.

---

## 5. Portal Catalog Sync & Portal-Managed Fields (`CON-020`..`CON-027`)

Repository `labs/*/lab.yaml` files are the single source of truth for declarative lab metadata. When syncing catalog metadata to Firestore or the portal runtime:

1. **Idempotency (`CON-021`):** Upserting by `lab.id` produces identical state on repeated runs with zero duplicate documents.
2. **Soft-hide on removal (`CON-023`):** Removing a lab folder from `labs/` sets `archived: true` / `published: false` in the catalog rather than deleting documents, preserving learner `progress` and `solves` history.
3. **Portal-managed field protection (`CON-025`):** Sync MUST NEVER overwrite `PORTAL_MANAGED_FIELDS`:
   - `published` (instructor publish/unpublish override)
   - `healthy` (latest Auto Lab Verifier status)
   - `lastVerifiedAt` (timestamp of last CI verification)
   - `solveCount` (aggregate telemetry)
   - `featured` (editorial curation toggle)
4. **Dry-run & audit log (`CON-026`, `CON-027`):** Every sync supports `--dry-run` (printing planned diffs without writes) and writes a structured change log per run.

---

## 6. Authoring Workflow from Scaffold to Merge (`CON-032`, `CON-033`, `CON-035`)

Reference exemplar lab: `labs/ch01-orders-idor/` (complete `lab.yaml`, `brief.md`, `hints.md`, `seed.ts`, `routes.ts`, `verify.intended.ts`, `verify.negative.ts`).

1. **Scaffold:** Run `npm run lab -- scaffold <id> --template <shop|blog|hr> --theme <theme>`.
2. **Seed data (`seed.ts`):** Populate realistic domain records using `derive(secret, ...)` for deterministic per-tenant randomization. Never call `flagFor()` or embed flag strings.
3. **Introduce single vulnerability (`routes.ts`):** Annotate the intentional flaw with `// VULN(<id>): <description>`. Keep `ctx.needTenant` and all unrelated defenses enabled. Compute flags on demand via `flagFor(ctx.secret, s.tenant)` only when the exploit condition is met.
4. **Author `brief.md` and `hints.md`:** Write clear scenario context in `brief.md` and 5 progressive levels (`## L0`..`## L4`) in `hints.md` without leaking exact exploit payloads in `L0`–`L3`.
5. **Write `verify.intended.ts` and `verify.negative.ts`:** Prove the intended exploit recovers `ctx.flag(userId)` and normal/unauthenticated paths never expose any flag.
6. **Validate & Verify locally:**
   ```bash
   npm run lab -- validate <id>
   npm run lab -- verify <id>
   npm run check:flags
   ```
7. **Open PR:** CI executes contract validation, flag security scanner, unit tests, and affected-lab verification before merge.
