'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Me } from './types';
import { useApi } from './use-api';

/** Opens a guide by itself the first time this account reaches it in this browser. */
export function useTour(name: string, ready: boolean) {
  const uid = useApi<Me>('/me').data?.id;
  const key = uid ? `try2at:tour:${name}:${uid}` : null;
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState(false);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!key) return;
    try {
      setSeen(localStorage.getItem(key) !== null);
    } catch {
      // Without storage the guide would come back on every visit.
      setSeen(true);
    }
  }, [key]);

  const markSeen = useCallback(() => {
    setSeen(true);
    try {
      if (key) localStorage.setItem(key, '1');
    } catch {
      // Ignore if storage is unavailable.
    }
  }, [key]);

  useEffect(() => {
    if (!key || !ready || seen || open) return;
    // The rules or another dialog may be in front: wait until it is answered.
    const t = setInterval(() => {
      if (document.querySelector('[aria-modal="true"]')) return;
      try {
        if (localStorage.getItem(key) !== null) return setSeen(true);
      } catch {
        return setSeen(true);
      }
      setManual(false);
      setOpen(true);
    }, 600);
    return () => clearInterval(t);
  }, [key, ready, seen, open]);

  const start = useCallback(() => {
    setManual(true);
    setOpen(true);
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    markSeen();
  }, [markSeen]);
  return { open, seen, manual, start, close, markSeen };
}
