'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, acceptRules, setRulesGate } from '../lib/api';
import Modal from './Modal';
import RulesList, { RULES_VERSION } from './RulesList';

/** Hiện nội quy ngay trên trang đang mở khi một thao tác bị chặn vì chưa đồng ý. */
export default function RulesGate() {
  const [open, setOpen] = useState(false);
  const [readAll, setReadAll] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<{ promise: Promise<boolean>; resolve: (ok: boolean) => void } | null>(
    null,
  );

  useEffect(() => {
    setRulesGate(() => {
      if (!pending.current) {
        let resolve: (ok: boolean) => void = () => {};
        const promise = new Promise<boolean>((r) => (resolve = r));
        pending.current = { promise, resolve };
        setReadAll(false);
        setChecked(false);
        setError('');
        setOpen(true);
      }
      return pending.current.promise;
    });
    return () => setRulesGate(null);
  }, []);

  const finish = useCallback((ok: boolean) => {
    pending.current?.resolve(ok);
    pending.current = null;
    setOpen(false);
  }, []);
  const dismiss = useCallback(() => finish(false), [finish]);

  const measure = useCallback((el: HTMLElement | null) => {
    if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 16) setReadAll(true);
  }, []);

  async function accept(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await acceptRules(RULES_VERSION);
      window.dispatchEvent(new Event('try2at:me-updated'));
      finish(true);
    } catch (err) {
      setError((err as ApiError).message || 'Unable to record acceptance.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Rules of Engagement" onClose={dismiss}>
      <p className="small muted">Accept once, then your lab starts right away.</p>
      <div
        ref={measure}
        onScroll={(e) => measure(e.currentTarget)}
        tabIndex={0}
        aria-label="Scrollable Rules of Engagement text"
        className="rules-scrollbox"
      >
        <RulesList />
      </div>
      <form onSubmit={accept} style={{ marginTop: 12, display: 'grid', gap: 12 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <input
            type="checkbox"
            checked={checked}
            disabled={!readAll}
            onChange={(e) => setChecked(e.target.checked)}
          />
          <span className="small">
            {readAll ? 'I have read and agree to these rules.' : 'Scroll to the end to agree.'}
          </span>
        </label>
        <button type="submit" className="btn btn-primary" disabled={!checked || busy}>
          {busy ? 'Saving…' : 'Accept and continue'}
        </button>
        {error && (
          <p className="form-err" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
