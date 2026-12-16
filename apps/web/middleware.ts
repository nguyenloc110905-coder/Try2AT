import { NextResponse, type NextRequest } from 'next/server';

// Chặn sớm khi không có cookie phiên. Tính hợp lệ thật do portal kiểm; đây chỉ để khỏi nháy trang.
export function middleware(req: NextRequest) {
  if (!req.cookies.has('psess')) return NextResponse.redirect(new URL('/login', req.url));
  return NextResponse.next();
}
export const config = { matcher: ['/home', '/labs/:path*', '/staff/:path*', '/profile', '/reports', '/certificate/:path*'] };
