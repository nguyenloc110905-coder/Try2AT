# Try2AT Content & Curriculum Governance

Lifecycle management, lab proposal rubric, external contribution review, telemetry-driven difficulty calibration, and roadmap governance for Try2AT labs (`TEA-026` – `TEA-030`).

---

## 1. Lab Lifecycle State Machine

Every lab moves through five explicit lifecycle stages:

```text
proposal -> draft -> staging -> published -> deprecated
```

| Stage             | Requirements to Enter                                                                                                                                                      | Visibility                                          |
| :---------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------- |
| **1. Proposal**   | `New Lab Proposal` issue approved against the rubric below (`TEA-026`, `TEA-027`)                                                                                          | Issue tracker only                                  |
| **2. Draft**      | Branch `lab/<lab-id>` created via `cli/lab.ts create`; initial seed, routes, brief, hints, and verifier authored                                                           | Feature branch / PR                                 |
| **3. Staging**    | Passes 100% of Verification Gate (`cli/lab.ts lint`, `npm run verify`, `check:flags`, `check:security`) and dual-reviewed (`TEA-028`)                                      | Staging / Admin preview                             |
| **4. Published**  | Merged to main, healthy in nightly `verify --all`, assigned to a Learning Path / Topic                                                                                     | Visible in `/labs` catalog                          |
| **5. Deprecated** | Superseded by an improved lab or retired vulnerability class; marked `deprecated` with migration note and archived cleanly without breaking existing learner solve history | Hidden from new tracks; historical solves preserved |

---

## 2. New Lab Proposal Process & Approval Rubric (`TEA-026`, `TEA-027`)

Authors MUST submit and receive approval on a `.github/ISSUE_TEMPLATE/new_lab.md` proposal **before** writing lab implementation code.

### Approval Rubric (`TEA-027`)

| Criterion                         | Pass Requirement                                                                                                                                                           |
| :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vulnerability Novelty**         | Teaches a distinct flaw or realistic variant not already duplicated in the 31-topic catalog                                                                                |
| **Curriculum Fit**                | Maps clearly to an OWASP Top 10 / WSTG / API / LLM / MCP / CWE topic and target Learning Path                                                                              |
| **Correct Isolation Class**       | `Class A` ONLY for non-RCE web/logic/injection/client bugs; **mandatory `Class B`** for any RCE, OS command injection, SSTI, deserialization, or filesystem/process escape |
| **Realistic Application Context** | Integrates naturally into an existing storefront theme (`apps/lab-shop`) or enterprise app (`apps/hr-portal`) with synthetic data — never an artificial single-input form  |
| **Single Intentional Flaw**       | Exactly one clearly isolated vulnerability marked `// VULN(<lab-id>)`, keeping all other defenses intact                                                                   |
| **Verifiability**                 | Both `verify.intended.ts` and `verify.negative.ts` (including cross-tenant isolation) can execute deterministically in CI                                                  |

---

## 3. Lab Contribution Review & External Authors (`TEA-028`, `TEA-029`)

### Mandatory Review Checklist (`TEA-028`, mirrored in `.github/pull_request_template.md`)

- [ ] `npx tsx cli/lab.ts lint` and `npm run verify` pass with exit code `0`.
- [ ] `npm run check:flags` and `npm run check:security` pass with zero findings.
- [ ] Zero hardcoded flags, secrets, or real PII in `seed.ts`, `routes.ts`, `brief.md`, or `hints.md`.
- [ ] `hints.md` covers `L0–L4`, `L2` is a guiding question, `L3` contains zero copy-paste payloads, and `L4` contains all 5 structured sections.
- [ ] Capstone labs properly mask tags/class and disable L0–L3.
- [ ] Theme contrast meets WCAG AA and visual assets are original inline SVGs.

### Accepting External Contributor Labs (`TEA-029`)

1. External contributor opens a `New Lab Proposal` issue and confirms original authorship under MIT ([LICENSES-AND-ATTRIBUTION.md](../legal/LICENSES-AND-ATTRIBUTION.md)).
2. A Curriculum maintainer approves scope, difficulty tier, and Class A/B boundary.
3. Contributor opens a PR from a fork; CI runs automated lint, verifier, flag security scanner, and PII checks.
4. Security maintainer verifies isolation boundaries (`verify.negative.ts`, `// VULN(...)` scoping, dynamic flag derivation) while Curriculum maintainer validates pedagogy (`brief.md`, `hints.md` anti-spoiler quality).
5. Upon merge, contributor is credited in `docs/CHANGELOG.md` and release acknowledgments (`TEA-030`).

---

## 4. Telemetry-Driven Difficulty & Hint Calibration

After a published lab accumulates >= 20 learner attempts, instructors review anonymized aggregate telemetry in `/admin/stats` during monthly content reviews:

| Metric                           | Healthy Band                                               | Calibration Action                                                                                                  |
| :------------------------------- | :--------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| **L3 Hint Unlock Rate**          | `15% – 45%`                                                | `> 60%`: clarify `brief.md` or strengthen `L1`/`L2` signposting. `< 5%` on Expert: inspect for unintended shortcut. |
| **Median Solve Time**            | Apprentice `5–20m`, Practitioner `15–45m`, Expert `30–90m` | Adjust difficulty badge or refine multi-step clues if median drifts >2x outside target band.                        |
| **Launch-to-Solve Conversion**   | `>= 50%`                                                   | `< 30%`: check for UX friction, broken seed state, or ambiguous success criteria.                                   |
| **Nightly Verifier Reliability** | `100%`                                                     | Any flaky or failing lab check triggers immediate triage and maintenance flag if unresolved >24h.                   |
