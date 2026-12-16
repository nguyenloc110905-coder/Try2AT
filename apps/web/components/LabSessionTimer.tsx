'use client';
import { useEffect, useState } from 'react';
import {
  SESSION_WARNING_THRESHOLD_SECONDS,
  computeSessionTimerSnapshot,
  formatLocalExpiryTime,
  parseExpiresAt,
} from '@/lib/session-timer';

export type LabSessionTimerProps = {
  /** Mốc hết hạn phiên lab (epoch ms hoặc chuỗi ISO). */
  expiresAt: string | number;
  /** Nhãn ngữ cảnh cho trình đọc màn hình. */
  label?: string;
  /** Ngưỡng cảnh báo tính bằng giây (mặc định 5 phút). */
  warningThresholdSeconds?: number;
  /** Gọi một lần khi phiên chuyển sang trạng thái hết hạn. */
  onExpire?: () => void;
  className?: string;
};

/** UXP-013: Hiển thị thời gian còn lại của phiên lab rõ ràng, nhìn lướt là biết còn bao lâu. */
export default function LabSessionTimer({
  expiresAt,
  label = 'Thời gian còn lại của phiên lab',
  warningThresholdSeconds = SESSION_WARNING_THRESHOLD_SECONDS,
  onExpire,
  className,
}: LabSessionTimerProps) {
  const expiresAtMs = parseExpiresAt(expiresAt) ?? 0;
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    let expiredNotified = false;

    const sync = () => {
      const current = Date.now();
      setNowMs(current);
      if (current >= expiresAtMs && !expiredNotified) {
        expiredNotified = true;
        onExpire?.();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') sync();
    };

    sync();
    if (Date.now() >= expiresAtMs) return undefined;

    const timerId = window.setInterval(() => {
      sync();
      if (Date.now() >= expiresAtMs) {
        window.clearInterval(timerId);
      }
    }, 1000);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [expiresAtMs, onExpire]);

  const snapshot = computeSessionTimerSnapshot(expiresAtMs, nowMs, warningThresholdSeconds);
  const expiryClock = snapshot.level !== 'expired' ? formatLocalExpiryTime(expiresAtMs) : null;
  const classes = ['session-timer', `session-timer-${snapshot.level}`, className ?? '']
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classes}
      role="timer"
      aria-live={snapshot.ariaLive}
      aria-atomic="true"
      aria-label={`${label}: ${snapshot.text}`}
      data-timer-level={snapshot.level}
    >
      <span className="session-timer-dot" aria-hidden="true" />
      <span className="session-timer-main">
        <span className="session-timer-value">{snapshot.text}</span>
        {snapshot.level === 'warning' && (
          <span className="session-timer-badge">{snapshot.statusLabel}</span>
        )}
        {expiryClock && <span className="session-timer-meta">Hết hạn lúc {expiryClock}</span>}
      </span>
    </div>
  );
}
