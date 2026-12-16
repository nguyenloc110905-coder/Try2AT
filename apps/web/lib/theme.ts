export type ThemePreference = 'system' | 'light' | 'dark';
export type EffectiveTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'try2at:theme';

/** DSN-053: Chưa chọn gì (hoặc 'system') thì đi theo chế độ màu của hệ điều hành. */
export function resolveEffectiveTheme(
  saved: string | null | undefined,
  systemPrefersLight: boolean,
): EffectiveTheme {
  if (saved === 'light' || saved === 'dark') return saved;
  return systemPrefersLight ? 'light' : 'dark';
}

export function subscribeSystemTheme(onChange: (effective: EffectiveTheme) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const mq = window.matchMedia('(prefers-color-scheme: light)');
  const listener = () => {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved !== 'light' && saved !== 'dark') {
      onChange(mq.matches ? 'light' : 'dark');
    }
  };
  mq.addEventListener('change', listener);
  return () => mq.removeEventListener('change', listener);
}
