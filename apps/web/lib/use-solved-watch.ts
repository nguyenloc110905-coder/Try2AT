'use client';
import { useEffect, useRef } from 'react';
import { api } from './api';

const EVERY_MS = 10_000;

/**
 * Notices a lab solved somewhere else (another browser, a proxy) while its page is open: right away
 * when the learner comes back to this tab, and every few seconds while the tab is visible.
 */
export function useSolvedWatch(labId: string, active: boolean, onSolved: () => void): void {
  const latest = useRef(onSolved);
  latest.current = onSolved;
  useEffect(() => {
    if (!active) return;
    let done = false;
    const check = () => {
      if (done || document.visibilityState !== 'visible') return;
      void api<{ solved: boolean }>(`/labs/${encodeURIComponent(labId)}/solved`)
        .then((r) => {
          if (done || !r.solved) return;
          done = true;
          latest.current();
        })
        .catch(() => {});
    };
    const timer = setInterval(check, EVERY_MS);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      done = true;
      clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [labId, active]);
}
