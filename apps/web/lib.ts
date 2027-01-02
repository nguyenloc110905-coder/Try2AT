export const BRAND = 'Try2AT';
export const TAGLINE = 'Break real apps. Master web defense.';
export const DESCRIPTION =
  'Hands-on web security academy with isolated vulnerable labs, per-user dynamic flags, progressive hints, and 31 OWASP/CWE security topics.';
export const SITE_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://try2at.online';
/** Pages a signed-out visitor can open, listed in the sitemap for search engines. */
export const PUBLIC_PAGES = [
  '/',
  '/about',
  '/contact',
  '/guides',
  '/login',
  '/rules',
  '/privacy',
  '/terms',
];
/**
 * The public address shown on /contact and in /.well-known/security.txt.
 * Set it to an empty string and both leave the address out.
 */
export const CONTACT_EMAIL: string = 'loc@try2at.online';
