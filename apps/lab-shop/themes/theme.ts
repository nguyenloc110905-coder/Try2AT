import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import {
  DEFAULT_COPY,
  DEFAULT_FONT_SCALE,
  DEFAULT_RADIUS,
  DEFAULT_SPACE,
  DEFAULT_SURFACE,
  DEFAULT_THEME_ID,
  contrastRatio,
  hasVietnameseSafeFont,
  isValidHexColor,
  type ThemeTokens,
} from './tokens.ts';

const HexColorSchema = z
  .string()
  .trim()
  .refine(isValidHexColor, 'Color token must be a valid 3- or 6-digit hex color (e.g. #0f172a)');

export const ThemeFontScaleSchema = z.object({
  sm: z.string().trim().min(1),
  base: z.string().trim().min(1),
  lg: z.string().trim().min(1),
  xl: z.string().trim().min(1),
});

export const ThemeSpaceScaleSchema = z.object({
  xs: z.string().trim().min(1),
  sm: z.string().trim().min(1),
  md: z.string().trim().min(1),
  lg: z.string().trim().min(1),
});

export const ThemeRadiusScaleSchema = z.object({
  sm: z.string().trim().min(1),
  md: z.string().trim().min(1),
  lg: z.string().trim().min(1),
});

export const ThemeCopySchema = z.object({
  addToCart: z.string().trim().min(1),
  emptyCatalog: z.string().trim().min(1),
  searchPlaceholder: z.string().trim().min(1).optional(),
  heroCta: z.string().trim().min(1).optional(),
  footerNote: z.string().trim().min(1).optional(),
});

export const ThemeSampleProductSchema = z.object({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(1),
  category: z.string().trim().min(1),
  price: z.number().int().nonnegative(),
  description: z.string().trim().min(1),
  sku: z.string().trim().min(1),
  imageUrl: z.string().trim().optional(),
});

export const ThemeAssetAttributionSchema = z.object({
  source: z.string().trim().min(1),
  license: z.string().trim().min(1),
  notes: z.string().trim().optional(),
});

/** THM-008 / THM-031 / THM-032: Strict Zod schema for lab storefront theme files. */
export const ThemeTokensSchema = z
  .object({
    id: z
      .string()
      .trim()
      .regex(/^[a-z0-9-]+$/)
      .optional(),
    brand: z.string().trim().min(2, 'brand is required'),
    tagline: z.string().trim().min(4, 'tagline is required'),
    bg: HexColorSchema,
    fg: HexColorSchema,
    accent: HexColorSchema,
    surface: HexColorSchema.optional(),
    surfaceAlt: z.string().trim().min(1).optional(),
    border: z.string().trim().min(1).optional(),
    muted: z.string().trim().min(1).optional(),
    font: z
      .string()
      .trim()
      .min(3, 'font stack is required')
      .refine(hasVietnameseSafeFont, 'font stack must include a Vietnamese-safe font fallback'),
    fontScale: ThemeFontScaleSchema.optional(),
    space: ThemeSpaceScaleSchema.optional(),
    radius: ThemeRadiusScaleSchema.optional(),
    heroLayout: z.enum(['split', 'centered', 'editorial', 'banner']).optional(),
    logoSvg: z
      .string()
      .trim()
      .refine(
        (s) => s.startsWith('<svg') && s.endsWith('</svg>') && !/<script/i.test(s),
        'logoSvg must be a safe inline <svg>...</svg> without <script>',
      )
      .optional(),
    copy: ThemeCopySchema.optional(),
    sampleProducts: z.array(ThemeSampleProductSchema).optional(),
    assets: ThemeAssetAttributionSchema.optional(),
  })
  .superRefine((data, ctx) => {
    const bgRatio = contrastRatio(data.fg, data.bg);
    if (bgRatio < 4.5) {
      ctx.addIssue({
        code: 'custom',
        path: ['fg'],
        message: `fg/bg contrast ratio (${bgRatio}:1) is below WCAG 2.1 AA minimum (4.5:1)`,
      });
    }
    const surface = data.surface ?? DEFAULT_SURFACE.surface;
    const surfaceRatio = contrastRatio(data.fg, surface);
    if (surfaceRatio < 4.5) {
      ctx.addIssue({
        code: 'custom',
        path: ['surface'],
        message: `fg/surface contrast ratio (${surfaceRatio}:1) is below WCAG 2.1 AA minimum (4.5:1)`,
      });
    }
    const accentOnBg = contrastRatio(data.accent, data.bg);
    const accentOnWhite = contrastRatio(data.accent, '#ffffff');
    if (accentOnBg < 3.0 || accentOnWhite < 3.0) {
      ctx.addIssue({
        code: 'custom',
        path: ['accent'],
        message: `accent contrast (on bg ${accentOnBg}:1, on white ${accentOnWhite}:1) must be >= 3.0:1`,
      });
    }
  });

export interface ThemeValidationResult {
  ok: boolean;
  theme?: ThemeTokens;
  errors: string[];
  contrast?: {
    fgOnBg: number;
    fgOnSurface: number;
    accentOnBg: number;
  };
}

export interface ThemeRegistryEntry {
  id: string;
  brand: string;
  tagline: string;
  bg: string;
  fg: string;
  accent: string;
  font: string;
  heroLayout: string;
  sampleProductCount: number;
  contrastFgBg: number;
}

export const THEMES_DIR = import.meta.dirname;

/** Validate an arbitrary theme payload against ThemeTokensSchema + WCAG AA contrast rules. */
export function validateTheme(raw: unknown, id?: string): ThemeValidationResult {
  const parsed = ThemeTokensSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) =>
        i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message,
      ),
    };
  }
  const d = parsed.data;
  const surface = d.surface ?? DEFAULT_SURFACE.surface;
  const theme: ThemeTokens = {
    ...d,
    id: d.id ?? id,
    surface,
    surfaceAlt: d.surfaceAlt ?? DEFAULT_SURFACE.surfaceAlt,
    border: d.border ?? DEFAULT_SURFACE.border,
    muted: d.muted ?? DEFAULT_SURFACE.muted,
    fontScale: d.fontScale ?? { ...DEFAULT_FONT_SCALE },
    space: d.space ?? { ...DEFAULT_SPACE },
    radius: d.radius ?? { ...DEFAULT_RADIUS },
    heroLayout: d.heroLayout ?? 'split',
    copy: { ...DEFAULT_COPY, ...(d.copy ?? {}) },
  };
  return {
    ok: true,
    theme,
    errors: [],
    contrast: {
      fgOnBg: contrastRatio(theme.fg, theme.bg),
      fgOnSurface: contrastRatio(theme.fg, surface),
      accentOnBg: contrastRatio(theme.accent, theme.bg),
    },
  };
}

const BUILTIN_FALLBACK_THEME: ThemeTokens = {
  id: DEFAULT_THEME_ID,
  brand: 'MiniMart',
  tagline: 'Fresh groceries & daily essentials delivered in two hours',
  bg: '#fff9f2',
  fg: '#241911',
  accent: '#c2410c',
  surface: '#ffffff',
  surfaceAlt: 'rgba(36, 25, 17, 0.04)',
  border: 'rgba(36, 25, 17, 0.14)',
  muted: '#5c4637',
  font: "Georgia, 'Noto Serif', serif",
  fontScale: { ...DEFAULT_FONT_SCALE },
  space: { ...DEFAULT_SPACE },
  radius: { ...DEFAULT_RADIUS },
  heroLayout: 'split',
  copy: { ...DEFAULT_COPY },
};

/**
 * THM-009 / THM-010: Load a lab theme by ID, validating via Zod and safely falling back
 * to the default theme (`minimart`) if omitted, missing, or invalid.
 */
export function loadTheme(
  themeId?: string | null,
  opts: { themesDir?: string; strict?: boolean } = {},
): ThemeTokens {
  const dir = opts.themesDir ?? THEMES_DIR;
  const requested = typeof themeId === 'string' && themeId.trim() ? themeId.trim() : '';
  const candidateId = requested && /^[a-z0-9-]+$/.test(requested) ? requested : DEFAULT_THEME_ID;

  const tryRead = (id: string): ThemeValidationResult | null => {
    const filePath = join(dir, `${id}.json`);
    if (!existsSync(filePath)) return null;
    try {
      const raw = JSON.parse(readFileSync(filePath, 'utf8')) as unknown;
      return validateTheme(raw, id);
    } catch (err) {
      return {
        ok: false,
        errors: [err instanceof Error ? err.message : String(err)],
      };
    }
  };

  const first = tryRead(candidateId);
  if (first?.ok && first.theme) return first.theme;

  if (opts.strict) {
    const detail = first ? first.errors.join('; ') : `Theme file "${candidateId}.json" not found`;
    throw new Error(`Invalid theme "${candidateId}": ${detail}`);
  }

  if (candidateId !== DEFAULT_THEME_ID) {
    const fallback = tryRead(DEFAULT_THEME_ID);
    if (fallback?.ok && fallback.theme) return fallback.theme;
  }

  return { ...BUILTIN_FALLBACK_THEME };
}

/** Enumerate all valid themes registered in `apps/lab-shop/themes/` for preview & tooling. */
export function listThemes(themesDir = THEMES_DIR): ThemeRegistryEntry[] {
  if (!existsSync(themesDir)) return [];
  const files = readdirSync(themesDir)
    .filter((f) => f.endsWith('.json'))
    .sort();
  const entries: ThemeRegistryEntry[] = [];
  for (const file of files) {
    const id = file.replace(/\.json$/, '');
    const raw = JSON.parse(readFileSync(join(themesDir, file), 'utf8')) as unknown;
    const res = validateTheme(raw, id);
    if (!res.ok || !res.theme) {
      throw new Error(`Theme "${id}" failed validation: ${res.errors.join('; ')}`);
    }
    const t = res.theme;
    entries.push({
      id,
      brand: t.brand,
      tagline: t.tagline,
      bg: t.bg,
      fg: t.fg,
      accent: t.accent,
      font: t.font,
      heroLayout: t.heroLayout ?? 'split',
      sampleProductCount: t.sampleProducts?.length ?? 0,
      contrastFgBg: res.contrast?.fgOnBg ?? contrastRatio(t.fg, t.bg),
    });
  }
  return entries;
}

export interface ChapterLabThemeRef {
  id: string;
  chapter: number;
  order?: number;
  theme: string;
}

/**
 * Guarantee no two adjacent labs within the same chapter share the exact same visual theme
 * so consecutive lessons always look visually distinct to learners.
 */
export function findAdjacentDuplicateThemes(labs: readonly ChapterLabThemeRef[]): string[] {
  const byChapter = new Map<number, ChapterLabThemeRef[]>();
  for (const lab of labs) {
    const list = byChapter.get(lab.chapter) ?? [];
    list.push(lab);
    byChapter.set(lab.chapter, list);
  }
  const violations: string[] = [];
  for (const [chapter, list] of [...byChapter.entries()].sort((a, b) => a[0] - b[0])) {
    const ordered = [...list].sort((a, b) => {
      if (a.order !== undefined && b.order !== undefined && a.order !== b.order) {
        return a.order - b.order;
      }
      return a.id.localeCompare(b.id);
    });
    for (let i = 1; i < ordered.length; i++) {
      if (ordered[i - 1].theme === ordered[i].theme) {
        violations.push(
          `Chapter ${chapter}: adjacent labs "${ordered[i - 1].id}" and "${ordered[i].id}" share theme "${ordered[i].theme}"`,
        );
      }
    }
  }
  return violations;
}

export function assertNoAdjacentDuplicateThemes(labs: readonly ChapterLabThemeRef[]): void {
  const violations = findAdjacentDuplicateThemes(labs);
  if (violations.length > 0) {
    throw new Error(`Adjacent duplicate lab themes detected:\n- ${violations.join('\n- ')}`);
  }
}
