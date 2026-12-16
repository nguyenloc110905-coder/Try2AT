'use client';
import Button from '@/components/Button';
import Modal from '@/components/Modal';
import {
  type ConfirmableHintLevel,
  evaluateHintConfirmReadiness,
  getHintConfirmCopy,
} from '@/components/hint-confirm';

export interface HintConfirmModalProps {
  level: ConfirmableHintLevel | null;
  note?: string;
  hasValidSavedNote?: boolean;
  busy?: boolean;
  onConfirm: (level: ConfirmableHintLevel) => void;
  onCancel: () => void;
}

/** Hộp thoại xác nhận cố ý trước khi mở gợi ý mức L1–L3, dùng ngôn ngữ trung tính. */
export default function HintConfirmModal({
  level,
  note,
  hasValidSavedNote = false,
  busy = false,
  onConfirm,
  onCancel,
}: HintConfirmModalProps) {
  const handleClose = () => {
    if (!busy) onCancel();
  };

  if (level === null) {
    return (
      <Modal open={false} title="" onClose={handleClose}>
        {null}
      </Modal>
    );
  }

  const copy = getHintConfirmCopy(level);
  const readiness = evaluateHintConfirmReadiness(level, { note, hasValidSavedNote });

  return (
    <Modal open title={copy.title} onClose={handleClose}>
      <p>{copy.description}</p>
      <p className="small muted">{copy.recordingNotice}</p>
      {readiness.requirementMessage && (
        <p className="small muted" role="status">
          {readiness.requirementMessage}
        </p>
      )}
      <div className="row">
        <Button
          variant="primary"
          disabled={busy || !readiness.canConfirm}
          onClick={() => onConfirm(level)}
        >
          {busy ? 'Đang mở…' : copy.confirmLabel}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={handleClose}>
          {copy.cancelLabel}
        </Button>
      </div>
    </Modal>
  );
}
