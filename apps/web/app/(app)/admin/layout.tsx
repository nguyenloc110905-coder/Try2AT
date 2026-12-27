'use client';
import Link from 'next/link';
import { notFound, usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import Skeleton from '../../../components/Skeleton';
import type { Me } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';

const TABS = [
  { href: '/admin', label: 'Overview', exact: true },
  { href: '/admin/users', label: 'Learners' },
  { href: '/admin/subscriptions', label: 'Plans' },
  { href: '/admin/certificates', label: 'Certificates' },
  { href: '/admin/invites', label: 'Invites' },
  { href: '/admin/suspicious', label: 'Review queue' },
  { href: '/admin/labs', label: 'Lab ops & health' },
  { href: '/admin/site', label: 'Site control' },
  { href: '/admin/audit', label: 'Audit trail' },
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
      <div className="admin-shell" role="status" aria-label="Loading workspace">
        <Skeleton lines={4} />
      </div>
    );
  }

  if (!me || me.role !== 'staff') {
    notFound();
  }

  return (
    <div className="admin-shell">
      <nav className="admin-nav" aria-label="Instructor & Admin Command Center">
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
