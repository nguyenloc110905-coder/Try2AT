'use client';
import { useEffect } from 'react';
import { formatUserError } from '../lib/error-messages';

export type ToastKind = 'info' | 'success' | 'error';

export interface ToastProps {
  message: string | null;
  kind?: ToastKind;
  onClose?: () => void;
  durationMs?: number;
}

/** Component thông báo nổi (Toast): hỗ trợ info/success/error, tự ẩn và nút đóng. */
export default function Toast({ message, kind = 'info', onClose, durationMs = 3500 }: ToastProps) {
  useEffect(() => {
    if (!message || !onClose || durationMs <= 0) return;
    const t = setTimeout(onClose, durationMs);
    return () => clearTimeout(t);
  }, [message, onClose, durationMs]);

  if (!message) return null;
  const displayMessage = kind === 'error' ? formatUserError(message) : message;

  return (
    <div
      className={`toast toast-${kind}`}
      role={kind === 'error' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <span>{displayMessage}</span>
      {onClose && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onClose}
          aria-label="Đóng thông báo"
        >
          ✕
        </button>
      )}
    </div>
  );
}
