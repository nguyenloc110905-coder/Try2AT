# Try2AT Design System

> **Visual Direction (3 Words):** **Calm · Credible · Focused**
>
> Try2AT is a serious web-security learning environment built for long reading and hands-on analysis—not an arcade game. Visual hierarchy prioritizes legibility, predictable layouts, zero distraction during lab analysis, and effortless switching between Dark and Light modes.

---

## 1. Semantic Color Tokens & Mode Parity (`DSN-002`, `DSN-003`, `DSN-004`)

All colors are named strictly by **semantic role** (never by hue) in `apps/web/app/globals.css`. Light and Dark themes expose the **exact same token names** via `:root[data-theme='dark']` (default) and `:root[data-theme='light']`, automatically synchronized with the user's `preferences.theme` (`dark | light | system`) by `apps/web/components/ThemeSync.tsx`.

| Semantic Token       | Purpose                           | Dark (`data-theme="dark"`) | Light (`data-theme="light"`) |
| -------------------- | --------------------------------- | -------------------------- | ---------------------------- |
| `--bg`               | Primary page canvas               | `#0a0c10`                  | `#f8fafc`                    |
| `--bg2`              | Subtle secondary surface / inputs | `#0f1218`                  | `#f1f5f9`                    |
| `--card`             | Elevated card / panel surface     | `#131720`                  | `#ffffff`                    |
| `--surface-elevated` | Popovers, toasts, modals          | `#191f2c`                  | `#ffffff`                    |
| `--line`             | Hairline borders & dividers       | `#232a37`                  | `#cbd5e1`                    |
| `--fg`               | Primary body & heading text       | `#e8eaf0`                  | `#0f172a`                    |
| `--muted`            | Secondary labels & metadata       | `#a3acbd`                  | `#475569`                    |
| `--accent`           | Primary action & active indicator | `#5eead4`                  | `#0f766e`                    |
| `--accent-ink`       | Text rendered on `--accent`       | `#04201b`                  | `#ffffff`                    |
| `--warn`             | Expiry warnings & caution badges  | `#fbbf24`                  | `#b45309`                    |
| `--danger`           | Destructive actions & errors      | `#f87171`                  | `#b91c1c`                    |
| `--success`          | Solved status & confirmations     | `#4ade80`                  | `#15803d`                    |
| `--info`             | Neutral guidance & tips           | `#60a5fa`                  | `#1d4ed8`                    |

---

## 2. WCAG 2.1 AA+ Contrast Audit Matrix (`DSN-005`)

Every foreground/background pair meets or exceeds WCAG 2.1 AA (`>= 4.5:1` for normal text, `>= 3.0:1` for large text/UI boundaries) in **both** Dark and Light modes:

| Pair                         | Dark Mode Ratio | Dark Result | Light Mode Ratio | Light Result |
| ---------------------------- | --------------- | ----------- | ---------------- | ------------ |
| `--fg` on `--bg`             | `16.4 : 1`      | AAA Pass    | `17.1 : 1`       | AAA Pass     |
| `--fg` on `--card`           | `14.8 : 1`      | AAA Pass    | `17.9 : 1`       | AAA Pass     |
| `--muted` on `--bg`          | `8.5 : 1`       | AAA Pass    | `7.2 : 1`        | AAA Pass     |
| `--muted` on `--card`        | `7.7 : 1`       | AAA Pass    | `7.6 : 1`        | AAA Pass     |
| `--accent` on `--bg`         | `13.4 : 1`      | AAA Pass    | `5.2 : 1`        | AA Pass      |
| `--accent-ink` on `--accent` | `12.6 : 1`      | AAA Pass    | `5.4 : 1`        | AA Pass      |
| `--warn` on `--card`         | `10.9 : 1`      | AAA Pass    | `5.0 : 1`        | AA Pass      |
| `--danger` on `--card`       | `6.8 : 1`       | AA+ Pass    | `6.5 : 1`        | AA+ Pass     |
| `--success` on `--card`      | `10.6 : 1`      | AAA Pass    | `5.1 : 1`        | AA Pass      |

---

## 3. Typography & Vietnamese Diacritic Verification (`DSN-006`, `DSN-007`)

- **Sans stack (`--sans`):** `'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`
- **Mono stack (`--mono`):** `ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace`
- **Vietnamese Diacritic QA:** Verified across regular (`400`), medium (`500`), semibold (`600`), bold (`700`), and extrabold (`800`) weights on `Tiếng Việt: Đánh giá lỗ hổng bảo mật ứng dụng web — ă â đ ê ô ơ ư ế ề ể ễ ệ ứ ừ ử ữ ự` with zero accent clipping or baseline shift.

### 6-Step Typography Scale (Maximum 6 Sizes)

| Token         | Size              | Intended Usage                                            |
| ------------- | ----------------- | --------------------------------------------------------- |
| `--text-xs`   | `0.75rem` (12px)  | Eyebrows, badges, keyboard keycaps, trace IDs             |
| `--text-sm`   | `0.875rem` (14px) | Secondary metadata, table cells, form hints               |
| `--text-base` | `1rem` (16px)     | Primary prose, lab briefs, writeups (`line-height: 1.65`) |
| `--text-lg`   | `1.125rem` (18px) | Panel headings, modal titles, card headings               |
| `--text-xl`   | `1.5rem` (24px)   | Section headings, topic headers                           |
| `--text-2xl`  | `2.25rem` (36px)  | Page titles (`<h1>`), landing hero headlines              |

---

## 4. Spacing, Radius, Elevation & Motion Scales (`DSN-008`, `DSN-009`, `DSN-051`)

- **Spacing Scale:** `--space-1` (`4px`), `--space-2` (`8px`), `--space-3` (`12px`), `--space-4` (`16px`), `--space-6` (`24px`), `--space-8` (`32px`), `--space-12` (`48px`).
- **Border Radius (3 levels max):**
  - `--radius-sm`: `6px` (pills, tags, keycaps, inline code)
  - `--radius-md`: `10px` (buttons, inputs, notices, inline alerts)
  - `--radius-lg`: `14px` (panels, cards, modals, empty states)
- **Elevation Shadows (3 levels max):**
  - `--shadow-sm`: Subtle hover lift
  - `--shadow-md`: Floating toasts & popovers
  - `--shadow-lg`: Modal dialogs & mobile navigation drawer
- **Motion Duration (3 levels max):**
  - `--dur-fast`: `120ms` (focus rings, button hover)
  - `--dur-base`: `200ms` (panel border transitions, drawer open)
  - `--dur-slow`: `320ms` (progress bars, skeleton shimmer)
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` forces `animation-duration: 0.01ms !important`, `transition: none !important`, and `scroll-behavior: auto !important` globally.

---

## 5. Responsive Breakpoints (`DSN-041`)

Maximum **3 breakpoints** are used consistently across the portal:

| Breakpoint           | Viewport Width | Layout Behavior                                                                                                                        |
| -------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **Compact / Mobile** | `<= 640px`     | Single-column cards, hide tertiary table columns, stacked action buttons                                                               |
| **Tablet / Narrow**  | `<= 880px`     | Collapse desktop navbar into accessible slide-over Mobile Drawer (`mobile-menu-btn`), collapse 2-column lab & home grids into 1 column |
| **Desktop**          | `> 880px`      | Full horizontal primary navigation, 2-column lab detail / progress layouts (`max-width: 1120px`)                                       |

---

## 6. Component Selection Guide (`DSN-056`)

Live interactive preview: `/design-system`.

| Component          | File                              | When to Use                                                                                                | When NOT to Use                                                    |
| ------------------ | --------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `Button`           | `components/Button.tsx`           | Primary CTA (`.btn-primary`), secondary action (`.btn-ghost`), destructive action (`.btn-danger`)          | Pure navigation without state mutation—use `<Link>` instead        |
| `Modal`            | `components/Modal.tsx`            | Focused overlay requiring attention (Shortcuts help, Version details)                                      | Inline form validation or non-blocking status messages             |
| `ConfirmDialog`    | `components/ConfirmDialog.tsx`    | Deliberate/destructive confirmation (Reset lab, Revoke session) explaining what changes vs what stays safe | Trivial navigation or idempotent reads                             |
| `HintConfirmModal` | `components/HintConfirmModal.tsx` | Deliberate pause before unlocking progressive hints L2/L3                                                  | Generic non-hint confirmations                                     |
| `Toast`            | `components/Toast.tsx`            | Brief, non-blocking acknowledgement ("Copied", "Settings saved")                                           | Critical errors that require reading or retrying—use `InlineError` |
| `InlineError`      | `components/InlineError.tsx`      | 3-part actionable errors (What / Why / Next step) with optional Retry and Trace ID                         | Success feedback                                                   |
| `Skeleton`         | `components/Skeleton.tsx`         | Initial data fetch to prevent layout shift (`PAG-071`)                                                     | Fast synchronous toggles                                           |
| `EmptyState`       | `components/EmptyState.tsx`       | Zero-result lists/filters with a clear single recovery CTA                                                 | Error states (use `InlineError` instead)                           |
| `Countdown`        | `components/Countdown.tsx`        | Live lab TTL countdown with automatic `<= 5 min` warning (`aria-live="assertive"`)                         | Static timestamps                                                  |
| `Badge`            | `components/Badge.tsx`            | Concise status labels (`Solved`, `In progress`, `Apprentice`)                                              | Multi-word paragraphs or interactive buttons                       |
| `Markdown`         | `components/Markdown.tsx`         | Safe rendering of briefs, hints, and writeups (zero `dangerouslySetInnerHTML`)                             | Trusted React UI layouts                                           |

---

## 7. Cross-Browser QA & Visual Regression CI (`DSN-059`, `DSN-060`)

### Browser Compatibility Matrix (`DSN-059`)

| Browser      | Engine | Dark/Light Tokens | Grid & Drawer | Focus Rings & Shortcuts | Status   |
| ------------ | ------ | ----------------- | ------------- | ----------------------- | -------- |
| Chrome 130+  | Blink  | Pass              | Pass          | Pass                    | Verified |
| Edge 130+    | Blink  | Pass              | Pass          | Pass                    | Verified |
| Firefox 130+ | Gecko  | Pass              | Pass          | Pass                    | Verified |
| Safari 17.5+ | WebKit | Pass              | Pass          | Pass                    | Verified |

### Visual Regression & Automated Gate (`DSN-060`)

- Static design-token & accessibility contract checks run on every `npm test` via `apps/web/ux-design.test.ts`.
- Production Next.js build verification (`npm run web:build`) validates CSS module compilation, TypeScript types, and zero broken routes in CI.
- For visual snapshot diffing in staging CI, capture `/design-system`, `/labs`, `/labs/ch01-orders-idor`, `/progress`, and `/maintenance` at `1280×800` (desktop) and `390×844` (mobile) in both `data-theme="dark"` and `data-theme="light"`, failing CI on pixel diff `> 0.5%`.
