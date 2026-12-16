'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { formatUserError } from '../../../lib/error-messages';
import type { Me } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';

const TABS = [
  { href: '/admin', label: 'Tổng quan' },
  { href: '/admin/users', label: 'Người học' },
  { href: '/admin/stats', label: 'Độ khó lab' },
];

/** Bố cục khu giảng viên và điều hướng nội bộ (/admin/*). */
export default function AdminLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { data: me, error, loading, reload } = useApi<Me>('/me');

  if (loading)
    return (
      <p className="muted" role="status">
        Đang tải…
      </p>
    );
  if (error) {
    return (
      <div className="notice err" role="alert">
        {formatUserError(error)}{' '}
        <button className="link" onClick={reload}>
          Thử lại
        </button>
      </div>
    );
  }
  if (me?.role !== 'staff') {
    return (
      <div className="notice err" role="alert">
        {formatUserError({ status: 403, code: 'FORBIDDEN' })}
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
