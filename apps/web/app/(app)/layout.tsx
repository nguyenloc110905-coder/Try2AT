'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import CommandPalette from '../../components/CommandPalette';
import paletteStyles from '../../components/CommandPalette.module.css';
import KeyboardShortcutsModal from '../../components/KeyboardShortcutsModal';
import Logo from '../../components/Logo';
import Modal from '../../components/Modal';
import ThemeSync from '../../components/ThemeSync';
import { api, fetchVersion } from '../../lib/api';
import type { Me } from '../../lib/types';
import { useApi } from '../../lib/use-api';

const MAINTENANCE_NOTICE = process.env.NEXT_PUBLIC_MAINTENANCE_NOTICE ?? '';

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { data: me, reload } = useApi<Me>('/me');
  const [offline, setOffline] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [versionInfo, setVersionInfo] = useState<{ version: string; commit?: string } | null>(null);
  const [liveMaintenance, setLiveMaintenance] = useState<{
    enabled: boolean;
    message: string;
    eta: string | null;
  } | null>(null);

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
    void fetchVersion()
      .then((v) => setVersionInfo(v))
      .catch(() => setVersionInfo({ version: '0.1.0' }));
    void api<{ enabled: boolean; message: string; eta: string | null }>('/maintenance')
      .then((m) => setLiveMaintenance(m))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
  }, [path]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  async function logout() {
    await api('/logout', { method: 'POST', body: {} }).catch(() => {});
    router.replace('/');
  }
  const cur = (p: string) => (path.startsWith(p) ? 'page' : undefined);

  const navItems = [
    { href: '/home', label: 'Dashboard' },
    { href: '/topics', label: 'Learn' },
    { href: '/labs', label: 'All labs' },
    { href: '/exam', label: 'Exams' },
    { href: '/progress', label: 'Progress' },
    { href: '/leaderboard', label: 'Ranking' },
    { href: '/community', label: 'Community' },
    { href: '/profile', label: me?.name ?? 'Account', extraMatch: '/account' },
  ];

  const versionTag = versionInfo
    ? versionInfo.commit
      ? `v${versionInfo.version} (${versionInfo.commit.slice(0, 7)})`
      : `v${versionInfo.version}`
    : 'v0.1.0';

  return (
    <>
      <ThemeSync preference={me?.preferences?.theme} />
      <header className="nav">
        <div className="wrap nav-in">
          <Logo href="/labs" />
          <nav aria-label="Primary" className="nav-desktop-links">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={
                  cur(item.href) || (item.extraMatch ? cur(item.extraMatch) : undefined)
                }
                className="navlink"
              >
                {item.label}
              </Link>
            ))}
            <button
              type="button"
              className={paletteStyles.triggerPill}
              onClick={() => setPaletteOpen(true)}
              aria-label="Open Command Palette (Ctrl+K)"
              title="Quick search & command palette (Ctrl+K / ⌘K)"
            >
              <span>Search</span>
              <kbd className={paletteStyles.triggerKbd}>⌘K / Ctrl+K</kbd>
            </button>
            <button type="button" className="btn btn-ghost" onClick={logout}>
              Sign out
            </button>
          </nav>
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

      {drawerOpen && (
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
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={
                  cur(item.href) || (item.extraMatch ? cur(item.extraMatch) : undefined)
                }
              >
                {item.label}
              </Link>
            ))}
            <button
              type="button"
              className="btn btn-ghost"
              style={{ justifyContent: 'flex-start' }}
              onClick={() => {
                setDrawerOpen(false);
                setPaletteOpen(true);
              }}
            >
              Quick Search (Ctrl+K)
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
            >
              Sign out
            </button>
          </nav>
        </div>
      )}

      <main id="main-content" tabIndex={-1} className="wrap app-main">
        {(liveMaintenance?.enabled || MAINTENANCE_NOTICE) && (
          <div className="banner-maintenance" role="status" aria-live="polite">
            <span>
              <strong>Scheduled maintenance:</strong>{' '}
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
              <strong>You are offline.</strong> Network requests are paused, and any reflection note
              drafts stay safely stored in your browser.
            </span>
          </div>
        )}
        {children}
      </main>

      <footer className="foot">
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
            <Link href="/rules" aria-current={cur('/rules')} className="link small">
              Rules
            </Link>
            <Link href="/privacy" aria-current={cur('/privacy')} className="link small">
              Privacy
            </Link>
            <Link href="/terms" aria-current={cur('/terms')} className="link small">
              Terms
            </Link>
            <Link href="/design-system" aria-current={cur('/design-system')} className="link small">
              Design system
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
    </>
  );
}
