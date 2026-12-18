import type { Metadata, Viewport } from 'next';
import { Geist, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import ThemeSync from '../components/ThemeSync';
import { BRAND, DESCRIPTION, TAGLINE } from '../lib';
import './globals.css';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'https://academy.try2at.dev'),
  title: { default: `${BRAND} — ${TAGLINE}`, template: `%s · ${BRAND}` },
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
export const viewport: Viewport = { themeColor: '#0a0c10', colorScheme: 'dark light' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark" className={`${geist.variable} ${jetbrainsMono.variable}`}>
      <body>
        <ThemeSync />
        <a href="#main-content" className="skip">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
