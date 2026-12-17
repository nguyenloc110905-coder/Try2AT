import { NextResponse, type NextRequest } from 'next/server';

/**
 * Early session-cookie gate for authenticated Try2AT Academy routes.
 * Cryptographic session verification is enforced by the Portal API; this gate prevents
 * unauthenticated flashes while leaving public routes (/login, /welcome, /rules, /privacy,
 * /terms, /verify/*, /u/*, /api/*) directly accessible.
 */
export function middleware(req: NextRequest) {
  if (!req.cookies.has('psess')) {
    const loginUrl = new URL('/login', req.url);
    const { pathname, search } = req.nextUrl;
    if (
      pathname !== '/' &&
      pathname.startsWith('/') &&
      !pathname.startsWith('//') &&
      !pathname.includes('\\')
    ) {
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
    '/admin/:path*',
    '/staff/:path*',
    '/paths/:path*',
  ],
};
