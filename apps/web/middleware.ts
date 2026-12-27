import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_SURFACE, IS_LOCAL_ADMIN } from './lib/admin-surface';

/**
 * Early session-cookie gate for authenticated Try2AT Academy routes.
 * Cryptographic session verification is enforced by the Portal API; this gate prevents
 * unauthenticated flashes while leaving public routes (/, /login, /welcome, /rules, /privacy,
 * /terms, /guides/*, /verify/*, /u/*, /api/*) directly accessible.
 * Logged-in learners visiting `/` are redirected straight to `/home`.
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const hasSession = IS_LOCAL_ADMIN
    ? req.cookies.has('try2at_admin')
    : req.cookies.has('__Host-psess') || req.cookies.has('psess');

  const isAdminPath = /^\/(admin|staff)(\/|$)/.test(pathname);
  // An unmatched path renders the normal 404 page with a 404 status.
  if (isAdminPath && ADMIN_SURFACE === 'off')
    return NextResponse.rewrite(new URL('/_admin-disabled', req.url));
  // The local console has no learner pages.
  if (!isAdminPath && IS_LOCAL_ADMIN) return NextResponse.redirect(new URL('/admin', req.url));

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
