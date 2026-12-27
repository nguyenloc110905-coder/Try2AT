'use client';
import { useState } from 'react';
import { ApiError } from '../../lib/api';

/** Runs one change at a time and keeps its outcome for the notice above the table. */
export function useAdminAction(reload: () => unknown) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  async function run(action: () => Promise<unknown>, done: string | ((result: never) => string)) {
    setBusy(true);
    setNotice(null);
    try {
      const result = await action();
      setNotice({ tone: 'ok', text: typeof done === 'string' ? done : done(result as never) });
      await reload();
      return true;
    } catch (e) {
      setNotice({ tone: 'err', text: (e as ApiError).message });
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, notice, run, clear: () => setNotice(null) };
}
