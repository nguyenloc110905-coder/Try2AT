'use client';
import { useEffect } from 'react';

export type ToastKind = 'info' | 'success' | 'error';

export interface ToastProps {
  message: string | null;
  kind?: ToastKind;
  onClose?: () => void;
  durationMs?: number;
}

/** Floating toast notification supporting info/success/error with auto-dismiss and close button. */
export default function Toast({ message, kind = 'info', onClose, durationMs = 3500 }: ToastProps) {
  useEffect(() => {
    if (!message || !onClose || durationMs <= 0) return;
    const t = setTimeout(onClose, durationMs);
    return () => clearTimeout(t);
  }, [message, onClose, durationMs]);

  if (!message) return null;

  return (
    <div
      className={`toast toast-${kind}`}
      role={kind === 'error' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <span>{message}</span>
      {onClose && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onClose}
          aria-label="Close notification"
        >
          ✕
        </button>
      )}
    </div>
  );
}
