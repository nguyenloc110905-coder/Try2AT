/**
 * THM-002 / THM-003 / THM-004 / THM-006 / THM-028 / THM-031 / THM-032:
 * Token giao diện, font hỗ trợ tiếng Việt, kiểm tra độ tương phản WCAG và ảnh dự phòng.
 */
export interface ThemeTokens {
  brand: string;
  tagline: string;
  bg: string;
  fg: string;
  accent: string;
  font: string;
  fontScale?: { sm: string; base: string; lg: string; xl: string };
  space?: { xs: string; sm: string; md: string; lg: string };
  radius?: { sm: string; md: string; lg: string };
  copy?: { addToCart: string; emptyCatalog: string };
}

export const DEFAULT_FONT_SCALE = {
  sm: '0.875rem',
  base: '1rem',
  lg: '1.25rem',
  xl: '1.75rem',
} as const;

export const DEFAULT_SPACE = {
  xs: '0.25rem',
  sm: '0.5rem',
  md: '1rem',
  lg: '1.5rem',
} as const;

export const DEFAULT_RADIUS = {
  sm: '4px',
  md: '8px',
  lg: '12px',
} as const;

export const DEFAULT_COPY = {
  addToCart: 'Thêm vào giỏ',
  emptyCatalog: 'Chưa có sản phẩm.',
} as const;

export const FALLBACK_PRODUCT_IMAGE =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="%23eee"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%23666" font-size="12">No Image</text></svg>';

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
  const linearize = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

/** THM-031: Tính tỷ lệ tương phản WCAG 2.1 giữa hai mã màu hex. */
export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relLuminance(hexToRgb(hexA));
  const l2 = relLuminance(hexToRgb(hexB));
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

/** THM-032: Kiểm tra font có fallback chuẩn hỗ trợ dấu tiếng Việt. */
export function hasVietnameseSafeFont(fontFamily: string): boolean {
  const low = fontFamily.toLowerCase();
  return ['serif', 'sans-serif', 'system-ui', 'inter', 'noto', 'roboto', 'georgia'].some((f) =>
    low.includes(f),
  );
}

export function resolveThemeCss(t: ThemeTokens): string {
  const fs = t.fontScale ?? DEFAULT_FONT_SCALE;
  const sp = t.space ?? DEFAULT_SPACE;
  const rd = t.radius ?? DEFAULT_RADIUS;
  return `:root{--bg:${t.bg};--fg:${t.fg};--accent:${t.accent};--font:${t.font};--fs-sm:${fs.sm};--fs-base:${fs.base};--fs-lg:${fs.lg};--fs-xl:${fs.xl};--sp-xs:${sp.xs};--sp-sm:${sp.sm};--sp-md:${sp.md};--sp-lg:${sp.lg};--rd-sm:${rd.sm};--rd-md:${rd.md};--rd-lg:${rd.lg}}`;
}
