'use client';
import { useEffect } from 'react';

export type ToastKind = 'info' | 'success' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  kind?: ToastKind;
  durationMs?: number;
}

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

  return (
    <div
      className={`toast toast-${kind}`}
      role={kind === 'error' ? 'alert' : 'status'}
      aria-live={kind === 'error' ? 'assertive' : 'polite'}
    >
      <span>{message}</span>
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

/** Vùng xếp chồng nhiều thông báo nổi ở góc trên phải, không che nút hành động chính. */
export function ToastStack({
  items,
  onDismiss,
}: {
  items: ReadonlyArray<ToastItem>;
  onDismiss: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="toast-stack" aria-label="Thông báo">
      {items.map((item) => (
        <Toast
          key={item.id}
          message={item.message}
          kind={item.kind}
          durationMs={item.durationMs}
          onClose={() => onDismiss(item.id)}
        />
      ))}
    </div>
  );
}
