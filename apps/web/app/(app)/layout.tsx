'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import LocalAdminShell from '../../components/admin/LocalAdminShell';
import CommandPalette from '../../components/CommandPalette';
import KeyboardShortcutsModal from '../../components/KeyboardShortcutsModal';
import Logo from '../../components/Logo';
import Modal from '../../components/Modal';
import ThemeSync, {
  THEME_CHANGE_EVENT,
  applyThemePreference,
  readStoredThemePreference,
  resolveEffectiveTheme,
} from '../../components/ThemeSync';
import { ADMIN_SURFACE, IS_LOCAL_ADMIN } from '../../lib/admin-surface';
import { api, fetchVersion } from '../../lib/api';
import { clearApiCache, forgetKeptPages } from '../../lib/api-cache';
import { subscribeSessionChanges } from '../../lib/session-change';
import type { Me } from '../../lib/types';
import { useApi } from '../../lib/use-api';
import { clearWorkspaceSessionState } from '../../lib/use-workspace-session-state';

const MAINTENANCE_NOTICE = process.env.NEXT_PUBLIC_MAINTENANCE_NOTICE ?? '';

const PRIMARY_NAV = [
  { href: '/home', label: 'Home' },
  { href: '/topics', label: 'Learn' },
  { href: '/labs', label: 'Labs' },
  { href: '/exam', label: 'Exams' },
  { href: '/community', label: 'Community' },
] as const;

function getInitials(name?: string | null): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

function getShortName(name?: string | null): string {
  if (!name) return 'Account';
  const first = name.trim().split(/\s+/)[0] ?? name;
  return first.length > 14 ? `${first.slice(0, 13)}…` : first;
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return IS_LOCAL_ADMIN ? (
    <LocalAdminShell>{children}</LocalAdminShell>
  ) : (
    <LearnerLayout>{children}</LearnerLayout>
  );
}

function LearnerLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const workspaceFullScreen = /^\/labs\/[^/]+\/workspace\/?$/.test(path);
  const { data: me, reload } = useApi<Me>('/me');
  const [offline, setOffline] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [versionInfo, setVersionInfo] = useState<{ version: string; commit?: string } | null>(null);
  const [liveMaintenance, setLiveMaintenance] = useState<{
    enabled: boolean;
    mode?: string;
    message: string;
    eta: string | null;
  } | null>(null);
  const [effectiveTheme, setEffectiveTheme] = useState<'dark' | 'light'>('dark');
  const [sessionCheck, setSessionCheck] = useState<'checking' | 'changed' | 'error' | null>(null);
  const sessionCheckVersion = useRef(0);
  const sessionUserId = useRef<string | undefined>(undefined);
  const sessionPreviousFocus = useRef<HTMLElement | null>(null);
  const sessionCheckDialog = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const syncTheme = () => {
      const current = document.documentElement.dataset.theme;
      if (current === 'light' || current === 'dark') {
        setEffectiveTheme(current);
      } else {
        setEffectiveTheme(
          resolveEffectiveTheme(me?.preferences?.theme ?? readStoredThemePreference()),
        );
      }
    };
    syncTheme();
    window.addEventListener(THEME_CHANGE_EVENT, syncTheme);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, syncTheme);
  }, [me?.preferences?.theme]);

  function toggleTheme() {
    const nextTheme = effectiveTheme === 'dark' ? 'light' : 'dark';
    const resolved = applyThemePreference(nextTheme);
    setEffectiveTheme(resolved);
    void api('/me', { method: 'PATCH', body: { preferences: { theme: nextTheme } } })
      .then(() => {
        window.dispatchEvent(new Event('try2at:me-updated'));
      })
      .catch(() => {});
  }

  useEffect(() => {
    const onMeUpdated = () => {
      void reload();
    };
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    setOffline(typeof navigator !== 'undefined' && !navigator.onLine);
    window.addEventListener('try2at:me-updated', onMeUpdated);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('try2at:me-updated', onMeUpdated);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [reload]);

  useEffect(() => {
    if (!me?.id) return;
    if (sessionUserId.current && sessionUserId.current !== me.id) setSessionCheck('changed');
    else sessionUserId.current = me.id;
  }, [me?.id]);

  useEffect(() => {
    if (sessionCheck === 'checking') {
      sessionCheckDialog.current?.focus({ preventScroll: true });
      return;
    }
    if (sessionCheck === 'changed' || sessionCheck === 'error') {
      sessionPreviousFocus.current = null;
      return;
    }
    if (sessionCheck !== null || !sessionPreviousFocus.current) return;
    const target = sessionPreviousFocus.current;
    sessionPreviousFocus.current = null;
    const frame = window.requestAnimationFrame(() => {
      if (target.isConnected && target.getClientRects().length > 0)
        target.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [sessionCheck]);

  useEffect(() => {
    const versionRef = sessionCheckVersion;
    let currentCheck: AbortController | null = null;
    const unsubscribe = subscribeSessionChanges(() => {
      const version = ++versionRef.current;
      const previousId = sessionUserId.current;
      if (
        !sessionPreviousFocus.current &&
        document.activeElement instanceof HTMLElement &&
        document.activeElement !== document.body
      )
        sessionPreviousFocus.current = document.activeElement;
      setSessionCheck('checking');
      clearApiCache();
      forgetKeptPages();
      currentCheck?.abort();
      const controller = new AbortController();
      currentCheck = controller;
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      void (async () => {
        try {
          const response = await fetch('/api/me', {
            headers: { 'x-requested-with': 'fetch' },
            cache: 'no-store',
            signal: controller.signal,
          });
          if (versionRef.current !== version) return;
          if (response.status === 401) return setSessionCheck('changed');
          if (!response.ok) return setSessionCheck('error');
          const current = (await response.json()) as Partial<Me>;
          if (versionRef.current !== version) return;
          if (typeof current.id !== 'string') return setSessionCheck('error');
          if (previousId && current.id === previousId) {
            setSessionCheck(null);
            void reload();
          } else {
            setSessionCheck('changed');
          }
        } catch {
          if (versionRef.current === version) setSessionCheck('error');
        } finally {
          window.clearTimeout(timeout);
        }
      })();
    });
    return () => {
      versionRef.current++;
      currentCheck?.abort();
      unsubscribe();
    };
  }, [reload]);

  useEffect(() => {
    void fetchVersion()
      .then((v) => setVersionInfo(v))
      .catch(() => setVersionInfo({ version: '0.1.0' }));
    void api<{ enabled: boolean; mode?: string; message: string; eta: string | null }>(
      '/maintenance',
    )
      .then((m) => setLiveMaintenance(m))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
    setMenuOpen(false);
  }, [path]);

  useEffect(() => {
    if (!drawerOpen && !menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setMenuOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (menuOpen && userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [drawerOpen, menuOpen]);

  async function logout() {
    if (logoutBusy) return;
    setMenuOpen(false);
    setDrawerOpen(false);
    setLogoutError(false);
    setLogoutBusy(true);
    try {
      await api('/logout', { method: 'POST', body: {} });
      clearWorkspaceSessionState();
      router.replace('/');
    } catch {
      setLogoutError(true);
    } finally {
      setLogoutBusy(false);
    }
  }

  const cur = (p: string) => (path.startsWith(p) ? 'page' : undefined);
  const initials = getInitials(me?.name);
  const shortName = getShortName(me?.name);

  const versionTag = versionInfo
    ? versionInfo.commit
      ? `v${versionInfo.version} (${versionInfo.commit.slice(0, 7)})`
      : `v${versionInfo.version}`
    : 'v0.1.0';

  if (sessionCheck === 'changed' || sessionCheck === 'error') {
    return (
      <main className="wrap app-main" role="alert">
        <h1>Session changed in another tab</h1>
        <p>
          {sessionCheck === 'error'
            ? 'The current session could not be verified. Reload to reconnect before continuing.'
            : 'Reload to continue with the current account. Drafts saved in this browser remain with their original account.'}
        </p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Reload session
        </button>
      </main>
    );
  }

  return (
    <>
      {sessionCheck === 'checking' && (
        <div
          ref={sessionCheckDialog}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Checking session"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'var(--bg)',
            padding: 24,
          }}
        >
          <p role="status">Checking the current session…</p>
        </div>
      )}
      <div style={{ display: sessionCheck === 'checking' ? 'none' : 'contents' }}>
        <ThemeSync preference={me?.preferences?.theme} />
        <header
          className="nav"
          inert={workspaceFullScreen}
          aria-hidden={workspaceFullScreen || undefined}
        >
          <div className="wrap nav-in">
            <Logo href="/home" />

            <nav aria-label="Primary" className="nav-desktop-links nav-center">
              {PRIMARY_NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={cur(item.href)}
                  className="navlink"
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="nav-right-actions nav-desktop-links">
              <button
                type="button"
                className="nav-theme-btn"
                onClick={toggleTheme}
                aria-label={
                  effectiveTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
                }
                title={effectiveTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              >
                <span aria-hidden="true">{effectiveTheme === 'dark' ? '☀' : '☾'}</span>
              </button>

              <button
                type="button"
                className="nav-cmd-btn"
                onClick={() => setPaletteOpen(true)}
                aria-label="Open Command Palette (Ctrl+K)"
                title="Quick search & command palette (⌘K / Ctrl+K)"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <kbd className="nav-cmd-kbd">⌘K</kbd>
              </button>

              <div className="user-menu-wrap" ref={userMenuRef}>
                <button
                  type="button"
                  className="user-menu-trigger"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label="Open account menu"
                  onClick={() => setMenuOpen((prev) => !prev)}
                >
                  <span className="user-avatar" aria-hidden="true">
                    {initials}
                  </span>
                  <span className="user-menu-name">{shortName}</span>
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className={menuOpen ? 'user-chevron-open' : undefined}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>

                {menuOpen && (
                  <div className="user-popover" role="menu" aria-label="Account menu">
                    <div className="user-popover-head">
                      <strong>{me?.name ?? 'Learner'}</strong>
                      <span className="muted small">
                        {me?.handle ? `@${me.handle}` : 'Try2AT Academy'}
                      </span>
                    </div>
                    <div className="user-popover-group">
                      <Link
                        href="/progress"
                        role="menuitem"
                        className="user-popover-item"
                        aria-current={cur('/progress')}
                        onClick={() => setMenuOpen(false)}
                      >
                        <span>Progress &amp; Skills</span>
                        <kbd className="kbd">g p</kbd>
                      </Link>
                      <Link
                        href="/leaderboard"
                        role="menuitem"
                        className="user-popover-item"
                        aria-current={cur('/leaderboard')}
                        onClick={() => setMenuOpen(false)}
                      >
                        <span>Leaderboard</span>
                        <kbd className="kbd">g r</kbd>
                      </Link>
                      <Link
                        href="/profile"
                        role="menuitem"
                        className="user-popover-item"
                        aria-current={cur('/profile') || cur('/account')}
                        onClick={() => setMenuOpen(false)}
                      >
                        <span>Account Settings</span>
                        <kbd className="kbd">g a</kbd>
                      </Link>
                      <Link
                        href="/billing"
                        role="menuitem"
                        className="user-popover-item"
                        aria-current={cur('/billing')}
                        onClick={() => setMenuOpen(false)}
                      >
                        <span>Billing &amp; Plans</span>
                      </Link>
                      <Link
                        href="/org"
                        role="menuitem"
                        className="user-popover-item"
                        aria-current={cur('/org')}
                        onClick={() => setMenuOpen(false)}
                      >
                        <span>Organizations (B2B)</span>
                      </Link>
                      {ADMIN_SURFACE !== 'off' && me?.role === 'staff' && (
                        <Link
                          href="/admin"
                          role="menuitem"
                          className="user-popover-item"
                          aria-current={cur('/admin')}
                          onClick={() => setMenuOpen(false)}
                        >
                          <span>Admin Console</span>
                          <kbd className="kbd">staff</kbd>
                        </Link>
                      )}
                    </div>
                    <div className="user-popover-divider" />
                    <div className="user-popover-group">
                      <button
                        type="button"
                        role="menuitem"
                        className="user-popover-item"
                        onClick={() => {
                          setMenuOpen(false);
                          setShortcutsOpen(true);
                        }}
                      >
                        <span>Keyboard Shortcuts</span>
                        <kbd className="kbd">?</kbd>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="user-popover-item user-popover-danger"
                        onClick={logout}
                        disabled={logoutBusy}
                      >
                        <span>Sign out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-ghost mobile-menu-btn"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              onClick={() => setDrawerOpen(true)}
            >
              ☰ Menu
            </button>
          </div>
        </header>

        {drawerOpen && !workspaceFullScreen && (
          <div className="mobile-drawer-backdrop" onClick={() => setDrawerOpen(false)}>
            <nav
              id="mobile-nav-drawer"
              className="mobile-drawer"
              aria-label="Mobile navigation"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head" style={{ marginBottom: 8 }}>
                <strong>Navigation</strong>
                <button
                  type="button"
                  className="btn btn-ghost"
                  aria-label="Close navigation menu"
                  onClick={() => setDrawerOpen(false)}
                >
                  ✕
                </button>
              </div>
              {PRIMARY_NAV.map((item) => (
                <Link key={item.href} href={item.href} aria-current={cur(item.href)}>
                  {item.label}
                </Link>
              ))}
              <div className="user-popover-divider" />
              <Link href="/progress" aria-current={cur('/progress')}>
                Progress &amp; Skills
              </Link>
              <Link href="/leaderboard" aria-current={cur('/leaderboard')}>
                Leaderboard
              </Link>
              <Link href="/profile" aria-current={cur('/profile') || cur('/account')}>
                Account Settings
              </Link>
              <Link href="/billing" aria-current={cur('/billing')}>
                Billing &amp; Plans
              </Link>
              <Link href="/org" aria-current={cur('/org')}>
                Organizations (B2B)
              </Link>
              {ADMIN_SURFACE !== 'off' && me?.role === 'staff' && (
                <Link href="/admin" aria-current={cur('/admin')}>
                  Admin Console
                </Link>
              )}
              <button
                type="button"
                className="btn btn-ghost"
                style={{ justifyContent: 'flex-start', marginTop: 8 }}
                onClick={toggleTheme}
              >
                {effectiveTheme === 'dark' ? '☀ Light theme' : '☾ Dark theme'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setDrawerOpen(false);
                  setPaletteOpen(true);
                }}
              >
                Quick Search (⌘K)
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setDrawerOpen(false);
                  setShortcutsOpen(true);
                }}
              >
                Keyboard shortcuts (?)
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ marginTop: 'auto' }}
                onClick={logout}
                disabled={logoutBusy}
              >
                Sign out
              </button>
            </nav>
          </div>
        )}

        <main id="main-content" tabIndex={-1} className="wrap app-main">
          <div inert={workspaceFullScreen} aria-hidden={workspaceFullScreen || undefined}>
            {logoutError && (
              <div role="alert" className="banner-offline">
                Sign-out could not be confirmed. Try signing out again or refresh to check your
                session.
              </div>
            )}
            {(liveMaintenance?.enabled || MAINTENANCE_NOTICE) && (
              <div className="banner-maintenance" role="status" aria-live="polite">
                <span>
                  <strong>
                    {liveMaintenance?.enabled && liveMaintenance.mode === 'lock'
                      ? 'The site is locked for learners. You can use it because you are staff:'
                      : 'Scheduled maintenance:'}
                  </strong>{' '}
                  {liveMaintenance?.enabled
                    ? liveMaintenance.message || 'Platform maintenance window is currently active.'
                    : MAINTENANCE_NOTICE}
                  {liveMaintenance?.enabled && liveMaintenance.eta
                    ? ` (ETA: ${liveMaintenance.eta})`
                    : ''}
                </span>
                <Link href="/maintenance" className="link small">
                  View status →
                </Link>
              </div>
            )}
            {offline && (
              <div className="banner-offline" role="status" aria-live="polite">
                <span>
                  <strong>You are offline.</strong> Network requests are paused, and any reflection
                  note drafts stay safely stored in your browser.
                </span>
              </div>
            )}
          </div>
          {children}
        </main>

        <footer
          className="foot"
          inert={workspaceFullScreen}
          aria-hidden={workspaceFullScreen || undefined}
        >
          <div className="wrap foot-in">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span className="muted small">Only test inside your assigned lab origin.</span>
              <button
                type="button"
                className="version-pill"
                onClick={() => setVersionModalOpen(true)}
                title="View running build details"
              >
                {versionTag}
              </button>
            </div>
            <nav aria-label="Support" className="foot-nav">
              <button type="button" className="link small" onClick={() => setShortcutsOpen(true)}>
                Shortcuts (?)
              </button>
              <Link href="/welcome" aria-current={cur('/welcome')} className="link small">
                Getting started
              </Link>
              <Link href="/about" aria-current={cur('/about')} className="link small">
                About
              </Link>
              <Link href="/contact" aria-current={cur('/contact')} className="link small">
                Contact
              </Link>
              <Link href="/rules" aria-current={cur('/rules')} className="link small">
                Rules
              </Link>
              <Link href="/privacy" aria-current={cur('/privacy')} className="link small">
                Privacy
              </Link>
              <Link href="/terms" aria-current={cur('/terms')} className="link small">
                Terms
              </Link>
            </nav>
          </div>
        </footer>

        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
        <KeyboardShortcutsModal open={shortcutsOpen} onOpenChange={setShortcutsOpen} />

        <Modal
          open={versionModalOpen}
          title="Running platform version"
          onClose={() => setVersionModalOpen(false)}
        >
          <p className="muted small" style={{ margin: 0 }}>
            Include this build identifier when reporting an issue to your instructor or platform
            administrator.
          </p>
          <dl className="stats" style={{ margin: '8px 0 0' }}>
            <div>
              <dt>Version</dt>
              <dd className="mono">{versionInfo?.version ?? '0.1.0'}</dd>
            </div>
            <div>
              <dt>Commit / Build</dt>
              <dd className="mono">{versionInfo?.commit ?? 'local-dev'}</dd>
            </div>
          </dl>
        </Modal>
      </div>
    </>
  );
}
