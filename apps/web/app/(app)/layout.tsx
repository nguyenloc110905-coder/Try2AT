'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../../lib/api';
import Logo from '../../components/Logo';
import type { Me } from '../../lib/types';
import { useApi } from '../../lib/use-api';
import { UI_LABELS, UI_MESSAGES } from '../../lib/ux-copy';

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
      <a href="#main-content" className="skip">
        {UI_LABELS.skipToContent}
      </a>
      <header className="nav">
        <div className="wrap nav-in">
          <Logo href="/home" />
          <nav aria-label={UI_LABELS.primaryNav}>
            <Link href="/home" aria-current={cur('/home')} className="navlink">
              Trang chủ
            </Link>
            <Link href="/labs" aria-current={cur('/labs')} className="navlink">
              Bài thực hành
            </Link>
            {me?.role === 'staff' && (
              <Link href="/staff" aria-current={cur('/staff')} className="navlink">
                Người đứng lớp
              </Link>
            )}
            <Link
              href="/profile"
              aria-current={cur('/profile')}
              aria-label={me?.name ? `Hồ sơ của ${me.name}` : UI_LABELS.profileAriaFallback}
              className="navlink who"
            >
              {me?.name || UI_LABELS.profileFallback}
            </Link>
            <button type="button" className="btn btn-ghost" onClick={logout}>
              {UI_LABELS.logout}
            </button>
          </nav>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="wrap app-main">
        {offline && (
          <div className="notice err" role="status" aria-live="polite">
            {UI_MESSAGES.offlineNotice}
          </div>
        )}
        {children}
      </main>
    </>
  );
}
