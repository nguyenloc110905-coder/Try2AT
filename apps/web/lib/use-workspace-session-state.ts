'use client';
import { useCallback, useEffect, useState, type SetStateAction } from 'react';

const PREFIX = 'try2at:workspace:';
const RETRY_STORAGE_EVENT = 'try2at:workspace-retry-storage';

export function retryWorkspaceSessionStorage() {
  window.dispatchEvent(new Event(RETRY_STORAGE_EVENT));
}

export function clearWorkspaceSessionState() {
  try {
    const storage = window.sessionStorage;
    for (let index = storage.length - 1; index >= 0; index--) {
      const key = storage.key(index);
      if (key?.startsWith(PREFIX)) storage.removeItem(key);
    }
  } catch {
    // Session storage may be unavailable.
  }
}

export function useWorkspaceSessionState<T>(scope: string | null, field: string, initial: T) {
  const key = scope ? `${PREFIX}${scope}:${field}` : null;
  const [snapshot, setSnapshot] = useState({ key: null as string | null, value: initial });
  const [storageError, setStorageError] = useState(false);
  const [retryVersion, setRetryVersion] = useState(0);
  const [failedReadKey, setFailedReadKey] = useState<string | null>(null);
  const readError = key !== null && failedReadKey === key;

  useEffect(() => {
    const retry = () => setRetryVersion((version) => version + 1);
    window.addEventListener(RETRY_STORAGE_EVENT, retry);
    return () => window.removeEventListener(RETRY_STORAGE_EVENT, retry);
  }, []);

  useEffect(() => {
    let value = initial;
    if (key) {
      try {
        const saved = window.sessionStorage.getItem(key);
        if (saved !== null) value = JSON.parse(saved) as T;
        setFailedReadKey(null);
      } catch {
        // Do not overwrite a saved snapshot we could not read.
        setFailedReadKey(key);
        setStorageError(true);
      }
    } else {
      setFailedReadKey(null);
    }
    setSnapshot({ key, value });
  }, [key, initial]);

  const ready = snapshot.key === key;
  const value = ready ? snapshot.value : initial;

  useEffect(() => {
    if (!key || !readError || retryVersion === 0) return;
    try {
      const saved = window.sessionStorage.getItem(key);
      setSnapshot({ key, value: saved === null ? initial : (JSON.parse(saved) as T) });
      setFailedReadKey(null);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [key, readError, retryVersion, initial]);

  useEffect(() => {
    if (!key || !ready || readError) return;
    try {
      window.sessionStorage.setItem(key, JSON.stringify(value));
      setStorageError(false);
    } catch {
      // The workspace continues to work in memory.
      setStorageError(true);
    }
  }, [key, ready, value, retryVersion, readError]);

  const change = useCallback(
    (next: SetStateAction<T>) => {
      setSnapshot((previous) => ({
        key,
        value:
          typeof next === 'function'
            ? (next as (value: T) => T)(previous.key === key ? previous.value : initial)
            : next,
      }));
    },
    [key, initial],
  );

  return [value, change, storageError, readError] as const;
}
