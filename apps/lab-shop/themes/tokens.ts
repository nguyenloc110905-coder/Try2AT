/**
 * THM-001..THM-008 / THM-025..THM-032:
 * Complete tokenized design system for lab storefronts: colors, typography scale,
 * spacing, border radii, brand SVG marks, domain copy, sample catalog data,
 * asset attribution, WCAG 2.1 AA contrast checking, and Vietnamese font safety.
 */

export interface ThemeFontScale {
  sm: string;
  base: string;
  lg: string;
  xl: string;
}

export interface ThemeSpaceScale {
  xs: string;
  sm: string;
  md: string;
  lg: string;
}

export interface ThemeRadiusScale {
  sm: string;
  md: string;
  lg: string;
}

export interface ThemeCopy {
  addToCart: string;
  emptyCatalog: string;
  searchPlaceholder?: string;
  heroCta?: string;
  footerNote?: string;
}

export interface ThemeSampleProduct {
  slug: string;
  name: string;
  category: string;
  price: number;
  description: string;
  sku: string;
  imageUrl?: string;
}

export interface ThemeAssetAttribution {
  source: string;
  license: string;
  notes?: string;
}

export type ThemeHeroLayout = 'split' | 'centered' | 'editorial' | 'banner';

export interface ThemeTokens {
  id?: string;
  brand: string;
  tagline: string;
  bg: string;
  fg: string;
  accent: string;
  surface?: string;
  surfaceAlt?: string;
  border?: string;
  muted?: string;
  font: string;
  fontScale?: ThemeFontScale;
  space?: ThemeSpaceScale;
  radius?: ThemeRadiusScale;
  heroLayout?: ThemeHeroLayout;
  logoSvg?: string;
  copy?: ThemeCopy;
  sampleProducts?: ThemeSampleProduct[];
  assets?: ThemeAssetAttribution;
}

export const DEFAULT_THEME_ID = 'minimart';

export const DEFAULT_SURFACE = {
  surface: '#ffffff',
  surfaceAlt: 'rgba(15, 23, 42, 0.04)',
  border: 'rgba(15, 23, 42, 0.12)',
  muted: '#475569',
} as const;

export const DEFAULT_FONT_SCALE: ThemeFontScale = {
  sm: '0.875rem',
  base: '1rem',
  lg: '1.25rem',
  xl: '1.75rem',
};

export const DEFAULT_SPACE: ThemeSpaceScale = {
  xs: '0.25rem',
  sm: '0.5rem',
  md: '1rem',
  lg: '1.5rem',
};

export const DEFAULT_RADIUS: ThemeRadiusScale = {
  sm: '4px',
  md: '8px',
  lg: '12px',
};

export const DEFAULT_COPY: Required<ThemeCopy> = {
  addToCart: 'Add to cart',
  emptyCatalog: 'No products available.',
  searchPlaceholder: 'Search products...',
  heroCta: 'Browse catalog',
  footerNote: 'Simulated lab storefront powered by Try2AT.',
};

export const FALLBACK_PRODUCT_IMAGE =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" rx="12" fill="%23f1f5f9"/><rect x="28" y="30" width="64" height="44" rx="6" fill="none" stroke="%2364748b" stroke-width="3"/><circle cx="46" cy="46" r="6" fill="%2394a3b8"/><path d="M32 68l18-16 14 12 10-8 14 12" fill="none" stroke="%2364748b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><text x="60" y="96" text-anchor="middle" fill="%23475569" font-family="system-ui,sans-serif" font-size="11">No Image</text></svg>';

/** THM-028: Safely resolve product image URL, falling back to lightweight inline SVG when empty. */
export function resolveProductImage(imageUrl?: string | null): string {
  const trimmed = typeof imageUrl === 'string' ? imageUrl.trim() : '';
  return trimmed.length > 0 ? trimmed : FALLBACK_PRODUCT_IMAGE;
}

export function isValidHexColor(hex: string): boolean {
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relLuminance([r, g, b]: [number, number, number]): number {
  const lin = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

/** THM-031: Compute WCAG 2.1 relative luminance contrast ratio between two hex colors. */
export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relLuminance(hexToRgb(hexA));
  const l2 = relLuminance(hexToRgb(hexB));
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

/** THM-032: Verify font stack includes a Vietnamese-diacritic-safe typeface/fallback. */
export function hasVietnameseSafeFont(fontFamily: string): boolean {
  const low = fontFamily.toLowerCase();
  return [
    'serif',
    'sans-serif',
    'system-ui',
    'inter',
    'noto',
    'roboto',
    'georgia',
    'be vietnam',
    'ibm plex',
    'plus jakarta',
  ].some((f) => low.includes(f));
}

export function resolveThemeCss(t: ThemeTokens): string {
  const fs = t.fontScale ?? DEFAULT_FONT_SCALE;
  const sp = t.space ?? DEFAULT_SPACE;
  const rd = t.radius ?? DEFAULT_RADIUS;
  const surface = t.surface ?? DEFAULT_SURFACE.surface;
  const surfaceAlt = t.surfaceAlt ?? DEFAULT_SURFACE.surfaceAlt;
  const border = t.border ?? DEFAULT_SURFACE.border;
  const muted = t.muted ?? DEFAULT_SURFACE.muted;
  return `:root{--bg:${t.bg};--fg:${t.fg};--accent:${t.accent};--surface:${surface};--surface-2:${surfaceAlt};--border:${border};--muted:${muted};--font:${t.font};--fs-sm:${fs.sm};--fs-base:${fs.base};--fs-lg:${fs.lg};--fs-xl:${fs.xl};--sp-xs:${sp.xs};--sp-sm:${sp.sm};--sp-md:${sp.md};--sp-lg:${sp.lg};--rd-sm:${rd.sm};--rd-md:${rd.md};--rd-lg:${rd.lg}}`;
}
