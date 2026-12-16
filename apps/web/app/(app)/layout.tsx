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
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [path]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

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
          <Logo href="/home" />
          <button
            type="button"
            className="btn btn-ghost nav-toggle"
            aria-expanded={menuOpen}
            aria-controls="app-primary-nav"
            aria-label={menuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? '✕' : '☰'}
          </button>
          <nav
            id="app-primary-nav"
            aria-label="Chính"
            className={menuOpen ? 'app-nav is-open' : 'app-nav'}
          >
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
            <Link href="/profile" aria-current={cur('/profile')} className="navlink who">
              {me?.name ?? ''}
            </Link>
            <button type="button" className="btn btn-ghost" onClick={logout}>
              Đăng xuất
            </button>
          </nav>
        </div>
      </header>
      <main className="wrap app-main">
        {offline && (
          <div className="notice err" role="status">
            Mất kết nối mạng. Dữ liệu đang nhập vẫn được giữ lại.
          </div>
        )}
        {children}
      </main>
    </>
  );
}
