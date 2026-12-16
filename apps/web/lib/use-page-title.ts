'use client';
import { useEffect } from 'react';
import { BRAND } from '../lib';

const ROUTE_TITLES: ReadonlyArray<{ match: (path: string) => boolean; title: string }> = [
  { match: (p) => p === '/home', title: 'Trang chủ' },
  { match: (p) => p === '/labs', title: 'Danh sách lab' },
  { match: (p) => p.endsWith('/writeup'), title: 'Writeup' },
  { match: (p) => p.startsWith('/labs/'), title: 'Chi tiết lab' },
  { match: (p) => p === '/profile', title: 'Hồ sơ cá nhân' },
  { match: (p) => p === '/staff', title: 'Hàng chờ xem xét' },
  { match: (p) => p === '/admin', title: 'Tổng quan giảng viên' },
  { match: (p) => p === '/admin/users', title: 'Danh sách người học' },
  { match: (p) => p.startsWith('/admin/users/'), title: 'Chi tiết người học' },
  { match: (p) => p === '/admin/stats', title: 'Thống kê độ khó lab' },
  { match: (p) => p === '/design-system', title: 'Hệ thống thiết kế' },
];

export function resolveRouteTitle(pathname: string): string {
  const hit = ROUTE_TITLES.find((r) => r.match(pathname));
  return hit ? `${hit.title} · ${BRAND}` : BRAND;
}

/** DSN-040: Cập nhật tiêu đề tab trình duyệt động theo nội dung trang hiện tại. */
export function usePageTitle(title?: string | null): void {
  useEffect(() => {
    if (!title) return;
    document.title = title.includes(BRAND) ? title : `${title} · ${BRAND}`;
  }, [title]);
}
