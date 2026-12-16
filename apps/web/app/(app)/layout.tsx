'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import CommandPalette from '../../components/CommandPalette';
import Logo from '../../components/Logo';
import { api } from '../../lib/api';
import type { Me } from '../../lib/types';
import { useApi } from '../../lib/use-api';

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { data: me } = useApi<Me>('/me');
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);                       // đóng menu khi chuyển trang
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);

  async function logout() {
    await api('/logout', { method: 'POST', body: {} }).catch(() => {});
    router.replace('/');
  }
  const cur = (p: string) => (path === p || path.startsWith(p + '/') ? 'page' : undefined);
  const links = [
    { href: '/home', label: 'Trang chủ' },
    { href: '/labs', label: 'Bài thực hành' },
    { href: '/reports', label: 'Báo lỗi' },
    ...(me?.role === 'staff' ? [{ href: '/staff', label: 'Người đứng lớp' }] : []),
  ];

  return (
    <>
      <header className="nav">
        <div className="wrap nav-in">
          <Logo href="/home" />
          <button className="burger" aria-label="Mở menu" aria-expanded={open} aria-controls="main-nav" onClick={() => setOpen((v) => !v)}>
            <span /><span /><span />
          </button>
          <nav id="main-nav" aria-label="Chính" className={open ? 'open' : ''}>
            {links.map((l) => <Link key={l.href} href={l.href} aria-current={cur(l.href)} className="navlink">{l.label}</Link>)}
            <button className="kbd-hint" onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))} aria-label="Tìm nhanh (Ctrl K)">Tìm nhanh <kbd>Ctrl K</kbd></button>
            <Link href="/profile" aria-current={cur('/profile')} className="who">{me?.name ?? ''}</Link>
            <button className="btn btn-ghost" onClick={logout}>Đăng xuất</button>
          </nav>
        </div>
      </header>
      <main className="wrap app-main">{children}</main>
      <CommandPalette staff={me?.role === 'staff'} />
    </>
  );
}
