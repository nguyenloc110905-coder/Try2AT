'use client';
import { useEffect, useState } from 'react';

export interface CountdownProps {
  targetMs: number;
  label?: string;
  /** Seconds threshold at or below which an expiry warning is shown (default: 300s = 5 min). */
  warnThresholdSec?: number;
  onExpire?: () => void;
}

/** DSN-024 / PAG-022 / UXP-013: Live countdown timer with 5-minute expiry warning. */
export default function Countdown({
  targetMs,
  label = 'Time remaining',
  warnThresholdSec = 300,
  onExpire,
}: CountdownProps) {
  const [leftSec, setLeftSec] = useState(() =>
    Math.max(0, Math.floor((targetMs - Date.now()) / 1000)),
  );

  useEffect(() => {
    let fired = false;
    const update = () => {
      const next = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      setLeftSec(next);
      if (next === 0 && !fired) {
        fired = true;
        onExpire?.();
      }
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [targetMs, onExpire]);

  const mins = Math.floor(leftSec / 60);
  const secs = leftSec % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const isWarning = leftSec > 0 && leftSec <= warnThresholdSec;
  const isExpired = leftSec === 0;

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <span
        className={`pill ${isWarning || isExpired ? 'expiry-warn' : 'on'}`}
        role="timer"
        aria-label={`${label}: ${isExpired ? 'Expired' : formatted}`}
      >
        {label}: {isExpired ? 'Expired' : formatted}
      </span>
      {isWarning && (
        <span className="small" style={{ color: 'var(--warn)' }} role="alert" aria-live="assertive">
          Expiring in under 5 minutes — extend session to avoid losing lab state.
        </span>
      )}
    </span>
  );
}
