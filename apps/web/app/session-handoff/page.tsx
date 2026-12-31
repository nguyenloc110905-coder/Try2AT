'use client';

import { useEffect } from 'react';
import { clearApiCache, forgetKeptPages } from '@/lib/api-cache';
import { publishSessionChange } from '@/lib/session-change';

/** The SSO callback changes the cookie outside the client API; inform other tabs before continuing. */
export default function SessionHandoffPage() {
  useEffect(() => {
    clearApiCache();
    forgetKeptPages();
    publishSessionChange();
    window.location.replace('/org?sso=ok');
  }, []);

  return (
    <main className="wrap app-main" role="status">
      Completing sign-in…
    </main>
  );
}
