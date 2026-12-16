'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import type { Me } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';

const TABS = [
  { href: '/admin', label: 'Tổng quan' },
  { href: '/admin/users', label: 'Người học' },
  { href: '/admin/stats', label: 'Độ khó lab' },
  { href: '/admin/lab-checks', label: 'Trạng thái bộ kiểm' },
];

/** Bố cục khu giảng viên và điều hướng nội bộ (/admin/*). */
export default function AdminLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { data: me, loading } = useApi<Me>('/me');

  if (loading)
    return (
      <p className="muted" role="status">
        Đang tải…
      </p>
    );
  if (me?.role !== 'staff') {
    return (
      <div className="notice err" role="alert">
        Khu vực này chỉ dành cho người đứng lớp.
      </div>
    );
  }

  return (
    <div className="admin-shell">
      <nav className="admin-nav" aria-label="Khu giảng viên">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className="navlink"
            aria-current={path === t.href ? 'page' : undefined}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
