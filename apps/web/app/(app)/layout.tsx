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
  const { data: ver } = useApi<{ version: string }>('/version');
  const [offline, setOffline] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    const saved = localStorage.getItem('try2at:theme');
    const initial =
      saved === 'light' || saved === 'dark'
        ? saved
        : window.matchMedia('(prefers-color-scheme: light)').matches
          ? 'light'
          : 'dark';
    setTheme(initial);
    document.documentElement.dataset.theme = initial;
  }, []);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('try2at:theme', next);
    document.documentElement.dataset.theme = next;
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

  async function logout() {
    await api('/logout', { method: 'POST', body: {} }).catch(() => {});
    router.replace('/');
  }
  const cur = (p: string) => (path.startsWith(p) ? 'page' : undefined);

  return (
    <>
      <a href="#main-content" className="skip">
        Bỏ qua điều hướng
      </a>
      <header className="nav">
        <div className="wrap nav-in">
          <Logo href="/home" />
          <nav aria-label="Chính">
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
            <button
              type="button"
              className="btn btn-ghost"
              onClick={toggleTheme}
              aria-label="Đổi chế độ sáng tối"
            >
              {theme === 'dark' ? 'Sáng' : 'Tối'}
            </button>
            <button className="btn btn-ghost" onClick={logout}>
              Đăng xuất
            </button>
          </nav>
        </div>
      </header>
      <main id="main-content" className="wrap app-main">
        {offline && (
          <div className="notice err" role="status">
            Mất kết nối mạng. Dữ liệu đang nhập vẫn được giữ lại.
          </div>
        )}
        {children}
      </main>
      <footer className="wrap small muted" style={{ padding: '24px', textAlign: 'center' }}>
        Try2AT Portal {ver?.version ? `v${ver.version}` : ''}
      </footer>
    </>
  );
}
