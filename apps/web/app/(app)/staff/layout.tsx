'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import type { Me } from '../../../lib/types';
import { useApi } from '../../../lib/use-api';
import { PageSkeleton } from '../../../components/ui';

const tabs = [
  { href: '/staff', label: 'Giám sát' },
  { href: '/staff/students', label: 'Học viên' },
  { href: '/staff/invites', label: 'Lời mời' },
  { href: '/staff/announcements', label: 'Thông báo' },
  { href: '/staff/feedback', label: 'Phản hồi' },
  { href: '/staff/reports', label: 'Báo lỗi' },
];

export default function StaffLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { data: me, loading } = useApi<Me>('/me');
  if (loading) return <PageSkeleton rows={2} />;
  if (me?.role !== 'staff') return <div className="notice err" role="alert">Khu vực này chỉ dành cho người đứng lớp.</div>;
  return (
    <>
      <div className="page-head"><h1 className="h-page">Dành cho người đứng lớp</h1></div>
      <nav className="tabs" aria-label="Khu người đứng lớp">
        {tabs.map((t) => <Link key={t.href} href={t.href} aria-current={path === t.href ? 'page' : undefined}>{t.label}</Link>)}
      </nav>
      {children}
    </>
  );
}
