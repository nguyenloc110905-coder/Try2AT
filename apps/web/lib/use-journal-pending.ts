'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

type PendingEntry = { text: string; requestId: string | null };
type PendingState = {
  key: string;
  entries: PendingEntry[];
  storageError: boolean;
  writable: boolean;
  idError: boolean;
};

function newRequestId(): string | null {
  try {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

/** Keep uncertain saves in this tab across reloads, scoped to the learner and lab. */
export function useJournalPending(userId: string | undefined, labId: string) {
  const key = userId ? `try2at:journal-pending:${JSON.stringify([userId, labId])}` : null;
  const [state, setState] = useState<PendingState | null>(null);
  const current = useRef<PendingState | null>(null);

  useEffect(() => {
    if (!key) {
      current.current = null;
      setState(null);
      return;
    }
    let next: PendingState;
    try {
      const raw = window.sessionStorage.getItem(key);
      const stored: unknown = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(stored)) throw new Error('Invalid pending notes');
      const entries = stored.map((entry): PendingEntry => {
        if (typeof entry === 'string') return { text: entry, requestId: null };
        if (
          !entry ||
          typeof entry !== 'object' ||
          typeof entry.text !== 'string' ||
          !(
            entry.requestId === null ||
            (typeof entry.requestId === 'string' && /^[a-f0-9]{32}$/.test(entry.requestId))
          )
        ) {
          throw new Error('Invalid pending note');
        }
        return { text: entry.text, requestId: entry.requestId };
      });
      next = { key, entries, storageError: false, writable: true, idError: false };
    } catch {
      // Preserve unreadable data rather than overwriting it.
      next = { key, entries: [], storageError: true, writable: false, idError: false };
    }
    current.current = next;
    setState(next);
  }, [key]);

  const change = useCallback(
    (note: string, action: 'add' | 'remove'): string | null => {
      const previous = current.current;
      if (!key || previous?.key !== key) return null;
      const existing = previous.entries.find((entry) => entry.text === note);
      const requestId = action === 'add' ? (existing?.requestId ?? newRequestId()) : null;
      const entries =
        action === 'add'
          ? [...previous.entries.filter((entry) => entry.text !== note), { text: note, requestId }]
          : previous.entries.filter((entry) => entry.text !== note);
      let writable = previous.writable;
      let storageError = previous.storageError;
      if (writable) {
        try {
          if (entries.length) window.sessionStorage.setItem(key, JSON.stringify(entries));
          else window.sessionStorage.removeItem(key);
        } catch {
          writable = false;
          storageError = true;
        }
      }
      const next = {
        key,
        entries,
        storageError,
        writable,
        idError: previous.idError || (action === 'add' && !requestId),
      };
      current.current = next;
      setState(next);
      return requestId;
    },
    [key],
  );

  const ready = Boolean(key && state?.key === key);
  return {
    ready,
    notes: ready ? state!.entries.map((entry) => entry.text) : [],
    storageError: ready && state!.storageError,
    idError: ready && state!.idError,
    add: (note: string) => change(note, 'add'),
    remove: (note: string) => change(note, 'remove'),
  };
}
