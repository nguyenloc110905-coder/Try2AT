'use client';
import { useEffect, useState } from 'react';

export interface CountdownProps {
  targetMs: number;
  label?: string;
  warnThresholdSec?: number;
  onExpire?: () => void;
}

/** DSN-024 / PAG-022 / UXP-013: Đồng hồ đếm ngược thời gian còn lại, đổi màu khi sắp hết. */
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
    let fired = false;
    const update = () => {
      const next = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      setLeftSec(next);
      if (next === 0 && !fired) {
        fired = true;
        onExpire?.();
      }
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') update();
    };
    update();
    const id = setInterval(update, 1000);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [targetMs, onExpire]);

  const mins = Math.floor(leftSec / 60);
  const secs = leftSec % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const cls =
    leftSec === 0
      ? 'pill countdown-expired'
      : leftSec <= warnThresholdSec
        ? 'pill countdown-warn'
        : 'pill';

  return (
    <span className={cls} role="timer" aria-label={label}>
      {label}: {leftSec === 0 ? 'Đã hết hạn' : formatted}
    </span>
  );
}
