'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { SHORTCUTS, isEditableElement, resolveShortcut } from '@/lib/shortcuts';
import Modal from './Modal';

/**
 * Lắng nghe lối tắt bàn phím toàn cục trong khu ứng dụng và hiển thị bảng tra bằng phím `?`.
 * Tự động bỏ qua khi con trỏ đang nằm trong ô nhập liệu để không cản trở gõ văn bản.
 */
export default function KeyboardShortcuts() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const pendingRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const clearPending = () => {
      pendingRef.current = null;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (isEditableElement(target)) return;

      const action = resolveShortcut(e.key, pendingRef.current);
      if (action.type === 'pending') {
        clearPending();
        pendingRef.current = action.prefix;
        timerRef.current = setTimeout(clearPending, 1000);
        return;
      }

      clearPending();
      if (action.type === 'toggle-help') {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (action.type === 'navigate') {
        e.preventDefault();
        setOpen(false);
        router.push(action.href);
      } else if (action.type === 'focus-flag') {
        const flagInput = document.getElementById('flag') as HTMLInputElement | null;
        if (flagInput) {
          e.preventDefault();
          flagInput.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      clearPending();
    };
  }, [router]);

  return (
    <>
      <button
        type="button"
        className="btn btn-ghost shortcut-trigger"
        onClick={() => setOpen(true)}
        aria-label="Mở bảng tra lối tắt bàn phím (phím ?)"
        title="Lối tắt bàn phím (?)"
      >
        ?
      </button>
      <Modal open={open} title="Lối tắt bàn phím" onClose={() => setOpen(false)}>
        <p className="muted small">
          Bấm <kbd className="kbd">?</kbd> bất cứ lúc nào (ngoài ô nhập liệu) để mở hoặc đóng bảng
          này.
        </p>
        <ul className="shortcut-list">
          {SHORTCUTS.map((item) => (
            <li key={item.keys.join('+')} className="shortcut-row">
              <span>{item.description}</span>
              <span className="shortcut-keys">
                {item.keys.map((k, idx) => (
                  <span key={`${k}-${idx}`}>
                    {idx > 0 && <span className="muted small"> rồi </span>}
                    <kbd className="kbd">{k}</kbd>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
