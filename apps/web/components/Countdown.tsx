'use client';
import { useEffect, useState } from 'react';

export interface CountdownProps {
  targetMs: number;
  label?: string;
  warnThresholdSec?: number;
  showWarningBanner?: boolean;
}

/** DSN-024 / PAG-022 / PAG-023: Đồng hồ đếm ngược thời gian còn lại kèm cảnh báo rõ khi còn <= 5 phút. */
export default function Countdown({
  targetMs,
  label = 'Thời gian còn lại',
  warnThresholdSec = 300,
  showWarningBanner = false,
}: CountdownProps) {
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
  const isSoon = leftSec > 0 && leftSec <= warnThresholdSec;

  return (
    <div className="stack">
      <span className="pill" role="timer" aria-label={label}>
        {label}: {leftSec === 0 ? 'Đã hết hạn' : formatted}
      </span>
      {showWarningBanner && isSoon && (
        <div className="notice" role="status" aria-live="polite">
          Phiên lab còn dưới 5 phút ({formatted}). Tiến độ của bạn trên portal vẫn được giữ nguyên;
          bạn có thể mở lại lab sau khi hết hạn.
        </div>
      )}
    </div>
  );
}
