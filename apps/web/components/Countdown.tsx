'use client';
import { useEffect, useState } from 'react';

/** DSN-024 / PAG-022 / UXP-013: Đồng hồ đếm ngược thời gian còn lại rõ ràng. */
export default function Countdown({
  targetMs,
  label = 'Thời gian còn lại',
}: {
  targetMs: number;
  label?: string;
}) {
  const [leftSec, setLeftSec] = useState(() =>
    Math.max(0, Math.floor((targetMs - Date.now()) / 1000)),
  );

  useEffect(() => {
    const update = () => setLeftSec(Math.max(0, Math.floor((targetMs - Date.now()) / 1000)));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [targetMs]);

  const mins = Math.floor(leftSec / 60);
  const secs = leftSec % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <span className="pill" role="timer" aria-label={label}>
      {label}: {leftSec === 0 ? 'Đã hết hạn' : formatted}
    </span>
  );
}
