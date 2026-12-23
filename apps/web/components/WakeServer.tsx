'use client';
import { useEffect } from 'react';

/** Landing page only: start the API while the visitor reads, so sign-in answers right away. */
export default function WakeServer() {
  useEffect(() => {
    const timer = setTimeout(() => {
      void fetch('/api/healthz', { priority: 'low' }).catch(() => {});
    }, 1_500);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
