import { NextResponse, type NextRequest } from 'next/server';

/**
 * Early session-cookie gate for authenticated Try2AT Academy routes.
 * Cryptographic session verification is enforced by the Portal API; this gate prevents
 * unauthenticated flashes while leaving public routes (/, /login, /welcome, /rules, /privacy,
 * /terms, /guides/*, /verify/*, /u/*, /api/*) directly accessible.
 * Logged-in learners visiting `/` are redirected straight to `/home`.
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const hasSession = req.cookies.has('__Host-psess') || req.cookies.has('psess');

  if (pathname === '/') {
    if (hasSession) {
      return NextResponse.redirect(new URL('/home', req.url));
    }
    return NextResponse.next();
  }

  if (!hasSession) {
    const loginUrl = new URL('/login', req.url);
    if (pathname.startsWith('/') && !pathname.startsWith('//') && !pathname.includes('\\')) {
      loginUrl.searchParams.set('next', `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/',
    '/home',
    '/home/:path*',
    '/lab/:path*',
    '/labs/:path*',
    '/exam',
    '/exam/:path*',
    '/topics',
    '/topics/:path*',
    '/progress/:path*',
    '/leaderboard/:path*',
    '/community',
    '/community/:path*',
    '/profile/:path*',
    '/account/:path*',
    '/billing',
    '/billing/:path*',
    '/org',
    '/org/:path*',
    '/admin/:path*',
    '/staff/:path*',
    '/paths/:path*',
  ],
};
