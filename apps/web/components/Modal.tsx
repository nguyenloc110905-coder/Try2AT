'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { localText } from '../lib/admin-vi';

export interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

const openDialogs: HTMLDivElement[] = [];
const FOCUSABLE =
  'a[href], button, input, select, textarea, summary, [contenteditable], [tabindex]';

function tabbableElements(dialog: HTMLElement) {
  return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE))
    .filter(
      (element) =>
        element.tabIndex >= 0 &&
        !element.matches(':disabled') &&
        !element.closest('[inert]') &&
        element.getClientRects().length > 0 &&
        window.getComputedStyle(element).visibility === 'visible',
    )
    .sort((a, b) => (a.tabIndex || Infinity) - (b.tabIndex || Infinity));
}

/** Accessible dialog modal with role="dialog", aria-modal, Escape close, and focus restoration. */
export default function Modal({ open, title, onClose, children }: ModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  // Kept in a ref so a new onClose on every render does not move focus out of the field being typed in.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    openDialogs.push(dialog);
    if (!dialog.contains(document.activeElement)) dialog.focus();

    const onKey = (e: KeyboardEvent) => {
      if (openDialogs.at(-1) !== dialog || e.defaultPrevented) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
      if (e.key !== 'Tab') return;
      const elements = tabbableElements(dialog);
      const active = document.activeElement;
      const index = elements.findIndex((element) => element === active);
      if (index < 0 || (e.shiftKey ? index === 0 : index === elements.length - 1)) {
        e.preventDefault();
        const next = e.shiftKey ? elements.at(-1) : elements[0];
        (next ?? dialog).focus();
      }
    };
    const onFocus = (e: FocusEvent) => {
      if (openDialogs.at(-1) === dialog && e.target instanceof Node && !dialog.contains(e.target)) {
        (tabbableElements(dialog)[0] ?? dialog).focus();
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocus);
    return () => {
      const wasTop = openDialogs.at(-1) === dialog;
      const index = openDialogs.lastIndexOf(dialog);
      if (index !== -1) openDialogs.splice(index, 1);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocus);
      if (wasTop && previousFocusRef.current?.isConnected) previousFocusRef.current.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            aria-label={localText('Close dialog')}
          >
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
