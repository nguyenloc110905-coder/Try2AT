'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  KEYBOARD_SHORTCUTS,
  SHORTCUT_SEQUENCE_TIMEOUT_MS,
  matchShortcutAction,
  type ShortcutPrefix,
} from '../lib/keyboard-shortcuts';
import Modal from './Modal';
import './keyboard-shortcuts.css';

const FOCUSABLE_INPUT_SELECTORS = [
  'input[type="search"]:not([disabled])',
  'input#flag:not([disabled])',
  'input[id*="search"]:not([disabled])',
  'input[aria-label*="Tìm"]:not([disabled])',
  'input[placeholder*="Tìm"]:not([disabled])',
  'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([disabled])',
] as const;

function findFocusableInput(): HTMLInputElement | HTMLTextAreaElement | null {
  const scope: ParentNode = document.querySelector('main') ?? document;
  for (const selector of FOCUSABLE_INPUT_SELECTORS) {
    const candidate = scope.querySelector(selector);
    if (candidate instanceof HTMLInputElement || candidate instanceof HTMLTextAreaElement) {
      return candidate;
    }
  }
  return null;
}

export interface KeyboardShortcutsProviderProps {
  children?: ReactNode;
}

/**
 * Lắng nghe lối tắt bàn phím toàn cục trong portal, bật/tắt bảng tra bằng một phím `?`,
 * hỗ trợ điều hướng nhanh (`g h`, `g l`, `g p`), đóng hộp thoại (`Esc`) và focus ô nhập (`/`).
 */
export default function KeyboardShortcutsProvider({ children }: KeyboardShortcutsProviderProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const pendingRef = useRef<ShortcutPrefix | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  useEffect(() => {
    const clearPending = () => {
      pendingRef.current = null;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const action = matchShortcutAction(event, pendingRef.current);

      if (action.type === 'pending') {
        clearPending();
        pendingRef.current = action.prefix;
        timerRef.current = setTimeout(clearPending, SHORTCUT_SEQUENCE_TIMEOUT_MS);
        return;
      }

      clearPending();

      if (action.type === 'toggle-help') {
        event.preventDefault();
        setOpen((prev) => !prev);
      } else if (action.type === 'close-dialog') {
        setOpen(false);
      } else if (action.type === 'navigate') {
        event.preventDefault();
        setOpen(false);
        router.push(action.href);
      } else if (action.type === 'focus-input') {
        const input = findFocusableInput();
        if (input) {
          event.preventDefault();
          setOpen(false);
          input.focus();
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
      {children}
      <footer className="foot app-foot">
        <div className="wrap app-foot-in">
          <span className="muted small">
            Bấm <kbd className="kbd">?</kbd> bất cứ lúc nào để mở bảng tra lối tắt bàn phím.
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm shortcut-trigger"
            onClick={() => setOpen((prev) => !prev)}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label="Mở bảng tra lối tắt bàn phím (phím ?)"
            title="Lối tắt bàn phím (?)"
          >
            <span>Lối tắt</span>
            <kbd className="kbd">?</kbd>
          </button>
        </div>
      </footer>
      <Modal open={open} title="Lối tắt bàn phím" onClose={close}>
        <p className="muted small shortcut-intro">
          Bấm <kbd className="kbd">?</kbd> để mở hoặc đóng nhanh bảng tra này. Phím tắt tự động tạm
          tắt khi bạn đang gõ trong ô nhập liệu (trừ <kbd className="kbd">Esc</kbd>).
        </p>
        <ul className="shortcut-list">
          {KEYBOARD_SHORTCUTS.map((item) => (
            <li key={item.id} className="shortcut-row">
              <span>{item.description}</span>
              <span className="shortcut-keys">
                {item.keys.map((keyLabel, index) => (
                  <span key={`${item.id}-${keyLabel}-${index}`}>
                    {index > 0 && <span className="muted small"> rồi </span>}
                    <kbd className="kbd">{keyLabel}</kbd>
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
