import { NextResponse, type NextRequest } from 'next/server';

function isMaintenanceEnabled(): boolean {
  return (
    process.env.MAINTENANCE_MODE === '1' ||
    process.env.MAINTENANCE_MODE === 'true' ||
    process.env.NEXT_PUBLIC_MAINTENANCE_MODE === '1' ||
    process.env.NEXT_PUBLIC_MAINTENANCE_MODE === 'true'
  );
}

// Chặn bảo trì theo cấu hình và chặn sớm khi không có cookie phiên (tính hợp lệ thật do portal kiểm).
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (isMaintenanceEnabled() && pathname !== '/maintenance') {
    return NextResponse.rewrite(new URL('/maintenance', req.url));
  }
  if (
    (pathname === '/home' || pathname.startsWith('/labs') || pathname.startsWith('/staff')) &&
    !req.cookies.has('psess')
  ) {
    return NextResponse.redirect(new URL('/login', req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/login', '/home', '/labs/:path*', '/staff/:path*', '/admin/:path*', '/profile'],
};
