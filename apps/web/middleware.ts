import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';
import { ADMIN_SURFACE, IS_LOCAL_ADMIN } from './lib/admin-surface';
import { needsSignIn, SiteLock, staysOpen } from './lib/site-lock';

const siteLock = new SiteLock(
  process.env.PORTAL_API_URL ?? process.env.PORTAL_URL ?? 'http://localhost:3000',
);

/**
 * Early session-cookie gate for authenticated Try2AT Academy routes.
 * Cryptographic session verification is enforced by the Portal API; this gate prevents
 * unauthenticated flashes while leaving public routes (/, /login, /welcome, /rules, /privacy,
 * /terms, /guides/*, /verify/*, /u/*, /api/*) directly accessible.
 * Logged-in learners visiting `/` are redirected straight to `/home`.
 */
export async function middleware(req: NextRequest, event: NextFetchEvent) {
  const { pathname, search } = req.nextUrl;
  const hasSession = IS_LOCAL_ADMIN
    ? req.cookies.has('try2at_admin')
    : req.cookies.has('__Host-psess') || req.cookies.has('psess');

  const isAdminPath = /^\/(admin|staff)(\/|$)/.test(pathname);
  // An unmatched path renders the normal 404 page with a 404 status.
  if (isAdminPath && ADMIN_SURFACE === 'off')
    return NextResponse.rewrite(new URL('/_admin-disabled', req.url));
  // The local console has no learner pages.
  if (IS_LOCAL_ADMIN && !isAdminPath) {
    if (pathname === '/' || needsSignIn(pathname))
      return NextResponse.redirect(new URL('/admin', req.url));
    return NextResponse.next();
  }

  if (
    !IS_LOCAL_ADMIN &&
    !staysOpen(pathname, req.nextUrl.searchParams) &&
    (await siteLock.isLocked((work) => event.waitUntil(work))) &&
    !(await siteLock.isStaff(hasSession ? req.headers.get('cookie') : null))
  ) {
    return NextResponse.rewrite(new URL('/maintenance', req.url), {
      status: 503,
      headers: { 'Retry-After': '300', 'Cache-Control': 'no-store' },
    });
  }

  if (pathname === '/') {
    if (hasSession) {
      return NextResponse.redirect(new URL('/home', req.url));
    }
    return NextResponse.next();
  }

  if (!hasSession && needsSignIn(pathname)) {
    const loginUrl = new URL('/login', req.url);
    if (pathname.startsWith('/') && !pathname.startsWith('//') && !pathname.includes('\\')) {
      loginUrl.searchParams.set('next', `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

/** Every page, so the maintenance lock reaches all of them. Files and the API are left alone. */
export const config = {
  matcher: ['/((?!api/|_next/|brand/|.*\\.[^/]*$).*)'],
};
