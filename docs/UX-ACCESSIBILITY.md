# Try2AT Learner UX & Accessibility Guide

This document defines the learner journeys, error communication standard, WCAG 2.1 AA accessibility controls, responsive QA checklists, and usability testing protocol for the Try2AT portal.

---

## 1. Core Learner Journey Maps (`UXP-001` – `UXP-004`)

### Journey A — First Login to First Lab (`UXP-001`)

```
Login (/login)
  └─> First-time Onboarding (/welcome, 1-min read — skippable anytime)
        └─> Rules of Engagement (/rules, scroll-to-bottom + recorded acceptance)
              └─> First Guided Lab (/labs/ch01-orders-idor)
                    └─> Click "Access the lab" -> Isolated tab opens -> Ready to test
```

### Journey B — Solving a Lab End-to-End (`UXP-002`)

```
Lab Detail (/labs/[id])
  ├─> Read sanitized brief + L0 theory (no spoilers)
  ├─> Launch isolated instance (live status polling + URL copy + TTL countdown)
  ├─> Inspect & exploit inside assigned lab origin
  ├─> Paste FLAG{...} (whitespace auto-trimmed) -> Instant server verification (< 1s)
  └─> Calm Solved Banner -> Official L4 Writeup + Optional Community Writeup + Next Lab CTA
```

### Journey C — Getting Stuck & Recovery (`UXP-003`)

The stuck state is the most important learner journey:

1. **Uncertainty on where to start:** Open **Background theory (L0)** and **L1** immediately without penalty.
2. **Wrong flag submissions:** Immediate feedback confirms incorrect flag without misleading proximity hints; attempt count & active minutes clearly display exact progress toward **L2** (`e.g., 18 min remaining or 2 more attempts`).
3. **Need deeper nudge (L3):** Learner writes a structured 3-line reflection note (`What I tried / What returned / Hypothesis`). Notes auto-save to `localStorage` on every keystroke so reloads or offline drops never lose drafts.
4. **Deliberate confirmation:** `HintConfirmModal` ensures learners never accidentally spoil a level.
5. **Broken target or dirty state:** One-click **Reset lab** with `ConfirmDialog` clearly stating that account progress & notes stay safe; collapsible **Report lab issue** box gives stuck learners a direct channel to report suspected bugs.
6. **Session expiring:** Live countdown triggers an assertive warning at `<= 5 minutes` with a one-click **Extend session** button.

### High-Risk Drop-Off Points & Concrete Mitigations (`UXP-004`)

| Drop-Off Risk                                   | Mitigation Implemented                                                                       |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Fear of losing work on "Reset lab"              | `ConfirmDialog` explicitly lists what resets vs. what is preserved                           |
| Losing reflection note draft on refresh/offline | Continuous `localStorage` auto-save (`try2at:note:<id>`) + Offline banner                    |
| Confusing instance startup / popup blocked      | Automatic polling on `queued`/`starting` + direct URL link + Copy URL button                 |
| Rate-limit frustration (HTTP 429)               | Live ticking countdown showing exact seconds until retry                                     |
| Broken lab blamed on learner skill              | Distinct locked/unavailable state + in-lab "Report lab issue" panel                          |
| Mystery/Capstone spoiler leaks                  | Capstone pages strictly omit tags, vulnerability class, hints, and step names from DOM & API |

---

## 2. 3-Part Actionable Error Copy Standard

All portal errors rendered via `formatActionableError()` (`apps/web/lib/error-messages.ts`) and `InlineError` follow a strict 3-part structure:

1. **What happened:** Calm, factual statement (no stack traces, no jargon).
2. **Why:** Brief explanation of the cause (never hinting how close a wrong flag was).
3. **What to do next:** Concrete immediate recovery step (Retry button, countdown seconds, or Trace ID for support).

---

## 3. Keyboard Shortcuts & Keyboard-Only Lab Walkthrough (`UXP-042`)

Global keyboard navigation (`apps/web/lib/shortcuts.ts` & `KeyboardShortcutsModal.tsx`):

| Shortcut     | Action                                                       |
| ------------ | ------------------------------------------------------------ |
| `?`          | Open / close Keyboard Shortcuts help modal                   |
| `/`          | Focus the lab search input (`[data-shortcut-search="true"]`) |
| `Esc`        | Close any open modal, confirm dialog, or mobile drawer       |
| `g` then `h` | Go to Dashboard (`/home`)                                    |
| `g` then `l` | Go to All labs (`/labs`)                                     |
| `g` then `p` | Go to Progress & Analytics (`/progress`)                     |
| `g` then `r` | Go to Ranking / Leaderboard (`/leaderboard`)                 |
| `g` then `a` | Go to Account & Profile (`/profile`)                         |

### Mouse-Free Lab Completion Verification (`UXP-042`)

1. Press `Tab` on load -> **Skip to main content** link appears and jumps focus to `#main-content`.
2. Press `g` then `l` -> Opens `/labs`.
3. Press `/` -> Focuses search input; type lab name; press `Tab` to lab link and `Enter`.
4. Tab to **Access the lab**, press `Enter` -> Instance launches; Tab to **Copy URL** or direct link.
5. Tab to `#flag` input, paste flag, press `Enter` -> Submission result announced via `aria-live`.
6. Tab to **Read official writeup →** or **Next lab →** to continue without touching a mouse.

---

## 4. WCAG 2.1 AA Accessibility Checklist

- [x] **Skip-to-content link** (`.skip`) in `apps/web/app/layout.tsx` targeting `#main-content`.
- [x] **Visible focus rings** (`:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }`) on every interactive control.
- [x] **Live regions**: `aria-live="polite"` for status/success/offline banners; `aria-live="assertive"` (`role="alert"`) for flag submission errors, 5-minute expiry warnings, and global error boundary.
- [x] **Dialog semantics**: `Modal` and `ConfirmDialog` use `role="dialog"`, `aria-modal="true"`, unique `aria-labelledby`, `Escape` dismissal, and previous-focus restoration.
- [x] **Reduced motion**: `@media (prefers-reduced-motion: reduce)` suppresses animations & smooth scroll.
- [x] **Color contrast**: All Light & Dark pairs audited at `>= 5.0:1` (`docs/DESIGN-SYSTEM.md`).
- [x] **No raw HTML injection**: `Markdown.tsx` renders React elements directly without `dangerouslySetInnerHTML` (`PAG-016`).

---

## 5. Responsive, Empty, Error & Loading State QA (`PAG-068` – `PAG-071`)

| Screen                          | Narrow Screen (`390px`)                    | Loading (`Skeleton`)      | Empty State                      | Error / Offline Handling                |
| ------------------------------- | ------------------------------------------ | ------------------------- | -------------------------------- | --------------------------------------- |
| `/home` (Dashboard)             | 1-col stack + mobile drawer                | Skeleton / loading status | Guides learner to first lab      | `InlineError` + Retry                   |
| `/labs` (Catalog)               | Stacked filters, full-width rows           | Structured `<Skeleton />` | `<EmptyState />` + Clear filters | 3-part `InlineError` + Retry            |
| `/labs/[id]` (Detail)           | 1-col brief + action card                  | Structured `<Skeleton />` | Capstone fallback copy           | 3-part `InlineError` + local draft safe |
| `/labs/[id]/writeup`            | Readable prose + TOC                       | `<Skeleton lines={6} />`  | Optional community prompt        | 403 unlock explanation + back link      |
| `/progress` (Analytics)         | 1-col KPIs, 10s scan hierarchy (`UXP-040`) | `<Skeleton lines={10} />` | "No events yet" + CTA            | `InlineError` + Retry                   |
| `/leaderboard`                  | Responsive table wrapper                   | Skeleton                  | Filter reset prompt              | `InlineError` + Retry                   |
| `/profile` (Account)            | Wrap tabs, 1-col forms                     | `<Skeleton lines={7} />`  | Empty bookmarks/tokens copy      | Inline status + confirm dialogs         |
| `/rules`                        | Scrollable rules box                       | Immediate render          | Already-accepted state           | Clear sign-in prompt if unauthenticated |
| `/error.tsx` & `/not-found.tsx` | Centered narrow container                  | N/A                       | N/A                              | Trace ID copy + Retry / Dashboard       |
| `/maintenance`                  | Centered card                              | Immediate SSR             | Scheduled/estimated ETA          | Live `/api/auth/config` health check    |

---

## 6. Performance, Slow Network & Low-Spec Device Audit (`UXP-043` – `UXP-045`)

- **Zero heavy charting/animation libraries:** Skill radar, weekly velocity, and goal ring are lightweight inline SVG; zero client-side CSS-in-JS runtime overhead.
- **Slow-network resilience (`3G` / offline):** Static assets cached cleanly; `useApi` avoids blank screens on failure; offline banner activates via `navigator.onLine`; reflection drafts persist in `localStorage`.
- **Low-spec hardware:** No WebGL, no continuous background canvas loops, minimal DOM nodes per lab row, and `prefers-reduced-motion` support.

---

## 7. Usability Observation Protocol (`UXP-046` – `UXP-049`)

When running live observation sessions with learners (3+ participants):

1. **Setup (`UXP-046`):** Provide a fresh test account; ask participants to think aloud without hints from the facilitator.
2. **Tasks (`UXP-047`, `UXP-048`):**
   - Task 1: Sign in, read onboarding & rules, and open the first lab.
   - Task 2: Launch the target, inspect traffic, and submit a flag (including one deliberate wrong submission).
   - Task 3: Open `/progress` and state within 10 seconds how many labs are solved and what to practice next (`UXP-040`).
   - Task 4: Reset a lab and open progressive hints without accidentally unlocking L3.
3. **Synthesis (`UXP-049`):** Log every friction point with severity (`Blocker / Friction / Polish`). Prioritize fixes where **>= 2 of 3 participants** hesitated on the same step (prior findings already addressed: explicit Reset impact list, URL-persisted lab filters, 5-minute TTL warning, and auto-trimmed flag paste).
