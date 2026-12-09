'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { api } from '../../lib/api';
import Logo from '../../components/Logo';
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
          <Logo href="/home" />
          <nav aria-label="Chính">
            <Link href="/home" aria-current={cur('/home')} className="navlink">Trang chủ</Link>
            <Link href="/labs" aria-current={cur('/labs')} className="navlink">Bài thực hành</Link>
            {me?.role === 'staff' && <Link href="/staff" aria-current={cur('/staff')} className="navlink">Người đứng lớp</Link>}
            <span className="who">{me?.name ?? ''}</span>
            <button className="btn btn-ghost" onClick={logout}>Đăng xuất</button>
          </nav>
        </div>
      </header>
      <main className="wrap app-main">{children}</main>
    </>
  );
}
