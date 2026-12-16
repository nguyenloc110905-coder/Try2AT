import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { BRAND, DESCRIPTION, TAGLINE } from '../lib';
import './globals.css';

export const metadata: Metadata = {
  title: { default: `${BRAND}: ${TAGLINE}`, template: `%s · ${BRAND}` },
  description: DESCRIPTION,
  applicationName: BRAND,
  openGraph: {
    title: `${BRAND}: ${TAGLINE}`,
    description: DESCRIPTION,
    siteName: BRAND,
    type: 'website',
    locale: 'vi_VN',
  },
  robots: { index: false, follow: false }, // nền tảng chỉ nhận lời mời, không cần lên công cụ tìm kiếm
};
export const viewport: Viewport = { themeColor: '#0a0c10', colorScheme: 'dark light' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme-init.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}
