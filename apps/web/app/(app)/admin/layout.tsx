'use client';
import Link from 'next/link';
import { notFound, usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import Skeleton from '../../../components/Skeleton';
import type { Me } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';

const TABS = [
  { href: '/admin', label: 'Tổng quan', exact: true },
  { href: '/admin/users', label: 'Học viên' },
  { href: '/admin/subscriptions', label: 'Gói nâng cấp' },
  { href: '/admin/certificates', label: 'Chứng chỉ' },
  { href: '/admin/invites', label: 'Mã mời' },
  { href: '/admin/suspicious', label: 'Cần xem xét' },
  { href: '/admin/labs', label: 'Vận hành lab' },
  { href: '/admin/site', label: 'Điều khiển trang' },
  { href: '/admin/audit', label: 'Nhật ký' },
];

/**
 * ADM-001: Instructor & Admin Command Center layout.
 * Non-staff accounts receive a true 404 (notFound()) — never a leaky 403 UI.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { data: me, loading } = useApi<Me>('/me');

  if (loading) {
    return (
      <div className="admin-shell" role="status" aria-label="Đang tải">
        <Skeleton lines={4} />
      </div>
    );
  }

  if (!me || me.role !== 'staff') {
    notFound();
  }

  return (
    <div className="admin-shell">
      <nav className="admin-nav" aria-label="Trang quản trị">
        {TABS.map((t) => {
          const active = t.exact
            ? path === t.href
            : path === t.href || path.startsWith(`${t.href}/`);
          return (
            <Link
              key={t.href}
              href={t.href}
              className="navlink"
              aria-current={active ? 'page' : undefined}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
      {children}
    </div>
  );
}
