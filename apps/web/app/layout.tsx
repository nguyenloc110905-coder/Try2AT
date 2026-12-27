import type { Metadata, Viewport } from 'next';
import { Chakra_Petch, Geist, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import RulesGate from '../components/RulesGate';
import ServerWakeNotice from '../components/ServerWakeNotice';
import ThemeSync from '../components/ThemeSync';
import { BRAND, DESCRIPTION, SITE_URL, TAGLINE } from '../lib';
import './globals.css';
import './cyber.css';
import { IS_LOCAL_ADMIN } from '../lib/admin-surface';
import { localText } from '../lib/admin-vi';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  display: 'swap',
});

const chakra = Chakra_Petch({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // Relative to the current page, so /login?next=... counts as /login in search results.
  alternates: { canonical: './' },
  title: {
    default: IS_LOCAL_ADMIN ? `Quản trị ${BRAND}` : `${BRAND} — ${TAGLINE}`,
    template: `%s · ${BRAND}`,
  },
  description: DESCRIPTION,
  applicationName: BRAND,
  icons: {
    icon: [{ url: '/brand/favicon.svg', type: 'image/svg+xml' }],
    shortcut: '/brand/favicon.svg',
  },
  openGraph: {
    title: `${BRAND} — ${TAGLINE}`,
    description: DESCRIPTION,
    siteName: BRAND,
    type: 'website',
    locale: 'en_US',
    images: [
      {
        url: '/brand/og-card.svg',
        width: 1200,
        height: 630,
        alt: `${BRAND} — ${TAGLINE}`,
      },
    ],
  },
};
export const viewport: Viewport = { themeColor: '#14131d', colorScheme: 'dark light' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang={IS_LOCAL_ADMIN ? 'vi' : 'en'}
      data-theme="dark"
      className={`${geist.variable} ${jetbrainsMono.variable} ${chakra.variable}`}
    >
      <body>
        <ThemeSync />
        <a href="#main-content" className="skip">
          {localText('Skip to main content')}
        </a>
        <ServerWakeNotice />
        {children}
        <RulesGate />
      </body>
    </html>
  );
}
