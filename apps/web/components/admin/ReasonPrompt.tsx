'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { setReasonGate } from '../../lib/api';
import Button from '../Button';
import Modal from '../Modal';
import TextInput from '../TextInput';

const MIN_REASON = 5;

/** Asks why before every change made in the local console; the answer goes to the audit trail. */
export default function ReasonPrompt() {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const answer = useRef<((reason: string | null) => void) | null>(null);

  const finish = useCallback((value: string | null) => {
    setOpen(false);
    answer.current?.(value);
    answer.current = null;
  }, []);

  useEffect(() => {
    setReasonGate(
      () =>
        new Promise((resolve) => {
          answer.current?.(null);
          answer.current = resolve;
          setReason('');
          setOpen(true);
        }),
    );
    return () => {
      setReasonGate(null);
      answer.current?.(null);
    };
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (reason.trim().length >= MIN_REASON) finish(reason.trim());
  }

  return (
    <Modal open={open} title="Why are you making this change?" onClose={() => finish(null)}>
      <form onSubmit={submit} className="stack">
        <TextInput
          id="admin-reason"
          label="Reason"
          required
          autoFocus
          maxLength={300}
          autoComplete="off"
          hint="Saved in the audit trail with your account and the time."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <div className="modal-foot">
          <Button variant="ghost" onClick={() => finish(null)}>
            Cancel
          </Button>
          <Button type="submit" disabled={reason.trim().length < MIN_REASON}>
            Save change
          </Button>
        </div>
      </form>
    </Modal>
  );
}
