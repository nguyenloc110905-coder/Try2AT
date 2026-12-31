'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import { fetchShared } from '../lib/api-cache';
import { SECURITY_TOPICS } from '../lib/topics';
import type { LabSummary } from '../lib/types';
import styles from './CommandPalette.module.css';

type PaletteGroup =
  | 'Quick Navigation'
  | 'Live Labs'
  | 'Certification Exams'
  | 'Learning Paths'
  | 'Academy Topics (31)';

interface PaletteItem {
  id: string;
  group: PaletteGroup;
  title: string;
  subtitle: string;
  href: string;
  workspaceHref?: string;
  badge?: string;
  solved?: boolean;
  keywords: string;
}

const QUICK_NAV_ITEMS: PaletteItem[] = [
  {
    id: 'nav-home',
    group: 'Quick Navigation',
    title: 'Dashboard',
    subtitle: 'Daily featured lab, active missions, and quick stats',
    href: '/home',
    keywords: 'home dashboard overview missions',
  },
  {
    id: 'nav-topics',
    group: 'Quick Navigation',
    title: 'Learn (31 Topics)',
    subtitle: 'Full OWASP Top 10, API Security, and AI/MCP curriculum',
    href: '/topics',
    keywords: 'learn topics curriculum owasp cwe 31',
  },
  {
    id: 'nav-labs',
    group: 'Quick Navigation',
    title: 'All Labs',
    subtitle: 'Browse and filter every live runnable security lab',
    href: '/labs',
    keywords: 'labs catalog live practice challenges',
  },
  {
    id: 'nav-exam',
    group: 'Quick Navigation',
    title: 'Practical Exams',
    subtitle: 'Timed TCWA, TCWP, and TCAE certification assessments',
    href: '/exam',
    keywords: 'exam certification tcwa tcwp tcae practical',
  },
  {
    id: 'nav-progress',
    group: 'Quick Navigation',
    title: 'Progress & Radar',
    subtitle: '6-domain skill radar, velocity, study plan, and certificates',
    href: '/progress',
    keywords: 'progress analytics radar heatmap badges certificates',
  },
  {
    id: 'nav-leaderboard',
    group: 'Quick Navigation',
    title: 'Ranking & Leagues',
    subtitle: 'Seasonal Hall of Fame, leagues, ELO, and First Bloods',
    href: '/leaderboard',
    keywords: 'ranking leaderboard hall of fame leagues elo first blood',
  },
  {
    id: 'nav-community',
    group: 'Quick Navigation',
    title: 'Community Writeups',
    subtitle: 'Anti-spoiler methodology writeups and peer discussions',
    href: '/community',
    keywords: 'community writeups discussions methodology solutions',
  },
  {
    id: 'nav-profile',
    group: 'Quick Navigation',
    title: 'Account & API Keys',
    subtitle: 'Profile handle, sessions, API tokens, and preferences',
    href: '/profile',
    keywords: 'account profile settings api keys tokens sessions',
  },
];

const EXAM_ITEMS: PaletteItem[] = [
  {
    id: 'exam-tcwa',
    group: 'Certification Exams',
    title: 'TCWA — Try2AT Certified Web Associate',
    subtitle: 'Practical associate exam · Foundational OWASP & access control',
    href: '/exam',
    badge: 'TCWA',
    keywords: 'tcwa associate exam certification',
  },
  {
    id: 'exam-tcwp',
    group: 'Certification Exams',
    title: 'TCWP — Try2AT Certified Web Practitioner',
    subtitle: 'Practical practitioner exam · Multi-stage auth, logic, and API labs',
    href: '/exam',
    badge: 'TCWP',
    keywords: 'tcwp practitioner exam certification',
  },
  {
    id: 'exam-tcae',
    group: 'Certification Exams',
    title: 'TCAE — Try2AT Certified Application Expert',
    subtitle: 'Practical expert exam · Advanced full-stack & AI/MCP security',
    href: '/exam',
    badge: 'TCAE',
    keywords: 'tcae expert exam certification',
  },
];

const LEARNING_PATH_ITEMS: PaletteItem[] = [
  {
    id: 'path-owasp-core',
    group: 'Learning Paths',
    title: 'OWASP Core — OWASP Web Security Core',
    subtitle: 'Access control, SQL injection, XSS, CSRF, and authentication fundamentals',
    href: '/paths/owasp-core',
    badge: 'Spark',
    keywords: 'owasp core learning path beginner fundamentals',
  },
  {
    id: 'path-auth-logic',
    group: 'Learning Paths',
    title: 'Auth & Logic — Authentication & Business Logic',
    subtitle: 'Session handling, MFA, JWT signatures, OAuth state, and checkout flows',
    href: '/paths/auth-business-logic',
    badge: 'Blade',
    keywords: 'auth logic business authentication jwt oauth mfa path',
  },
  {
    id: 'path-api-mastery',
    group: 'Learning Paths',
    title: 'API Mastery — API, GraphQL & Injection Mastery',
    subtitle: 'UNION SQLi, NoSQL operators, GraphQL, REST APIs, and path traversal',
    href: '/paths/api-injection',
    badge: 'Blade',
    keywords: 'api mastery graphql injection rest traversal path',
  },
  {
    id: 'path-client-ai',
    group: 'Learning Paths',
    title: 'Client & AI — Client-Side & AI/MCP Security',
    subtitle: 'Stored/DOM XSS, CORS, LLM excessive agency, and MCP authorization',
    href: '/paths/client-ai-frontier',
    badge: 'Phantom',
    keywords: 'client ai llm mcp xss cors frontier path',
  },
  {
    id: 'path-injection',
    group: 'Learning Paths',
    title: 'Injection Frontline',
    subtitle: 'SQL, NoSQL, command, template, XML and prototype pollution',
    href: '/paths/injection-frontline',
    badge: 'Blade',
    keywords: 'injection sqli nosql xxe ssti path',
  },
  {
    id: 'path-identity',
    group: 'Learning Paths',
    title: 'Identity & Abuse Resistance',
    subtitle: 'Weak tokens, recovery flows, race windows, method overrides',
    href: '/paths/identity-abuse',
    badge: 'Blade',
    keywords: 'jwt race reset identity path',
  },
];

const TOPIC_ITEMS: PaletteItem[] = SECURITY_TOPICS.map((t) => ({
  id: `topic-${t.slug}`,
  group: 'Academy Topics (31)',
  title: t.title,
  subtitle: `${t.standardRef} · ${t.summary}`,
  href: `/topics/${t.slug}`,
  badge: 'Topic',
  keywords: `${t.slug} ${t.title} ${t.standardRef} ${t.summary}`,
}));

function fuzzyScore(item: PaletteItem, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const title = item.title.toLowerCase();
  const hay = `${title} ${item.subtitle.toLowerCase()} ${item.keywords.toLowerCase()}`;

  if (item.group === 'Live Labs' && item.id.toLowerCase() === `lab-${q}`) return 130;
  if (title === q) return 120;
  if (title.startsWith(q)) return 95;
  if (title.includes(q)) return 75;
  if (hay.includes(q)) return 55;

  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length > 1 && tokens.every((tok) => hay.includes(tok))) {
    return 45;
  }

  // Subsequence fuzzy match on title + keywords
  let qi = 0;
  for (let i = 0; i < hay.length && qi < q.length; i++) {
    if (hay[i] === q[qi]) qi++;
  }
  return qi === q.length ? 20 : 0;
}

const GROUP_ORDER: PaletteGroup[] = [
  'Quick Navigation',
  'Live Labs',
  'Certification Exams',
  'Learning Paths',
  'Academy Topics (31)',
];

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [labs, setLabs] = useState<LabSummary[] | null>(null);
  const [labsError, setLabsError] = useState(false);
  const [labsRetry, setLabsRetry] = useState(0);
  const labsLoading = labs === null && !labsError;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!open && document.querySelector('[aria-modal="true"]')) return;
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  // Lazy load live labs on first open
  useEffect(() => {
    if (!open || labs !== null) return;
    let active = true;
    setLabsError(false);
    void fetchShared<LabSummary[] | { items?: LabSummary[] }>('/labs', api)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : (res.items ?? []);
        setLabs(list);
      })
      .catch(() => {
        if (active) setLabsError(true);
      });
    return () => {
      active = false;
    };
  }, [open, labs, labsRetry]);

  // Focus input & reset state on open
  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      const timer = window.setTimeout(() => inputRef.current?.focus(), 10);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const tabbable = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button, input, select, textarea, [contenteditable], [tabindex]',
        ),
      ).filter(
        (element) =>
          element.tabIndex >= 0 &&
          !element.matches(':disabled') &&
          !element.closest('[inert]') &&
          element.getClientRects().length > 0 &&
          window.getComputedStyle(element).visibility === 'visible',
      );
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || event.defaultPrevented) return;
      const elements = tabbable();
      const index = elements.findIndex((element) => element === document.activeElement);
      if (index < 0 || (event.shiftKey ? index === 0 : index === elements.length - 1)) {
        event.preventDefault();
        const target = event.shiftKey ? elements.at(-1) : elements[0];
        (target ?? dialog).focus();
      }
    };
    const onFocus = (event: FocusEvent) => {
      if (
        event.target instanceof Node &&
        !dialog.contains(event.target) &&
        !document.querySelector('[aria-modal="true"]:not([aria-label="Global Command Palette"])')
      ) {
        (tabbable()[0] ?? dialog).focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocus);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocus);
      if (
        previous?.isConnected &&
        !document.querySelector('[aria-modal="true"]:not([aria-label="Global Command Palette"])')
      )
        previous.focus();
    };
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const labItems: PaletteItem[] = (labs ?? []).map((lab) => ({
      id: `lab-${lab.id}`,
      group: 'Live Labs',
      title: lab.title,
      subtitle: `${lab.id} · Chapter ${lab.chapter}${lab.tags.length ? ` · ${lab.tags.slice(0, 3).join(', ')}` : ''}`,
      href: `/labs/${lab.id}`,
      workspaceHref: `/labs/${lab.id}/workspace`,
      solved: lab.solved,
      badge: lab.solved ? 'Solved' : lab.mode === 'capstone' ? 'Capstone' : 'Live Lab',
      keywords: `${lab.id} ${lab.title} ${lab.tags.join(' ')} workspace ch0${lab.chapter}`,
    }));
    return [...QUICK_NAV_ITEMS, ...labItems, ...EXAM_ITEMS, ...LEARNING_PATH_ITEMS, ...TOPIC_ITEMS];
  }, [labs]);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) {
      // Show a clean balanced default preview before typing
      return [
        ...QUICK_NAV_ITEMS,
        ...allItems.filter((i) => i.group === 'Live Labs').slice(0, 6),
        ...EXAM_ITEMS,
        ...LEARNING_PATH_ITEMS,
        ...TOPIC_ITEMS.slice(0, 8),
      ];
    }
    return allItems
      .map((item) => ({ item, score: fuzzyScore(item, q) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 40)
      .map((entry) => entry.item);
  }, [allItems, query]);

  const grouped = useMemo(() => {
    const sections: Array<{
      group: PaletteGroup;
      items: Array<{ item: PaletteItem; flatIdx: number }>;
    }> = [];
    let flatIdx = 0;
    for (const group of GROUP_ORDER) {
      const groupItems = filtered.filter((i) => i.group === group);
      if (groupItems.length > 0) {
        sections.push({
          group,
          items: groupItems.map((item) => ({ item, flatIdx: flatIdx++ })),
        });
      }
    }
    return sections;
  }, [filtered]);

  const flatOrdered = useMemo(
    () => grouped.flatMap((sec) => sec.items.map((x) => x.item)),
    [grouped],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const navigateTo = useCallback(
    (href: string) => {
      onOpenChange(false);
      router.push(href);
    },
    [onOpenChange, router],
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onOpenChange(false);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (flatOrdered.length > 0 ? (prev + 1) % flatOrdered.length : 0));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          flatOrdered.length > 0 ? (prev - 1 + flatOrdered.length) % flatOrdered.length : 0,
        );
        return;
      }
      if (e.key === 'Enter' && flatOrdered[activeIndex]) {
        // Let focused buttons activate normally instead of navigating the highlighted result.
        if (e.target instanceof HTMLElement && e.target.closest('button, a')) return;
        e.preventDefault();
        const selected = flatOrdered[activeIndex];
        if (e.shiftKey && selected.workspaceHref) {
          navigateTo(selected.workspaceHref);
        } else {
          navigateTo(selected.href);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, flatOrdered, activeIndex, onOpenChange, navigateTo]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(`[data-idx="${activeIndex}"]`);
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  if (!open) return null;

  return (
    <div className={styles.backdrop} role="presentation" onClick={() => onOpenChange(false)}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Global Command Palette"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.searchBar}>
          <span className={styles.searchIcon} aria-hidden="true">
            ⌘
          </span>
          <input
            ref={inputRef}
            type="text"
            className={styles.searchInput}
            placeholder="Search labs, 31 topics, paths, exams, or jump anywhere…"
            aria-label="Search commands, labs, and topics"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            className={styles.escBadge}
            onClick={() => onOpenChange(false)}
            aria-label="Close command palette"
          >
            ESC
          </button>
        </div>

        <div className={styles.results} ref={listRef} role="listbox">
          {flatOrdered.length === 0 && !labsLoading && !labsError ? (
            <div className={styles.empty}>
              No matching pages, topics, or live labs for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            grouped.map((sec) => (
              <div key={sec.group}>
                <div className={styles.groupLabel}>{sec.group}</div>
                {sec.items.map(({ item, flatIdx }) => {
                  const isActive = flatIdx === activeIndex;
                  return (
                    <div
                      key={item.id}
                      data-idx={flatIdx}
                      role="option"
                      aria-selected={isActive}
                      className={`${styles.item} ${isActive ? styles.itemActive : ''}`}
                      onMouseEnter={() => setActiveIndex(flatIdx)}
                      onClick={() => navigateTo(item.href)}
                    >
                      <div className={styles.itemMain}>
                        <span className={styles.itemTitle}>{item.title}</span>
                        <span className={styles.itemSub}>{item.subtitle}</span>
                      </div>
                      <div className={styles.itemActions}>
                        {item.workspaceHref && (
                          <button
                            type="button"
                            className={styles.workspaceBtn}
                            onClick={(e) => {
                              e.stopPropagation();
                              navigateTo(item.workspaceHref!);
                            }}
                            title="Open interactive Lab Workspace (Shift+Enter)"
                          >
                            Workspace ↗
                          </button>
                        )}
                        {item.badge && (
                          <span
                            className={`${styles.pill} ${item.solved ? styles.pillSolved : ''}`}
                          >
                            {item.solved ? '✓ Solved' : item.badge}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className={styles.footer}>
          <div className={styles.footerHints}>
            <span>
              <kbd className={styles.kbd}>↑</kbd>
              <kbd className={styles.kbd}>↓</kbd> Navigate
            </span>
            <span>
              <kbd className={styles.kbd}>Enter</kbd> Open
            </span>
            <span>
              <kbd className={styles.kbd}>Shift+Enter</kbd> Lab Workspace
            </span>
          </div>
          <span role="status">
            {labsLoading && 'Loading live labs…'}
            {labsError && 'Could not load live labs.'}
            {labs !== null && `${labs.length} live labs · ${SECURITY_TOPICS.length} topics`}
          </span>
          {labsError && (
            <button
              type="button"
              className={styles.escBadge}
              onClick={() => setLabsRetry((attempt) => attempt + 1)}
            >
              Retry loading labs
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
