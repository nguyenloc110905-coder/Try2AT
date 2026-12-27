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
  const [tooShort, setTooShort] = useState(false);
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
          setTooShort(false);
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
    else setTooShort(true);
  }

  return (
    <Modal open={open} title="Vì sao bạn thay đổi?" onClose={() => finish(null)}>
      {/* The button always answers: a short reason gets an explanation, never a dead button. */}
      <form onSubmit={submit} className="stack" noValidate>
        <TextInput
          id="admin-reason"
          label="Lý do"
          required
          autoFocus
          maxLength={300}
          autoComplete="off"
          hint={`Ít nhất ${MIN_REASON} ký tự. Lý do được lưu vào nhật ký cùng tài khoản và thời gian.`}
          error={
            tooShort && reason.trim().length < MIN_REASON
              ? `Lý do cần ít nhất ${MIN_REASON} ký tự, ví dụ: học viên yêu cầu.`
              : undefined
          }
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <div className="modal-foot">
          <Button variant="ghost" onClick={() => finish(null)}>
            Hủy
          </Button>
          <Button type="submit">Lưu thay đổi</Button>
        </div>
      </form>
    </Modal>
  );
}
