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

/** Deliberate confirmation modal before unlocking L1-L3 hints using neutral, supportive wording. */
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
          {busy ? 'Unlocking…' : copy.confirmLabel}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={handleClose}>
          {copy.cancelLabel}
        </Button>
      </div>
    </Modal>
  );
}
