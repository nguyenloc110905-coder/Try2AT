import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateTheme } from '../apps/lab-shop/themes/theme.ts';
import {
  DEFAULT_COPY,
  DEFAULT_FONT_SCALE,
  DEFAULT_RADIUS,
  DEFAULT_SPACE,
  DEFAULT_SURFACE,
  contrastRatio,
  type ThemeTokens,
} from '../apps/lab-shop/themes/tokens.ts';

/** THM-030: Script tạo khung theme mới cho apps/lab-shop/themes, kiểm tra đầy đủ schema Zod + WCAG AA. */
export function scaffoldTheme(
  id: string,
  opts: Partial<ThemeTokens> = {},
  themesDir = join(import.meta.dirname, '..', 'apps', 'lab-shop', 'themes'),
): string {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Tên theme không hợp lệ: ${id}`);
  const file = join(themesDir, `${id}.json`);
  if (existsSync(file)) throw new Error(`Theme đã tồn tại: ${id}`);

  const accent = opts.accent ?? '#1d4ed8';
  const brand = opts.brand ?? id;
  const initials = brand
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const theme: ThemeTokens = {
    id,
    brand,
    tagline: opts.tagline ?? 'Modern online storefront & digital catalog',
    bg: opts.bg ?? '#ffffff',
    fg: opts.fg ?? '#0f172a',
    accent,
    surface: opts.surface ?? DEFAULT_SURFACE.surface,
    surfaceAlt: opts.surfaceAlt ?? DEFAULT_SURFACE.surfaceAlt,
    border: opts.border ?? DEFAULT_SURFACE.border,
    muted: opts.muted ?? DEFAULT_SURFACE.muted,
    font: opts.font ?? 'Inter, system-ui, -apple-system, sans-serif',
    fontScale: opts.fontScale ?? { ...DEFAULT_FONT_SCALE },
    space: opts.space ?? { ...DEFAULT_SPACE },
    radius: opts.radius ?? { ...DEFAULT_RADIUS },
    heroLayout: opts.heroLayout ?? 'split',
    logoSvg:
      opts.logoSvg ??
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="${accent}"/><text x="16" y="21" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-size="13" font-weight="700">${initials}</text></svg>`,
    copy: opts.copy ?? { ...DEFAULT_COPY },
    sampleProducts: opts.sampleProducts ?? [
      {
        slug: `${id}-starter-item`,
        name: `${brand} Starter Item`,
        category: 'featured',
        price: 2500,
        description: `Signature featured product for ${brand}.`,
        sku: `${id.slice(0, 3).toUpperCase()}-001`,
      },
    ],
    assets: opts.assets ?? {
      source: 'Try2AT Original Vector SVG',
      license: 'MIT',
    },
  };

  if (contrastRatio(theme.fg, theme.bg) < 4.5) {
    throw new Error(`Độ tương phản fg/bg của ${id} dưới chuẩn WCAG AA (4.5).`);
  }

  const check = validateTheme(theme, id);
  if (!check.ok) {
    throw new Error(`Theme ${id} không đạt chuẩn schema/WCAG AA: ${check.errors.join('; ')}`);
  }

  mkdirSync(themesDir, { recursive: true });
  writeFileSync(file, JSON.stringify(theme, null, 2) + '\n', 'utf8');
  return file;
}
