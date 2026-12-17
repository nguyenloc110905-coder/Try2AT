'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { KEYBOARD_SHORTCUTS, isEditableTarget, resolveShortcutAction } from '@/lib/shortcuts';
import Modal from './Modal';

export interface KeyboardShortcutsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Global keyboard shortcuts handler + help modal (UXP).
 * Supports `?` (help), `/` (focus search), `Esc` (close), and `g + l/p/r/a/h` navigation chords.
 */
export default function KeyboardShortcutsModal({
  open,
  onOpenChange,
}: KeyboardShortcutsModalProps) {
  const router = useRouter();
  const chordRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function clearChord() {
      chordRef.current = null;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const action = resolveShortcutAction(
        {
          key: e.key,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
        },
        {
          editable: isEditableTarget(target),
          chordPrefix: chordRef.current,
        },
      );

      if (action.type === 'none') {
        clearChord();
        return;
      }

      if (action.type === 'close') {
        clearChord();
        if (open) onOpenChange(false);
        return;
      }

      if (action.type === 'chord-g') {
        chordRef.current = 'g';
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          chordRef.current = null;
        }, 1200);
        return;
      }

      clearChord();

      if (action.type === 'toggle-help') {
        e.preventDefault();
        onOpenChange(!open);
        return;
      }

      if (action.type === 'focus-search') {
        const input = document.querySelector<HTMLInputElement>(
          '[data-shortcut-search="true"], input[type="search"]',
        );
        if (input) {
          e.preventDefault();
          input.focus();
          input.select();
        }
        return;
      }

      if (action.type === 'navigate') {
        e.preventDefault();
        onOpenChange(false);
        router.push(action.href);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      clearChord();
    };
  }, [open, onOpenChange, router]);

  return (
    <Modal open={open} title="Keyboard shortcuts" onClose={() => onOpenChange(false)}>
      <p className="muted small" style={{ margin: 0 }}>
        Navigate the academy without leaving the keyboard. Shortcuts are automatically paused while
        typing inside input fields.
      </p>
      <ul className="shortcut-list" aria-label="Available keyboard shortcuts">
        {KEYBOARD_SHORTCUTS.map((item) => (
          <li key={item.keys.join('+')} className="shortcut-row">
            <span>{item.description}</span>
            <span className="shortcut-keys" aria-label={item.keys.join(' then ')}>
              {item.keys.map((k, idx) => (
                <span
                  key={`${k}-${idx}`}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  {idx > 0 && <span className="muted small">then</span>}
                  <kbd className="kbd">{k}</kbd>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
