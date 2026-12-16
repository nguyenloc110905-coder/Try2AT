'use client';

import { useCallback, useState, type FormEvent } from 'react';
import Button from './Button';
import Checkbox from './Checkbox';
import InlineError from './InlineError';
import Modal from './Modal';
import TextArea from './TextArea';
import TextInput from './TextInput';
import { api } from '../lib/api';
import {
  EMERGENCY_STOP_CONFIRM_PHRASE,
  EMERGENCY_STOP_CONSEQUENCES,
  EMERGENCY_STOP_REASON_MAX_LENGTH,
  buildEmergencyStopPayload,
  canConfirmEmergencyStop,
  canProceedToStepTwo,
  createInitialEmergencyStopState,
  formatEmergencyStopError,
  formatEmergencyStopSuccess,
  isConfirmationPhraseMatch,
  type EmergencyStopDialogState,
  type EmergencyStopResponse,
} from '../lib/emergency-stop';

export interface StopAllLabsControlProps {
  onStopped?: (response: EmergencyStopResponse) => void;
}

/** ADM-041: Nút tắt toàn bộ lab kèm hộp thoại xác nhận hai bước và danh sách hệ quả rõ ràng. */
export default function StopAllLabsControl({ onStopped }: StopAllLabsControlProps) {
  const [dialog, setDialog] = useState<EmergencyStopDialogState>(createInitialEmergencyStopState);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const openDialog = useCallback(() => {
    setErrorMsg(null);
    setDialog({
      ...createInitialEmergencyStopState(),
      open: true,
    });
  }, []);

  const closeDialog = useCallback(() => {
    if (submitting) return;
    setErrorMsg(null);
    setDialog(createInitialEmergencyStopState());
  }, [submitting]);

  const proceedToStepTwo = useCallback(() => {
    if (!canProceedToStepTwo(dialog.acknowledged)) return;
    setErrorMsg(null);
    setDialog((prev) => ({
      ...prev,
      step: 2,
      phrase: '',
    }));
  }, [dialog.acknowledged]);

  const backToStepOne = useCallback(() => {
    if (submitting) return;
    setErrorMsg(null);
    setDialog((prev) => ({
      ...prev,
      step: 1,
      phrase: '',
    }));
  }, [submitting]);

  const executeStopAll = useCallback(async () => {
    if (submitting || !canConfirmEmergencyStop(dialog.step, dialog.phrase, dialog.acknowledged)) {
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const payload = buildEmergencyStopPayload(dialog.reason);
      const result = await api<EmergencyStopResponse>('/admin/labs/stop-all', {
        method: 'POST',
        body: payload,
      });
      setSuccessMsg(formatEmergencyStopSuccess(result));
      setDialog(createInitialEmergencyStopState());
      onStopped?.(result);
    } catch (err) {
      setErrorMsg(formatEmergencyStopError(err));
    } finally {
      setSubmitting(false);
    }
  }, [dialog.acknowledged, dialog.phrase, dialog.reason, dialog.step, onStopped, submitting]);

  const handleStepTwoSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      void executeStopAll();
    },
    [executeStopAll],
  );

  const phraseMismatch =
    dialog.step === 2 &&
    dialog.phrase.trim().length > 0 &&
    !isConfirmationPhraseMatch(dialog.phrase);
  const canMoveNext = canProceedToStepTwo(dialog.acknowledged);
  const canConfirm = canConfirmEmergencyStop(dialog.step, dialog.phrase, dialog.acknowledged);

  return (
    <section className="panel" aria-labelledby="stop-all-labs-heading">
      <div className="stack">
        <div>
          <h2 id="stop-all-labs-heading" className="h-panel">
            Dừng khẩn cấp toàn bộ lab
          </h2>
          <p className="muted">
            Dùng khi phát hiện sự cố hạ tầng, rò rỉ tài nguyên hoặc cần tạm ngưng toàn bộ phiên thực
            hành đang mở. Thao tác yêu cầu xác nhận hai bước trước khi thực thi.
          </p>
        </div>

        <ul className="stack">
          {EMERGENCY_STOP_CONSEQUENCES.map((item) => (
            <li key={item} className="muted">
              {item}
            </li>
          ))}
        </ul>

        <div className="row">
          <Button variant="danger" onClick={openDialog} disabled={submitting}>
            Tắt toàn bộ lab
          </Button>
        </div>

        <div aria-live="polite">
          {successMsg && (
            <div className="form-ok" role="status">
              {successMsg}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={dialog.open}
        title={
          dialog.step === 1
            ? 'Xác nhận tắt toàn bộ lab (Bước 1/2)'
            : 'Xác nhận lần cuối tắt toàn bộ lab (Bước 2/2)'
        }
        onClose={closeDialog}
      >
        {dialog.step === 1 ? (
          <div className="stack">
            <p className="muted">
              Kiểm tra kỹ toàn bộ hệ quả dưới đây trước khi chuyển sang bước xác nhận cuối.
            </p>
            <ul>
              {EMERGENCY_STOP_CONSEQUENCES.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>

            <TextArea
              id="emergency-stop-reason"
              label="Lý do vận hành (tuỳ chọn)"
              value={dialog.reason}
              maxLength={EMERGENCY_STOP_REASON_MAX_LENGTH}
              placeholder="Ví dụ: bảo trì khẩn cấp máy chủ lab hoặc kiểm tra sự cố cách ly mạng"
              disabled={submitting}
              onChange={(e) =>
                setDialog((prev) => ({
                  ...prev,
                  reason: e.target.value,
                }))
              }
            />

            <Checkbox
              id="emergency-stop-ack"
              label="Tôi đã đọc và hiểu rõ toàn bộ hệ quả của việc tắt toàn bộ lab."
              checked={dialog.acknowledged}
              disabled={submitting}
              onChange={(e) =>
                setDialog((prev) => ({
                  ...prev,
                  acknowledged: e.target.checked,
                }))
              }
            />

            <div className="row">
              <Button variant="danger" disabled={!canMoveNext} onClick={proceedToStepTwo}>
                Tiếp tục sang bước xác nhận cuối
              </Button>
              <Button variant="ghost" onClick={closeDialog}>
                Để sau
              </Button>
            </div>
          </div>
        ) : (
          <form className="stack" onSubmit={handleStepTwoSubmit}>
            <p>
              Hành động này sẽ ngắt ngay toàn bộ instance lab đang chạy và không thể khôi phục dữ
              liệu chưa lưu trong phiên lab. Tiến độ và điểm đã giải trên portal vẫn được giữ
              nguyên.
            </p>
            <p className="muted">
              Nhập chính xác cụm từ <code>{EMERGENCY_STOP_CONFIRM_PHRASE}</code> để mở khoá nút thực
              thi.
            </p>

            <TextInput
              id="emergency-stop-phrase"
              label="Cụm từ xác nhận"
              required
              autoComplete="off"
              spellCheck={false}
              placeholder={EMERGENCY_STOP_CONFIRM_PHRASE}
              value={dialog.phrase}
              disabled={submitting}
              hint={`Gõ đúng chữ in hoa không dấu: ${EMERGENCY_STOP_CONFIRM_PHRASE}`}
              error={
                phraseMismatch
                  ? `Cụm từ chưa khớp. Nhập chính xác ${EMERGENCY_STOP_CONFIRM_PHRASE} để tiếp tục.`
                  : undefined
              }
              onChange={(e) =>
                setDialog((prev) => ({
                  ...prev,
                  phrase: e.target.value,
                }))
              }
            />

            {errorMsg && <InlineError message={errorMsg} />}

            <div className="row">
              <Button type="submit" variant="danger" disabled={!canConfirm || submitting}>
                {submitting ? 'Đang tắt toàn bộ lab…' : 'Tắt toàn bộ lab ngay'}
              </Button>
              <Button variant="secondary" disabled={submitting} onClick={backToStepOne}>
                Quay lại
              </Button>
              <Button variant="ghost" disabled={submitting} onClick={closeDialog}>
                Để sau
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
