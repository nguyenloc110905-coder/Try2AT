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
            <button type="button" className="btn btn-ghost" onClick={logout}>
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
      <footer className="foot">
        <div className="wrap foot-in">
          <p className="muted small">Try2AT · Nền tảng thực hành bảo mật web.</p>
          <nav aria-label="Chân trang" className="foot-nav">
            <Link href="/rules">Nội quy</Link>
            <Link href="/privacy">Chính sách riêng tư</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
