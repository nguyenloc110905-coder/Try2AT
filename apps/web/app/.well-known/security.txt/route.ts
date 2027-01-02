import { CONTACT_EMAIL, SITE_URL } from '../../../lib';

export const dynamic = 'force-dynamic';

/** RFC 9116. Without an address there is nothing valid to publish. */
export function GET() {
  if (!CONTACT_EMAIL) return new Response('Not found', { status: 404 });
  const expires = new Date(Date.now() + 180 * 86_400_000).toISOString();
  const lines = [
    `Contact: mailto:${CONTACT_EMAIL}`,
    `Expires: ${expires}`,
    'Preferred-Languages: en, vi',
    `Canonical: ${new URL('/.well-known/security.txt', SITE_URL).href}`,
    `Policy: ${new URL('/contact', SITE_URL).href}`,
  ];
  return new Response(`${lines.join('\n')}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
