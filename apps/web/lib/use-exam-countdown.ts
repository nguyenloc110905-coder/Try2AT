'use client';
import { useEffect, useRef, useState } from 'react';

type ClockSample = { id: string; remainingSeconds: number };
const SYNC_INTERVAL_MS = 5_000;

export function useExamCountdown(sample: ClockSample | null, sync: () => Promise<unknown>) {
  const [display, setDisplay] = useState<{ sample: ClockSample; remaining: number } | null>(null);
  const check = useRef<{ id: string; nextAt: number; pending: boolean } | null>(null);

  useEffect(() => {
    if (!sample) return;
    const deadline = performance.now() + sample.remainingSeconds * 1_000;
    if (check.current?.id !== sample.id) {
      check.current = { id: sample.id, nextAt: 0, pending: false };
    }
    const syncState = check.current;

    const tick = (recheck = false) => {
      const now = performance.now();
      const remaining = Math.max(0, Math.ceil((deadline - now) / 1_000));
      setDisplay({ sample, remaining });
      if ((remaining > 0 && !recheck) || syncState.pending || now < syncState.nextAt) return;
      syncState.pending = true;
      syncState.nextAt = now + SYNC_INTERVAL_MS;
      void sync()
        .catch(() => {})
        .finally(() => {
          syncState.pending = false;
        });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') tick(true);
    };
    tick();
    const timer = window.setInterval(tick, 1_000);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [sample, sync]);

  if (!sample) return 0;
  return display?.sample === sample ? display.remaining : sample.remainingSeconds;
}
