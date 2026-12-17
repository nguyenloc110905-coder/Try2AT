# Lab Theme System & Authoring Guide (`THM`)

This guide documents the Try2AT Lab Storefront Theme System (`apps/lab-shop/themes/`). Themes allow labs that share the commercial `lab-shop` runtime to look and feel like completely distinct real-world applications (grocer, electronics store, fashion atelier, bookshop, B2B portal, research blog, corporate HR intranet) **without changing any business logic or vulnerability behavior**.

---

## 1. Hardcoded UI Audit & Tokenization (`THM-001`..`THM-006`)

All storefront chrome and visual identity properties are separated from code into CSS custom properties emitted by `renderThemeCss()` (`apps/lab-shop/ui.ts`) and `resolveThemeCss()` (`apps/lab-shop/themes/tokens.ts`):

| Category        | Token Keys                                                           | CSS Variables                                                                 | Default Fallback                            |
| --------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------- |
| **Colors**      | `bg`, `fg`, `accent`, `surface`, `surfaceAlt`, `border`, `muted`     | `--bg`, `--fg`, `--accent`, `--surface`, `--surface-2`, `--border`, `--muted` | `#fff9f2`, `#241911`, `#c2410c`, `#ffffff`  |
| **Typography**  | `font`, `fontScale.{sm,base,lg,xl}`                                  | `--font`, `--fs-sm`, `--fs-base`, `--fs-lg`, `--fs-xl`                        | `0.875rem` / `1rem` / `1.25rem` / `1.75rem` |
| **Spacing**     | `space.{xs,sm,md,lg}`                                                | `--sp-xs`, `--sp-sm`, `--sp-md`, `--sp-lg`                                    | `0.25rem` / `0.5rem` / `1rem` / `1.5rem`    |
| **Radii**       | `radius.{sm,md,lg}`                                                  | `--rd-sm`, `--rd-md`, `--rd-lg`                                               | `4px` / `8px` / `12px`                      |
| **Brand Mark**  | `logoSvg`, `heroLayout`                                              | Rendered inside `.brand-mark.has-svg` + `body[data-hero-layout]`              | Monogram initials + `split`                 |
| **Domain Copy** | `copy.{addToCart,emptyCatalog,searchPlaceholder,heroCta,footerNote}` | Consumed by storefront views & footer                                         | Generic e-commerce strings                  |
| **Sample Data** | `sampleProducts[]`                                                   | Domain-matched products (`slug`, `name`, `category`, `price`, `sku`)          | Theme-specific starter items                |

---

## 2. Theme JSON Format & Zod Validation (`THM-007`..`THM-010`)

Every theme lives at `apps/lab-shop/themes/<theme-id>.json` and is validated at load time and in CI by `ThemeTokensSchema` (`apps/lab-shop/themes/theme.ts`):

- **Required fields:** `brand`, `tagline`, `bg`, `fg`, `accent`, `font`.
- **Automatic WCAG 2.1 AA guard (`THM-031`):**
  - `contrastRatio(fg, bg) >= 4.5`
  - `contrastRatio(fg, surface) >= 4.5`
  - `contrastRatio(accent, bg) >= 3.0` and `contrastRatio(accent, #ffffff) >= 3.0`
- **Vietnamese Diacritic Guard (`THM-032`):** `hasVietnameseSafeFont(font)` guarantees every stack includes a verified Vietnamese-safe font (`Inter`, `Noto`, `Roboto`, `Georgia`, `system-ui`, `sans-serif`, `serif`).
- **Safe Inline SVG Guard:** `logoSvg` must start with `<svg`, end with `</svg>`, and contain zero `<script>` tags.
- **Safe Fallback (`THM-010`):** `loadTheme(spec.theme)` automatically falls back to `DEFAULT_THEME_ID` (`minimart`) if `spec.theme` is omitted or missing in non-strict runtime mode.
- **Adjacent Lab Uniqueness:** `assertNoAdjacentDuplicateThemes()` guarantees no two consecutive labs in the same chapter share the same visual theme.

---

## 3. Registered Themes (`THM-013`..`THM-023`)

| Theme ID      | Brand           | Domain                     | Palette (`bg` / `fg` / `accent`)  | Hero Layout | Typography          |
| ------------- | --------------- | -------------------------- | --------------------------------- | ----------- | ------------------- |
| `minimart`    | MiniMart        | Neighborhood Grocer        | `#fff9f2` / `#241911` / `#c2410c` | `split`     | Georgia, Noto Serif |
| `fashion`     | Linen & Loom    | Contemporary Apparel       | `#faf8f5` / `#1c1917` / `#9a3412` | `editorial` | Noto Serif, Georgia |
| `volttech`    | VoltTech        | Electronics & Studio Audio | `#f4f7fb` / `#0f172a` / `#1d4ed8` | `banner`    | Inter, system-ui    |
| `bookstore`   | PageTurn Books  | Independent Bookshop       | `#fdfcf7` / `#1e293b` / `#0f766e` | `centered`  | Georgia, Noto Serif |
| `marketplace` | TradeHub B2B    | Enterprise Procurement     | `#f8fafc` / `#0f172a` / `#4338ca` | `split`     | Inter, system-ui    |
| `pulseblog`   | PulseBlog       | Security Research Journal  | `#ffffff` / `#111827` / `#b91c1c` | `editorial` | Inter, system-ui    |
| `corporate`   | Meridian People | Enterprise HR Intranet     | `#f8fafc` / `#0f172a` / `#0f766e` | `banner`    | Inter, system-ui    |

---

## 4. Image Asset Policy, License Registry & Fallback (`THM-025`..`THM-028`)

- **Approved Sources (`THM-025`):** 100% original Try2AT vector SVG marks and product glyphs (MIT license) — zero third-party copyrighted stock bitmaps or remote hotlinks.
- **Attribution Record (`THM-026`):** Every theme JSON explicitly declares `assets.source` and `assets.license`, verified by `apps/lab-shop/themes/theme.test.ts`.
- **Size Optimization (`THM-027`):** Every theme file (including inline SVG brand mark & sample catalog) stays strictly under `8 KB` (`< 2 KB` typical), guaranteeing instant catalog loads even on slow 3G connections.
- **Fallback Image (`THM-028`):** Missing product image URLs automatically resolve via `resolveProductImage()` to `FALLBACK_PRODUCT_IMAGE` (a crisp, self-contained inline SVG placeholder).

---

## 5. Theme-Independence Guarantee (`THM-012`, `THM-033`)

Themes are strictly presentational. `apps/lab-shop/themes/theme.test.ts` mounts `ch01-orders-idor` across all four core storefront themes (`minimart`, `fashion`, `volttech`, `bookstore`), confirms each renders its distinct brand and accent token, and executes the exact same exploit scenario to verify identical lab behavior across every theme.

---

## 6. Authoring a New Theme (`THM-030`, `THM-034`)

1. **Scaffold the theme file** using `scaffoldTheme('my-theme', { brand: 'My Store', accent: '#0f766e' })` from `cli/theme.ts`.
2. **Customize tokens** in `apps/lab-shop/themes/my-theme.json`:
   - Set distinct `bg`, `fg`, `accent`, `surface`, `radius`, `heroLayout`, and `font`.
   - Provide an original `<svg viewBox="0 0 32 32">` brand emblem in `logoSvg`.
   - Populate domain-specific `copy` and at least 3 `sampleProducts`.
   - Keep `assets: { source: "Try2AT Original Vector SVG", license: "MIT" }`.
3. **Reference in `lab.yaml`:** set `theme: my-theme` (ensuring adjacent labs in the same chapter use different themes).
4. **Verify in CI:** run `npm.cmd test` — `apps/lab-shop/themes/theme.test.ts` automatically validates Zod schema compliance, WCAG 2.1 AA contrast, Vietnamese font support, payload size, and adjacent-lab uniqueness.
