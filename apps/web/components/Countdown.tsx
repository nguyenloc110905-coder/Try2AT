'use client';
import { useEffect, useState } from 'react';

export interface CountdownProps {
  targetMs: number;
  label?: string;
  warnThresholdSec?: number;
  onExpire?: () => void;
}

/** DSN-024 / PAG-022 / UXP-013: Đồng hồ đếm ngược bám theo mốc thời gian thực, đếm đúng kể cả khi tab bị ẩn rồi quay lại. */
export default function Countdown({
  targetMs,
  label = 'Thời gian còn lại',
  warnThresholdSec = 300,
  onExpire,
}: CountdownProps) {
  const [leftSec, setLeftSec] = useState(() =>
    Math.max(0, Math.floor((targetMs - Date.now()) / 1000)),
  );

  useEffect(() => {
    let expiredFired = false;
    const update = () => {
      const next = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      setLeftSec(next);
      if (next === 0 && !expiredFired) {
        expiredFired = true;
        onExpire?.();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') update();
    };

    update();
    const id = setInterval(update, 1000);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', update);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', update);
    };
  }, [targetMs, onExpire]);

  const mins = Math.floor(leftSec / 60);
  const secs = leftSec % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const isWarning = leftSec > 0 && leftSec <= warnThresholdSec;

  return (
    <span
      className={`pill ${isWarning ? 'badge-warning' : ''}`.trim()}
      role="timer"
      aria-label={label}
    >
      {label}: {leftSec === 0 ? 'Đã hết hạn' : formatted}
    </span>
  );
}
