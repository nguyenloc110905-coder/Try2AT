'use client';
import { useEffect, useState } from 'react';
import {
  THEME_CHANGE_EVENT,
  applyThemePreference,
  readStoredThemePreference,
  resolveEffectiveTheme,
} from './ThemeSync';
import { localText } from '../lib/admin-vi';

/** Compact Dark/Light theme toggle synced with `<ThemeSync />` and `localStorage`. */
export default function ThemeToggle({ className = 'nav-theme-btn' }: { className?: string }) {
  const [effectiveTheme, setEffectiveTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    const sync = () => {
      const current = document.documentElement.dataset.theme;
      if (current === 'light' || current === 'dark') {
        setEffectiveTheme(current);
      } else {
        setEffectiveTheme(resolveEffectiveTheme(readStoredThemePreference()));
      }
    };
    sync();
    window.addEventListener(THEME_CHANGE_EVENT, sync);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, sync);
  }, []);

  function toggle() {
    const next = effectiveTheme === 'dark' ? 'light' : 'dark';
    setEffectiveTheme(applyThemePreference(next));
  }

  const label = localText(
    effectiveTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
  );

  return (
    <button type="button" className={className} onClick={toggle} aria-label={label} title={label}>
      <span aria-hidden="true">{effectiveTheme === 'dark' ? '☀' : '☾'}</span>
    </button>
  );
}
