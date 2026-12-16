/** DSN-010: Tham chiếu token thiết kế dùng chung cho mã nguồn giao diện. */

export const THEME_COLOR_DARK = '#0a0c10';
export const THEME_COLOR_LIGHT = '#f8fafc';

export const COLOR_TOKENS = {
  bg: 'var(--bg)',
  bgSubtle: 'var(--bg2)',
  surface: 'var(--card)',
  border: 'var(--line)',
  borderHover: 'var(--line-hover)',
  text: 'var(--fg)',
  textMuted: 'var(--muted)',
  accent: 'var(--accent)',
  accentHover: 'var(--accent-hover)',
  accentInk: 'var(--accent-ink)',
  success: 'var(--success)',
  warn: 'var(--warn)',
  danger: 'var(--danger)',
} as const;

export const SPACE_TOKENS = {
  1: 'var(--space-1)',
  2: 'var(--space-2)',
  3: 'var(--space-3)',
  4: 'var(--space-4)',
  5: 'var(--space-5)',
  6: 'var(--space-6)',
  8: 'var(--space-8)',
  10: 'var(--space-10)',
  12: 'var(--space-12)',
  16: 'var(--space-16)',
  24: 'var(--space-24)',
} as const;

export const RADIUS_TOKENS = {
  sm: 'var(--radius-sm)',
  md: 'var(--radius-md)',
  lg: 'var(--radius-lg)',
  pill: 'var(--radius-pill)',
} as const;

export const SHADOW_TOKENS = {
  sm: 'var(--shadow-sm)',
  md: 'var(--shadow-md)',
  lg: 'var(--shadow-lg)',
} as const;

export const TEXT_TOKENS = {
  xs: 'var(--text-xs)',
  sm: 'var(--text-sm)',
  base: 'var(--text-base)',
  lg: 'var(--text-lg)',
  xl: 'var(--text-xl)',
  '2xl': 'var(--text-2xl)',
} as const;
