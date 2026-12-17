export interface ShortcutItem {
  keys: string[];
  description: string;
  scope: 'Global' | 'Navigation' | 'Lab & Search';
}

export const KEYBOARD_SHORTCUTS: readonly ShortcutItem[] = [
  {
    keys: ['Ctrl', 'K'],
    description: 'Open global Command Palette (or ⌘K on macOS)',
    scope: 'Global',
  },
  { keys: ['?'], description: 'Open or close keyboard shortcuts help', scope: 'Global' },
  { keys: ['Esc'], description: 'Close active modal, dialog, or mobile drawer', scope: 'Global' },
  { keys: ['/'], description: 'Focus search input on the current page', scope: 'Lab & Search' },
  { keys: ['g', 'h'], description: 'Go to Dashboard (/home)', scope: 'Navigation' },
  { keys: ['g', 'l'], description: 'Go to All labs (/labs)', scope: 'Navigation' },
  { keys: ['g', 'p'], description: 'Go to Progress & Analytics (/progress)', scope: 'Navigation' },
  {
    keys: ['g', 'r'],
    description: 'Go to Ranking / Leaderboard (/leaderboard)',
    scope: 'Navigation',
  },
  { keys: ['g', 'c'], description: 'Go to Community Writeups (/community)', scope: 'Navigation' },
  { keys: ['g', 'a'], description: 'Go to Account & Profile (/profile)', scope: 'Navigation' },
] as const;

export const GO_SHORTCUT_ROUTES: Readonly<Record<string, string>> = {
  h: '/home',
  l: '/labs',
  p: '/progress',
  r: '/leaderboard',
  c: '/community',
  a: '/profile',
};

/**
 * Returns true if the event target is an editable field where single-key shortcuts
 * must be ignored so users can type freely.
 */
export function isEditableTarget(
  target: { tagName?: string; isContentEditable?: boolean } | null | undefined,
): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = (target.tagName ?? '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export type ShortcutAction =
  | { type: 'toggle-help' }
  | { type: 'focus-search' }
  | { type: 'navigate'; href: string }
  | { type: 'close' }
  | { type: 'chord-g' }
  | { type: 'none' };

/**
 * Pure key-event resolver for global shortcuts (easy to unit-test without DOM).
 */
export function resolveShortcutAction(
  event: {
    key: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
  },
  opts: {
    editable: boolean;
    chordPrefix: string | null;
  },
): ShortcutAction {
  if (event.key === 'Escape') return { type: 'close' };
  if (event.ctrlKey || event.metaKey || event.altKey) return { type: 'none' };
  if (opts.editable) return { type: 'none' };

  const key = event.key;
  if (opts.chordPrefix === 'g') {
    const dest = GO_SHORTCUT_ROUTES[key.toLowerCase()];
    return dest ? { type: 'navigate', href: dest } : { type: 'none' };
  }

  if (key === '?') return { type: 'toggle-help' };
  if (key === '/') return { type: 'focus-search' };
  if (key.toLowerCase() === 'g') return { type: 'chord-g' };

  return { type: 'none' };
}
