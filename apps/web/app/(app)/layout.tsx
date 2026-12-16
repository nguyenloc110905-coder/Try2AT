'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../../lib/api';
import Logo from '../../components/Logo';
import type { Me } from '../../lib/types';
import { useApi } from '../../lib/use-api';

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { data: me, reload } = useApi<Me>('/me');
  const [offline, setOffline] = useState(false);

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

  async function logout() {
    await api('/logout', { method: 'POST', body: {} }).catch(() => {});
    router.replace('/');
  }
  const cur = (p: string) => (path.startsWith(p) ? 'page' : undefined);

  return (
    <>
      <header className="nav">
        <div className="wrap nav-in">
          <Logo href="/labs" />
          <nav aria-label="Primary">
            <Link href="/home" aria-current={cur('/home')} className="navlink">
              Dashboard
            </Link>
            <Link href="/labs" aria-current={cur('/labs')} className="navlink">
              All labs
            </Link>
            <Link href="/progress" aria-current={cur('/progress')} className="navlink">
              Progress
            </Link>
            <Link href="/leaderboard" aria-current={cur('/leaderboard')} className="navlink">
              Ranking
            </Link>
            <Link
              href="/profile"
              aria-current={cur('/profile') || cur('/account')}
              className="navlink"
            >
              {me?.name ?? 'Account'}
            </Link>
            <button className="btn btn-ghost" onClick={logout}>
              Sign out
            </button>
          </nav>
        </div>
      </header>
      <main className="wrap app-main">
        {offline && (
          <div className="notice err" role="status">
            You are offline. Any unsent flag or note drafts stay saved in your browser.
          </div>
        )}
        {children}
      </main>
      <footer className="foot">
        <div className="wrap foot-in">
          <span className="muted small">Only test inside your assigned lab origin.</span>
          <nav aria-label="Support" className="foot-nav">
            <Link href="/welcome" aria-current={cur('/welcome')} className="link small">
              Getting started
            </Link>
            <Link href="/privacy" aria-current={cur('/privacy')} className="link small">
              Privacy
            </Link>
            <Link href="/rules" aria-current={cur('/rules')} className="link small">
              Rules
            </Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
