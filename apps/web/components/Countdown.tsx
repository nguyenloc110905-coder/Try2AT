'use client';
import { useEffect, useState } from 'react';

/** DSN-024 / PAG-022 / PAG-024: Đồng hồ đếm ngược thời gian còn lại, gọi onExpire khi hết hạn. */
export default function Countdown({
  targetMs,
  label = 'Thời gian còn lại',
  onExpire,
}: {
  targetMs: number;
  label?: string;
  onExpire?: () => void;
}) {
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

  return (
    <span className="pill" role="timer" aria-label={label}>
      {label}: {leftSec === 0 ? 'Đã hết hạn' : formatted}
    </span>
  );
}
