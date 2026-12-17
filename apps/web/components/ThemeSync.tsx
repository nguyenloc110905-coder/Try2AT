'use client';
import { useEffect } from 'react';

export type ThemePreference = 'dark' | 'light' | 'system';

const STORAGE_KEY = 'try2at:theme';

function resolveEffectiveTheme(pref: ThemePreference): 'dark' | 'light' {
  if (pref === 'light' || pref === 'dark') return pref;
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: light)').matches
  ) {
    return 'light';
  }
  return 'dark';
}

export function applyThemePreference(pref: ThemePreference) {
  if (typeof document === 'undefined') return;
  const resolved = resolveEffectiveTheme(pref);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  try {
    window.localStorage.setItem(STORAGE_KEY, pref);
  } catch {
    // Ignore storage restriction.
  }
}

/**
 * Syncs the document's `data-theme` attribute with `preferences.theme` (DSN-003 / DSN-004).
 */
export default function ThemeSync({ preference }: { preference?: ThemePreference }) {
  useEffect(() => {
    let activePref: ThemePreference = preference ?? 'dark';
    if (!preference && typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        activePref = saved;
      }
    }
    applyThemePreference(activePref);

    if (activePref !== 'system' || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => applyThemePreference('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preference]);

  return null;
}
