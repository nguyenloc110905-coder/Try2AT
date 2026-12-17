# Try2AT Visual Identity & Brand Guidelines (`VIS`)

---

## 1. Competitive Visual Benchmark (`VIS-001`)

| #   | Reference Platform               | What We Adopt                                                                   | What We Intentionally Avoid             |
| --- | -------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------- |
| 1   | PortSwigger Web Security Academy | Clear lab briefs, topic progression, calm academic credibility                  | Dense legacy table layouts              |
| 2   | Hack The Box Academy             | Structured modular paths, clean dark-mode ergonomics                            | Neon-heavy cyberpunk visual fatigue     |
| 3   | TryHackMe                        | Approachable onboarding & clear progress indicators                             | Over-gamified confetti/cartoon noise    |
| 4   | OWASP Juice Shop                 | Realistic storefront target apps                                                | Cluttered multi-banner marketing chrome |
| 5   | picoCTF                          | Crisp flag-submission clarity and category filters                              | Stark unstyled competition grids        |
| 6   | Stripe Docs                      | Authoritative typography, clear code blocks, scannable hierarchies              | Excessive marketing gradients           |
| 7   | Linear                           | Restrained dark obsidian palette, subtle hairline borders, keyboard-first speed | Low-contrast muted grey labels          |
| 8   | Vercel                           | High-contrast monochrome structure, clean spacing rhythm                        | Overly sparse labels lacking context    |
| 9   | MDN Web Docs                     | Comfortable long-form reading measure (`62–72ch`) & sticky TOC                  | Heavy sidebar advertising               |
| 10  | GitHub Docs                      | Accessible semantic badges, predictable dark/light mode parity                  | Over-nested navigation trees            |

---

## 2. Visual Direction & Moodboard (`VIS-002`, `VIS-003`)

Try2AT is defined by **three visual direction words**, each paired with an explicit antonym:

| Direction Word | Meaning in Try2AT                                                                     | Explicit Antonym (Avoid)                                              |
| -------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **Calm**       | Low-glare obsidian & slate canvases built for hours of deep HTTP analysis             | **Chaotic** (flashing neon, competing banners)                        |
| **Credible**   | Precision engineering typography, honest technical telemetry, neutral review language | **Gimmicky** (arcade badges, alarmist hacker skulls)                  |
| **Focused**    | Single primary CTA per view, clear visual hierarchy, zero spoiler clutter             | **Cluttered** (dense multi-column dashboards competing for attention) |

---

## 3. Long-Session & Dark-Room Ergonomics (`VIS-004`)

Learners routinely study for 2–4 hours at night:

- **Canvas (`#0a0c10` dark / `#f8fafc` light):** Avoids harsh `#000000` pure black halation and `#ffffff` full-screen glare.
- **Body Text (`#e8eaf0` dark / `#0f172a` light):** High readability (`> 14:1` contrast) without optical vibration.
- **Restrained Accent (`#5eead4` dark / `#0f766e` light):** Reserved strictly for primary actions, active navigation, and solved indicators.
- **Reading Measure:** Writeups and briefs cap prose at `65ch–72ch` with `line-height: 1.65`.

---

## 4. Brand SVG Asset System (`apps/web/public/brand/` & `apps/web/components/BrandIcons.tsx`)

All Try2AT visual assets are **100% original lightweight vector SVGs** (MIT licensed, zero external raster dependencies):

| Asset / Component   | Location                                  | Purpose                                                                                                         |
| ------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `logo-mark.svg`     | `apps/web/public/brand/logo-mark.svg`     | Primary shield + terminal prompt (`>_`) emblem                                                                  |
| `logo-wordmark.svg` | `apps/web/public/brand/logo-wordmark.svg` | Full horizontal brand lockup (`Try2AT` + subtitle)                                                              |
| `favicon.svg`       | `apps/web/public/brand/favicon.svg`       | 32×32 browser tab icon (wired in `apps/web/app/layout.tsx`)                                                     |
| `og-card.svg`       | `apps/web/public/brand/og-card.svg`       | 1200×630 Open Graph social share preview card                                                                   |
| `badge-shield.svg`  | `apps/web/public/brand/badge-shield.svg`  | Verified certificate & completion shield                                                                        |
| `BrandIcon`         | `apps/web/components/BrandIcons.tsx`      | 16 cohesive 24×24 outline icons (`strokeWidth=1.75`) (`VIS-011`, `VIS-042`)                                     |
| `TierEmblem`        | `apps/web/components/BrandIcons.tsx`      | 6 distinct League emblems (`Bronze`, `Silver`, `Gold`, `Platinum`, `Diamond`, `Master`) with unique silhouettes |
| `TopicIllustration` | `apps/web/components/BrandIcons.tsx`      | Technical vector motifs for 8 vulnerability domains                                                             |
| `StateIllustration` | `apps/web/components/BrandIcons.tsx`      | Calm vector illustrations for Empty States, 404, 500, Maintenance & Offline                                     |

---

## 5. Tokens, Typography & Non-Color-Only Semantics (`VIS-005`..`VIS-012`, `VIS-041`, `VIS-044`)

- **Dark & Light Token Parity (`VIS-005`..`VIS-007`):** Defined identically in `apps/web/app/globals.css` (`:root[data-theme='dark']` and `:root[data-theme='light']`), audited in `docs/DESIGN-SYSTEM.md` (`>= 4.5:1` WCAG 2.1 AA+ on every pair).
- **Vietnamese Typography Verification (`VIS-008`, `VIS-009`):** Inter + system sans + JetBrains/SF Mono verified across weights 400–800 with zero diacritic clipping; maximum 6 type sizes (`--text-xs` through `--text-2xl`).
- **Spacing & Radii (`VIS-010`):** 4px base spacing ramp (`--space-1`..`--space-12`) and 3 radii (`6px`, `10px`, `14px`).
- **Semantic Color Rule (`VIS-012`):** Status is **never** communicated by color alone — every state pairs color with an icon/shape and explicit text label (e.g., `✓ Solved`, `◐ In Progress`, `○ Not Started`, `🔒 Locked`, `★ Capstone`).

---

## 6. Screen Visual Specification Matrix (`VIS-013`..`VIS-040`)

| Spec ID               | Screen / Component                         | Visual & UX Contract                                                                                                                                                                                                                        |
| --------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VIS-013`             | `SCR-01` Sign In                           | Centered panel, clear validation states, email/Google & invite entry (`apps/web/components/LoginPanel.tsx`)                                                                                                                                 |
| `VIS-014`             | `SCR-02` Welcome                           | 3 scrollable sections (how labs work, hint philosophy, quick start) (`apps/web/app/(app)/welcome/page.tsx`)                                                                                                                                 |
| `VIS-015` / `VIS-016` | `SCR-03` Labs Catalog & 5 Card States      | 5 lab states (`Not Started`, `In Progress`, `Solved`, `Locked`, `Capstone`) distinguishable via shape + badge + label without color                                                                                                         |
| `VIS-017`..`VIS-020`  | `SCR-04` Guided Lab Detail                 | 6 instance states (`none`, `pending`, `queued`, `ready`, `expired`, `failed`), flag form, 4-level hint ladder with constructive locked-level requirements, reflection note input with live character counter                                |
| `VIS-021` / `VIS-022` | `SCR-05` Capstone Lab Detail               | Zero hint UI present; single numeric step counter (`N / M steps`) with no labeled milestone bar (zero structure spoilers)                                                                                                                   |
| `VIS-023`             | `SCR-06` Writeup                           | Comfortable long-form reading width + sticky table of contents                                                                                                                                                                              |
| `VIS-024`             | `SCR-07` Personal Progress                 | Scannable in < 10 seconds: solved ratio, chapter bars, league emblem (`TierEmblem`), recent activity                                                                                                                                        |
| `VIS-025`             | `SCR-08` Profile                           | 3 clean blocks (identity, theme/preferences, serious delete-account confirmation)                                                                                                                                                           |
| `VIS-026`             | `SCR-09` Rules                             | Readable honor code with scroll-to-bottom acceptance CTA                                                                                                                                                                                    |
| `VIS-027`..`VIS-030`  | `SCR-10`..`SCR-13` Instructor Console      | 4 KPI cards + 3 lists (`SCR-10`), scrollable multi-column learner detail (`SCR-11`), **strictly neutral, non-accusatory** suspicious review queue (`SCR-12` — zero red warning or accusing icons), sortable green/red lab health (`SCR-13`) |
| `VIS-031`..`VIS-036`  | Global States                              | Tailored empty states per list (`StateIllustration`), shape-matched `Skeleton` loaders, `InlineError` with Retry, `404` / `500` / `Maintenance` pages, `Modal` / `ConfirmDialog` / `Toast`, non-blocking offline status banner              |
| `VIS-037`..`VIS-040`  | Responsive Mobile (`<= 880px`, `<= 640px`) | 1-column lab list with horizontal filter strip, mobile-usable hints & flag form, horizontally scrollable tables with sticky headers, collapsible slide-over navigation drawer                                                               |

---

## 7. Design-vs-Implementation Reconciliation Audit (`VIS-043`)

| Area                                        | Status      | Notes / Resolution                                                                     |
| ------------------------------------------- | ----------- | -------------------------------------------------------------------------------------- |
| Dark & Light CSS Tokens (`globals.css`)     | **Aligned** | All 12 semantic tokens match `DESIGN-SYSTEM.md` & pass WCAG AA+ (`ux-design.test.ts`). |
| Favicon & OG Social Card (`layout.tsx`)     | **Aligned** | Wired to `/brand/favicon.svg` and `/brand/og-card.svg`.                                |
| Brand Icons, Tier Emblems & Illustrations   | **Aligned** | Shipped in `apps/web/components/BrandIcons.tsx` & `apps/web/public/brand/*.svg`.       |
| Instructor Suspicious Queue Tone (`SCR-12`) | **Aligned** | Uses neutral slate badges ("Needs review") with zero red/accusatory iconography.       |
| Capstone Zero-Hint Isolation (`SCR-05`)     | **Aligned** | Verified automatically in `apps/web/ux-design.test.ts` (`!isCapstone &&`).             |
