'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { api } from '../../lib/api';
import { BRAND } from '../../lib';
import type { Me } from '../../lib/types';
import { useApi } from '../../lib/use-api';

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { data: me } = useApi<Me>('/me');

  async function logout() {
    await api('/logout', { method: 'POST', body: {} }).catch(() => {});
    router.replace('/');
  }
  const cur = (p: string) => (path.startsWith(p) ? 'page' : undefined);

  return (
    <>
      <header className="nav">
        <div className="wrap nav-in">
          <Link href="/labs" className="logo"><span className="logo-mark" aria-hidden>▸</span>{BRAND}</Link>
          <nav aria-label="Chính">
            <Link href="/labs" aria-current={cur('/labs')} className="navlink">Bài thực hành</Link>
            {me?.role === 'staff' && <Link href="/staff" aria-current={cur('/staff')} className="navlink">Hàng chờ xem xét</Link>}
            <span className="who">{me?.name ?? ''}</span>
            <button className="btn btn-ghost" onClick={logout}>Đăng xuất</button>
          </nav>
        </div>
      </header>
      <main className="wrap app-main">{children}</main>
    </>
  );
}
