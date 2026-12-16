'use client';
import { useEffect, useState } from 'react';
import {
  evaluateExpiryWarning,
  formatRemainingTime,
  getRemainingSeconds,
} from '@/lib/expiry-warning';
import styles from './ExpiryWarningBanner.module.css';

export interface ExpiryWarningBannerProps {
  /** Mốc thời gian hết hạn phiên lab (ms từ Unix epoch), hoặc null khi chưa mở phiên. */
  expiresAt: number | null;
  /** Gọi khi người học bấm "Mở lại lab" sau khi phiên đã hết hạn. */
  onReopen?: () => void;
  /** Trạng thái đang mở lại phiên lab. */
  reopening?: boolean;
}

/**
 * UXP-014: Banner thông báo nhẹ nhàng khi phiên lab còn dưới năm phút hoặc đã hết hạn.
 * Không nhấp nháy, không âm thanh, không alert(), không cướp focus khi người học đang gõ.
 */
export default function ExpiryWarningBanner({
  expiresAt,
  onReopen,
  reopening = false,
}: ExpiryWarningBannerProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [warnedForExpiry, setWarnedForExpiry] = useState<number | null>(null);
  const [dismissedForExpiry, setDismissedForExpiry] = useState<number | null>(null);

  useEffect(() => {
    if (expiresAt === null) return;
    const tick = () => {
      const current = Date.now();
      setNowMs(current);
      if (current >= expiresAt) {
        clearInterval(timer);
      }
    };
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, [expiresAt]);

  const remainingSec =
    expiresAt === null ? Number.POSITIVE_INFINITY : getRemainingSeconds(expiresAt, nowMs);
  const alreadyWarned = expiresAt !== null && warnedForExpiry === expiresAt;
  const evaluation =
    expiresAt === null
      ? { shouldWarn: false, phase: 'ok' as const, message: null }
      : evaluateExpiryWarning(remainingSec, alreadyWarned);

  useEffect(() => {
    if (expiresAt !== null && evaluation.shouldWarn) {
      setWarnedForExpiry(expiresAt);
    }
  }, [expiresAt, evaluation.shouldWarn]);

  if (expiresAt === null || evaluation.phase === 'ok' || !evaluation.message) {
    return null;
  }

  const isWarningDismissed = evaluation.phase === 'warning' && dismissedForExpiry === expiresAt;
  if (isWarningDismissed) {
    return null;
  }

  const isExpired = evaluation.phase === 'expired';
  const phaseClass = isExpired ? styles.expired : styles.warning;

  return (
    <div
      className={`${styles.banner} ${phaseClass}`}
      role="status"
      aria-live="polite"
      aria-atomic="false"
    >
      <div className={styles.content}>
        <p className={styles.message}>{evaluation.message}</p>
        {!isExpired && (
          <p className={styles.meta} aria-live="off">
            Thời gian còn lại: {formatRemainingTime(remainingSec)}
          </p>
        )}
      </div>
      <div className={styles.actions}>
        {isExpired ? (
          onReopen && (
            <button
              type="button"
              className={`btn btn-primary ${styles.actionBtn}`}
              onClick={onReopen}
              disabled={reopening}
            >
              {reopening ? 'Đang mở lại…' : 'Mở lại lab'}
            </button>
          )
        ) : (
          <button
            type="button"
            className={`btn btn-ghost ${styles.actionBtn}`}
            onClick={() => setDismissedForExpiry(expiresAt)}
          >
            Đã hiểu
          </button>
        )}
      </div>
    </div>
  );
}
