# Try2AT 4-Level Progressive Hint & Reflection Note System

> Covers design, authoring standards, anti-spoiler rules, active-time accounting, reflection note validation, writeup gating, and telemetry calibration (`HNT-001`..`HNT-050`).

---

## 1. Design Philosophy

Security skills grow when learners struggle productively before consulting hints. Try2AT replaces "all-or-nothing" walkthroughs with a **4-level progressive hint ladder (`L0`–`L3`)** plus a gated **official writeup (`L4`)**:

| Level  | Purpose                        | Unlock Condition (Server-Enforced)                                                         | Anti-Spoiler Rule                                                                                |
| ------ | ------------------------------ | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| **L0** | Background theory              | Always open (guided labs)                                                                  | Vulnerability class concept only; never mentions the specific lab app or endpoints               |
| **L1** | Area to inspect                | Always open (guided labs)                                                                  | Points to a functional area or UI workflow; never names the exact vulnerability or payload       |
| **L2** | Guiding question               | `>= 30` active minutes **OR** `>= 5` wrong flag submissions                                | Must be phrased as an open-ended question (`?`), never a direct answer                           |
| **L3** | Technique & external reference | **L2 unlocked** AND **at least 1 valid reflection note**                                   | Names the testing technique + 1 external reference (e.g., OWASP WSTG); **zero exploit payloads** |
| **L4** | Official solution writeup      | **Solved** OR **`>= 7` days** since `firstOpenAt` (configurable via `WRITEUP_UNLOCK_DAYS`) | Structured 5-part post-mortem: Context, Observation, Reasoning, Exploitation, Remediation        |

### Cumulative Level Policy (`HNT-022`)

- Guided labs use **monotonic/cumulative eligibility**: unlocking level `N` grants access to levels `0..N` (e.g., solving a guided lab immediately unlocks `L4` and all prior levels `L0..L3` so learners can review the full learning scaffold).
- **Capstone labs (`mode === 'capstone'`)** strictly enforce a **zero-hints policy** (`HNT-023`):
  - `GET /api/labs/:id/hints` returns `{ capstone: true, level: -1, levels: [] }`.
  - `GET/POST /api/labs/:id/hints/0..3` returns `403 capstone_no_hints`.
  - `GET /api/labs/:id/writeup` and `POST /api/labs/:id/hints/4` return `403 writeup_locked` until the learner solves the capstone (`solvedAt` present). The 7-day automatic unlock **does not apply** to capstones.
  - Capstone metadata never leaks `tags`, `class`, or `hints`.

---

## 2. Authoring Standards & Anti-Spoiler Examples

### Level L0 — Background Theory (`HNT-004`)

Explain the underlying security principle and why the defect happens in general web engineering.

- **Good:**
  > Insecure Direct Object Reference (IDOR) occurs when a server accepts a client-supplied identifier and returns the matching record without verifying that the authenticated caller is authorized to access it.
- **Bad:**
  > MiniMart's `/api/orders/:id` route forgets to check `order.userId === session.userId`, so Alice can read Bob's order. _(Spoils the exact app, route, and bug.)_

### Level L1 — Area to Inspect (`HNT-005`)

Narrow the learner's focus to a feature or screen without naming the vulnerability or solution.

- **Good:**
  > Sign in as `alice` and inspect how the storefront loads individual order receipts in your browser's Network tab.
- **Bad:**
  > Look for an IDOR vulnerability on `/api/orders/1002` by changing the order ID parameter. _(Names the vulnerability and gives away the action.)_

### Level L2 — Guiding Question (`HNT-006`)

Pose one or two probing questions that prompt hypothesis testing. Must include `?`.

- **Good:**
  > Look at the order IDs returned for your own account. Notice any gaps in the sequence? Does the server verify that a requested order ID belongs to the currently signed-in customer, or only that the record exists?
- **Bad:**
  > Request `/api/orders/1002` because Bob's order sits in the gap between your orders. _(Direct answer, not a question.)_

### Level L3 — Technique & Reference (`HNT-007`)

Name the general methodology/technique and cite an external reference (OWASP WSTG, OWASP API Top 10, MDN, RFC). **NEVER include copy-paste exploit payloads, exact attack strings, or flags.**

- **Good:**
  > Technique: enumerate neighboring object identifiers around your own order IDs while authenticated as a standard customer. Reference: https://owasp.org/www-project-web-security-testing-guide/ (Testing for Insecure Direct Object References).
- **Bad:**
  > Run `curl -H "Cookie: sid=..." http://lab/api/orders/1002` or inject `' OR 1=1--` to dump the table. _(Contains direct exploit payload.)_

### Level L4 — Official Writeup Standard (`HNT-008`)

Every L4 writeup follows a 5-part structure:

1. **Context:** Target application, available account, and objective.
2. **Observation:** Concrete evidence observed in UI, HTTP responses, headers, or schema.
3. **Reasoning:** Why the observed behavior indicates a missing server-side control.
4. **Exploitation:** Minimal reproducible steps to retrieve the learner's personal `FLAG{<hex>}`.
5. **Remediation:** Concrete code-level defense (ownership checks, middleware authorization, state machine enforcement, etc.).

---

## 3. Active Time Definition & Anti-Spoofing (`HNT-010`..`HNT-014`)

Simply leaving a browser tab open overnight does **not** count toward the 30-minute `L2` unlock threshold.

- **Server-side bounded accumulation (`core/hints.ts:touch`):** Each activity signal adds `min(max(0, now - lastActivityAt), 5 minutes)`. Idle gaps longer than 5 minutes are truncated to at most 5 minutes.
- **Lab runtime activity pings (`POST /api/internal/activity-ping`):** Authenticated exclusively via `X-Internal-Key` (never callable by browsers or external clients), throttled to at most once every 30 seconds per `(uid, labId)`, adding a bounded increment (`0.5..5.0` minutes). Lab runtimes can never write `solvedAt` or arbitrary progress values.
- **Visible-tab heartbeat (`POST /api/labs/:id/heartbeat`):** Fires only when `document.visibilityState === 'visible'` and the lab is unsolved, bounded by the same server-side 5-minute idle cap.
- **Learner visibility:** Active minutes are displayed on the lab detail stats strip (`Active time: N min`).

---

## 4. Reflection Note Validation & Revision History (`HNT-026`..`HNT-031`)

To unlock `L3`, the learner must articulate what they observed and tested. All checks run on the server (`core/hints.ts:validateNote`):

- **Size cap:** Hard 16 KB (`16,384` bytes) enforced both in Express JSON middleware and `LabsService` (`413 payload_too_large`).
- **Rate limit:** Maximum 20 note submissions/edits per 5 minutes per `(uid, labId)` (`429`).
- **Quality threshold (accepts EITHER):**
  1. At least **3 distinct meaningful lines** (each trimmed line `> 3` chars, at least 3 distinct characters, at least 2 alphanumeric/letter characters, and not dominated `>= 75%` by one repeated character), **OR**
  2. At least **120 characters** of non-repetitive prose (`>= 15` words, `>= 10` unique words, unique-word ratio `>= 0.40`, `>= 10` distinct characters, max single-char frequency `< 45%`).
- **Anti-spam rejections:**
  - Single-character or tiny-pattern repetition (`aaaaaaaa...`, `12121212...`, `....`).
  - Copy-pasting the same line 3 times (`tried X\ntried X\ntried X` counts as 1 distinct line).
  - Notes that fail validation return `{ valid: false, code, reason }` and **never unlock L3** (`POST /api/labs/:id/hints/3` returns `403 hint_locked`).
- **Editing & revision history (`HNT-030`):** Learners can edit saved notes via `PUT/PATCH /api/labs/:id/notes/:noteId`. Every edit appends a timestamped entry to `revisions[]` without erasing prior versions.
- **Instructor visibility notice (`HNT-031`):** Displayed directly next to the reflection note input so learners know instructors may read their notes to improve lab clarity.

---

## 5. Server-Side Gating & Strict API Omission (`HNT-024`, `HNT-025`, `HNT-038`..`HNT-044`)

- Locked hint levels in `GET /api/labs/:id/hints` return **only** `{ level, title, unlocked: false, condition }`. They **never** include `text`, `content`, byte length, or content hash.
- Direct requests to `GET /api/labs/:id/hints/:level` or `POST /api/labs/:id/hints/:level` for a locked level return `403 hint_locked` (or `403 capstone_no_hints` for capstone L0–L3).
- `GET /api/labs/:id/writeup` returns `403 lab_locked` if the lab's chapter is locked, and `403 writeup_locked` if the learner is not yet eligible for L4.
- **Learner community writeups (`HNT-042`..`HNT-044`):**
  - Only learners who have solved the lab can submit (`POST /api/labs/:id/community-writeups`); unsolved callers receive `403 solve_required`.
  - New writeups start in `status: 'pending'` and are hidden from other students until staff approves them via `PATCH /api/admin/writeups/:id`.
  - For capstone labs, `GET /api/labs/:id/community-writeups` returns `403 writeup_locked` to any student who has not yet solved the capstone.

---

## 6. Automated Linting, Telemetry & Threshold Calibration (`HNT-003`, `HNT-032`..`HNT-037`, `HNT-045`..`HNT-049`)

- **CI Lint (`npx tsx cli/lab.ts lint`):** Fails CI if any lab's `hints.md` is missing any of `L0..L4`, contains a `FLAG{...}` literal, or leaks exploit payloads into `L0..L3`.
- **Unlock Audit & Telemetry:** Every hint unlock records `{ uid, labId, level, reason, ts }` (with `reason` in `default | active_time | wrong_submits | valid_note | solved | time_elapsed_7d`) plus an entry in `audit_logs`.
- **Staff Hint Analytics (`GET /api/admin/hints-analytics`):**
  - `avgHintLevel`: average hint level reached per lab.
  - `l3Rate`: fraction of started learners who unlocked L3.
  - `avgTimeToFirstHintMinutes`: average minutes from `firstOpenAt` to first non-default hint (`L2+`).
  - `highL3Alert`: automatically flags labs whose `l3Rate` exceeds the configurable threshold (default `50%`), alerting instructors to clarify lab briefs or L1/L2 prompts.
- **Empirical Calibration Protocol (`HNT-048`, `HNT-049`):**
  - Initial defaults (`30 min`, `5 wrong attempts`, `7 days`) are centralized in `DEFAULT_HINT_THRESHOLDS` (`core/hints.ts`) and configurable per deployment.
  - After each cohort run (minimum 3 learner usability feedback sessions + telemetry review of `avgTimeToFirstHintMinutes` and `l3Rate`), instructors review whether `L2` unlocks too early (before real exploration) or too late (causing drop-off) and record threshold updates in `docs/04-DECISIONS.md`.
