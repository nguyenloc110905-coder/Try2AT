'use client';
import Modal from './Modal';
import { localText } from '../lib/admin-vi';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  bullets?: readonly string[];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  busy?: boolean;
  errorMessage?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Reusable accessible confirmation dialog with clear impact explanation.
 * Used for deliberate actions such as Reset Lab (PAG-025 / UXP-016) or revoking access.
 */
export default function ConfirmDialog({
  open,
  title,
  description,
  bullets,
  confirmLabel = localText('Confirm'),
  cancelLabel = localText('Cancel'),
  tone = 'primary',
  busy = false,
  errorMessage,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <p style={{ margin: 0 }}>{description}</p>
      {bullets && bullets.length > 0 && (
        <ul className="checks" style={{ marginTop: 8 }}>
          {bullets.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      {errorMessage && (
        <p className="form-err" role="alert">
          {errorMessage}
        </p>
      )}
      <div className="modal-foot">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? localText('Working…') : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
