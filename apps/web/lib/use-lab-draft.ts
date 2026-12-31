'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

function reconcileNote(base: string, incoming: string, latest: string): string {
  if (latest === base || latest === incoming) return incoming;
  if (incoming === base) return latest;
  if (incoming.startsWith(base) && latest.startsWith(base)) {
    return base + latest.slice(base.length) + incoming.slice(base.length);
  }
  return `Conflicting edits from another tab:\n${latest}\n\nYour edit:\n${incoming}`;
}

/** Merge independent checkbox changes while preserving an explicit change to the same item. */
function reconcileTasks(base: string, incoming: string, latest: string): string {
  try {
    const parse = (value: string): boolean[] => {
      if (!value) return [];
      const result: unknown = JSON.parse(value);
      if (!Array.isArray(result) || result.some((entry) => typeof entry !== 'boolean'))
        throw new Error('Invalid checklist');
      return result;
    };
    const before = parse(base);
    const next = parse(incoming);
    const current = parse(latest);
    const length = Math.max(before.length, next.length, current.length);
    return JSON.stringify(
      Array.from({ length }, (_, i) =>
        Boolean(next[i]) !== Boolean(before[i]) ? Boolean(next[i]) : Boolean(current[i]),
      ),
    );
  } catch {
    return incoming;
  }
}

export function useLabDraft(
  kind: 'note' | 'tasks' | 'writeup-title' | 'writeup-content',
  userId: string | undefined,
  labId: string,
) {
  const key = userId ? `try2at:lab-draft:${JSON.stringify([userId, labId, kind])}` : null;
  const [draft, setDraft] = useState<{ key: string; value: string } | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [conflict, setConflict] = useState<{ key: string; mine: string; other: string } | null>(
    null,
  );
  const conflictRef = useRef<{ key: string; mine: string; other: string } | null>(null);
  const visibleConflict = conflict?.key === key ? conflict : null;
  const [resolvingKeys, setResolvingKeys] = useState<Set<string>>(() => new Set());
  const resolving = key !== null && resolvingKeys.has(key);
  const [coordinationError, setCoordinationError] = useState(false);
  const displayed = useRef<{ key: string; value: string } | null>(null);
  const activeKey = useRef<string | null>(null);
  const pending = useRef(0);
  const sequence = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const buffered = useRef<{ key: string; base: string } | null>(null);
  const recentExternal = useRef<{ key: string; before: string; after: string; at: number } | null>(
    null,
  );

  useEffect(() => {
    if (!key) {
      activeKey.current = null;
      setDraft(null);
      return;
    }
    activeKey.current = key;
    setStorageError(false);
    setCoordinationError(!navigator.locks);
    conflictRef.current = null;
    setConflict(null);
    let value = '';
    let recovery: { value: string; base: string } | null = null;
    let recoveryRecord: string | null = null;
    try {
      recoveryRecord = window.sessionStorage.getItem(`${key}:pending`);
      const saved = window.localStorage.getItem(key) ?? '';
      if (recoveryRecord !== null) {
        try {
          const candidate: unknown = JSON.parse(recoveryRecord);
          if (
            candidate &&
            typeof candidate === 'object' &&
            'value' in candidate &&
            typeof candidate.value === 'string' &&
            'base' in candidate &&
            typeof candidate.base === 'string'
          ) {
            recovery = { value: candidate.value, base: candidate.base };
          } else recovery = { value: recoveryRecord, base: saved };
        } catch {
          recovery = { value: recoveryRecord, base: saved };
        }
      }
      value = recovery?.value ?? saved;
    } catch {
      // The draft can still be edited while browser storage is unavailable.
      setStorageError(true);
    }
    setDraft({ key, value });
    displayed.current = { key, value };
    setUnsaved(recovery !== null);
    if (recovery && recoveryRecord !== null) {
      const savedRecovery = recovery;
      const expectedRecord = recoveryRecord;
      const recover = () => {
        try {
          if (pending.current > 1) return;
          const latest = window.localStorage.getItem(key) ?? '';
          if (kind !== 'tasks' && latest !== savedRecovery.base && latest !== savedRecovery.value) {
            const next = { key, mine: savedRecovery.value, other: latest };
            if (activeKey.current === key) {
              conflictRef.current = next;
              setConflict(next);
            }
            return;
          }
          const merged =
            kind === 'tasks'
              ? reconcileTasks(savedRecovery.base, savedRecovery.value, latest)
              : reconcileNote(savedRecovery.base, savedRecovery.value, latest);
          if (merged) window.localStorage.setItem(key, merged);
          else window.localStorage.removeItem(key);
          if (window.sessionStorage.getItem(`${key}:pending`) === expectedRecord) {
            window.sessionStorage.removeItem(`${key}:pending`);
          }
          if (activeKey.current === key && pending.current === 1) {
            displayed.current = { key, value: merged };
            setDraft({ key, value: merged });
            setUnsaved(false);
          }
        } catch {
          // Leave the recovery copy in session storage for the next attempt.
          if (activeKey.current === key) setStorageError(true);
        }
      };
      pending.current++;
      if (navigator.locks) {
        void navigator.locks
          .request(`try2at:lab-draft:${key}`, recover)
          .catch(() => {
            if (activeKey.current === key) setCoordinationError(true);
            recover();
          })
          .finally(() => {
            pending.current--;
          });
      } else {
        recover();
        pending.current--;
      }
    }
    const sync = (event: StorageEvent) => {
      if (event.key !== key && event.key !== null) return;
      if (pending.current > 0) return;
      try {
        const value = window.localStorage.getItem(key) ?? '';
        if (kind !== 'tasks' && conflictRef.current?.key === key) {
          const next = { ...conflictRef.current, other: value };
          conflictRef.current = next;
          setConflict(next);
          return;
        }
        const before = displayed.current?.key === key ? displayed.current.value : '';
        if (before !== value)
          recentExternal.current = { key, before, after: value, at: performance.now() };
        setDraft({ key, value });
      } catch {
        // Keep the current draft when storage is unavailable.
      }
    };
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('storage', sync);
      if (activeKey.current === key) activeKey.current = null;
    };
  }, [key, kind]);

  useEffect(() => {
    if (draft?.key === key) displayed.current = draft;
  }, [draft, key]);

  useEffect(() => {
    if (!visibleConflict && !storageError && !unsaved) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [visibleConflict, storageError, unsaved]);

  const change = useCallback(
    (value: string) => {
      if (!key) return;
      let base = displayed.current?.key === key ? displayed.current.value : '';
      const external = recentExternal.current;
      if (
        external?.key === key &&
        performance.now() - external.at < 500 &&
        value !== external.after &&
        (!external.after || !value.startsWith(external.after))
      ) {
        base = external.before;
      }
      recentExternal.current = null;
      if (buffered.current?.key === key) base = buffered.current.base;
      else buffered.current = { key, base };
      const edit = ++sequence.current;
      displayed.current = { key, value };
      setDraft({ key, value });
      setUnsaved(true);
      const recoveryRecord = JSON.stringify({ value, base });
      try {
        window.sessionStorage.setItem(`${key}:pending`, recoveryRecord);
      } catch {
        // The draft remains editable if session storage is blocked.
        setStorageError(true);
      }
      if (kind !== 'tasks' && conflictRef.current?.key === key) {
        const next = { ...conflictRef.current, mine: value };
        conflictRef.current = next;
        setConflict(next);
        return;
      }
      if (timer.current !== null) {
        clearTimeout(timer.current);
        timer.current = null;
        pending.current--;
      }
      pending.current++;
      const save = () => {
        let merged = value;
        let saved = false;
        try {
          const latest = window.localStorage.getItem(key) ?? '';
          if (kind !== 'tasks' && latest !== base && latest !== value) {
            const next = { key, mine: value, other: latest };
            if (activeKey.current === key && edit === sequence.current) {
              conflictRef.current = next;
              setConflict(next);
            }
            return;
          }
          merged =
            kind === 'tasks'
              ? reconcileTasks(base, value, latest)
              : reconcileNote(base, value, latest);
          if (merged) window.localStorage.setItem(key, merged);
          else window.localStorage.removeItem(key);
          saved = true;
          if (
            edit === sequence.current &&
            window.sessionStorage.getItem(`${key}:pending`) === recoveryRecord
          ) {
            window.sessionStorage.removeItem(`${key}:pending`);
          }
          if (activeKey.current === key && edit === sequence.current) setStorageError(false);
        } catch {
          // Preserve the in-memory draft if the browser rejects the write.
          if (!saved) merged = value;
          if (activeKey.current === key && edit === sequence.current) setStorageError(true);
        }
        if (activeKey.current === key && edit === sequence.current) {
          if (saved) buffered.current = null;
          displayed.current = { key, value: merged };
          setDraft({ key, value: merged });
          if (saved) setUnsaved(false);
        }
      };
      timer.current = setTimeout(
        () => {
          timer.current = null;
          if (navigator.locks) {
            void navigator.locks
              .request(`try2at:lab-draft:${key}`, save)
              .catch(() => {
                if (activeKey.current === key) setCoordinationError(true);
                save();
              })
              .finally(() => {
                pending.current--;
              });
          } else {
            save();
            pending.current--;
          }
        },
        kind === 'tasks' ? 0 : 300,
      );
    },
    [key, kind],
  );

  const resolveConflict = useCallback(
    async (choice: 'mine' | 'other' | 'combine') => {
      if (!key || conflictRef.current?.key !== key) return;
      setResolvingKeys((current) => new Set(current).add(key));
      const mine = conflictRef.current.mine;
      const resolve = () => {
        const latest = window.localStorage.getItem(key) ?? '';
        const value =
          choice === 'other'
            ? latest
            : choice === 'mine'
              ? mine
              : latest === mine
                ? mine
                : `Other tab's draft:\n${latest}\n\nYour draft:\n${mine}`;
        if (value) window.localStorage.setItem(key, value);
        else window.localStorage.removeItem(key);
        window.sessionStorage.removeItem(`${key}:pending`);
        if (buffered.current?.key === key) buffered.current = null;
        if (conflictRef.current?.key === key) conflictRef.current = null;
        if (activeKey.current === key) {
          displayed.current = { key, value };
          setDraft({ key, value });
          setConflict(null);
          setStorageError(false);
          setUnsaved(false);
        }
      };
      try {
        if (navigator.locks) await navigator.locks.request(`try2at:lab-draft:${key}`, resolve);
        else resolve();
      } catch {
        if (activeKey.current === key) setStorageError(true);
      } finally {
        setResolvingKeys((current) => {
          if (!current.has(key)) return current;
          const next = new Set(current);
          next.delete(key);
          return next;
        });
      }
    },
    [key],
  );

  const ready = draft !== null && draft.key === key;
  return [
    ready ? draft.value : '',
    change,
    ready,
    storageError,
    visibleConflict,
    resolveConflict,
    resolving,
    coordinationError,
    ready && unsaved,
  ] as const;
}
