import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// The page is a client component, so its title has to come from here.
export const metadata: Metadata = { title: 'Rules of Engagement' };

export default function RulesLayout({ children }: { children: ReactNode }) {
  return children;
}
