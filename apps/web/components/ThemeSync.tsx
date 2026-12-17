'use client';
import { useEffect } from 'react';

export type ThemePreference = 'dark' | 'light' | 'system';

const STORAGE_KEY = 'try2at:theme';
export const THEME_CHANGE_EVENT = 'try2at:theme-changed';

export function resolveEffectiveTheme(pref: ThemePreference): 'dark' | 'light' {
  if (pref === 'light' || pref === 'dark') return pref;
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: light)').matches
  ) {
    return 'light';
  }
  return 'dark';
}

export function readStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
  } catch {
    // Ignore storage restriction.
  }
  return 'dark';
}

export function applyThemePreference(pref: ThemePreference): 'dark' | 'light' {
  const resolved = resolveEffectiveTheme(pref);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      // Ignore storage restriction.
    }
    window.dispatchEvent(
      new CustomEvent(THEME_CHANGE_EVENT, {
        detail: { preference: pref, resolved },
      }),
    );
  }
  return resolved;
}

/**
 * Syncs the document's `data-theme` attribute with `preferences.theme` or `localStorage` (DSN-003 / DSN-004).
 */
export default function ThemeSync({ preference }: { preference?: ThemePreference }) {
  useEffect(() => {
    const activePref: ThemePreference = preference ?? readStoredThemePreference();
    applyThemePreference(activePref);

    if (activePref !== 'system' || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => applyThemePreference('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preference]);

  return null;
}
