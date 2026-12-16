'use client';
import { useCallback, useEffect, useState } from 'react';
import Badge from './Badge';
import Button from './Button';
import InlineError from './InlineError';
import Modal from './Modal';
import Skeleton from './Skeleton';
import TextArea from './TextArea';
import TextInput from './TextInput';
import Toast from './Toast';
import {
  DEFAULT_MAINTENANCE_STATE,
  MAX_MAINTENANCE_MESSAGE_LENGTH,
  fetchMaintenanceState,
  formatMaintenanceError,
  formatMaintenanceTime,
  submitMaintenanceState,
  toDateTimeLocalValue,
  validateMaintenanceInput,
  type MaintenancePayload,
  type MaintenanceState,
} from '../lib/maintenance-control';

interface PendingToggle {
  mode: 'enable' | 'disable';
  isUpdate: boolean;
  payload: MaintenancePayload;
}

interface FieldErrors {
  message?: string;
  expectedReturnAt?: string;
}

/** ADM-042: Bảng điều khiển bật/tắt chế độ bảo trì của giảng viên, bảo toàn instance lab đang chạy. */
export default function MaintenanceModeControl() {
  const [state, setState] = useState<MaintenanceState>(DEFAULT_MAINTENANCE_STATE);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [message, setMessage] = useState(DEFAULT_MAINTENANCE_STATE.message);
  const [expectedReturnAt, setExpectedReturnAt] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [pending, setPending] = useState<PendingToggle | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const loadState = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const current = await fetchMaintenanceState();
      setState(current);
      setMessage(current.message);
      setExpectedReturnAt(toDateTimeLocalValue(current.expectedReturnAt));
    } catch (err) {
      setLoadError(formatMaintenanceError(err, 'load'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  function openToggleConfirm(nextEnabled: boolean) {
    setFieldErrors({});
    setSubmitError(null);

    const validated = validateMaintenanceInput({
      enabled: nextEnabled,
      message,
      expectedReturnAt: expectedReturnAt || null,
    });

    if (!validated.ok) {
      setFieldErrors({ [validated.field]: validated.error });
      return;
    }

    setPending({
      mode: nextEnabled ? 'enable' : 'disable',
      isUpdate: nextEnabled && state.enabled,
      payload: validated.payload,
    });
  }

  function closeModal() {
    if (submitting) return;
    setPending(null);
    setSubmitError(null);
  }

  async function confirmToggle() {
    if (!pending || submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const updated = await submitMaintenanceState(pending.payload);
      setState(updated);
      setMessage(updated.message);
      setExpectedReturnAt(toDateTimeLocalValue(updated.expectedReturnAt));
      setPending(null);

      const toastMessage =
        pending.mode === 'enable'
          ? pending.isUpdate
            ? 'Đã cập nhật thông báo bảo trì. Các instance lab đang chạy vẫn được giữ nguyên.'
            : 'Đã bật chế độ bảo trì. Các instance lab đang chạy của người học vẫn được giữ nguyên.'
          : 'Đã tắt chế độ bảo trì. Hệ thống đã hoạt động bình thường trở lại.';
      setToast({ kind: 'success', message: toastMessage });
    } catch (err) {
      setSubmitError(formatMaintenanceError(err, pending.mode));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <Skeleton lines={5} />;

  return (
    <div className="stack">
      {loadError && (
        <InlineError message={loadError} onRetry={() => void loadState()} retryLabel="Tải lại" />
      )}

      <section className="panel" aria-labelledby="maint-status-heading">
        <div className="page-head">
          <h2 id="maint-status-heading" className="h-panel">
            Trạng thái hiện tại
          </h2>
          <Badge
            label={state.enabled ? 'Đang bật chế độ bảo trì' : 'Đang hoạt động bình thường'}
            tone={state.enabled ? 'warning' : 'success'}
          />
        </div>

        <p className="muted">
          {state.enabled
            ? 'Hệ thống đang hiển thị trang bảo trì cho truy cập mới và tạm dừng mở phiên lab mới.'
            : 'Người học có thể đăng nhập và mở phiên lab mới như bình thường.'}
        </p>

        {state.enabled && (
          <div className="stack">
            <p className="small">
              <strong>Thông báo đang hiển thị:</strong> {state.message}
            </p>
            <p className="small muted">
              Dự kiến quay lại: <strong>{formatMaintenanceTime(state.expectedReturnAt)}</strong>
            </p>
          </div>
        )}

        {state.updatedAt && (
          <p className="small muted">Cập nhật lần cuối: {formatMaintenanceTime(state.updatedAt)}</p>
        )}

        <div className="notice" role="note">
          <strong>Cam kết không gián đoạn phiên đang chạy:</strong> các instance lab đang chạy của
          người học sẽ không bị cắt khi bật hoặc tắt chế độ bảo trì. Chế độ bảo trì chỉ tạm dừng mở
          phiên mới và hiển thị trang bảo trì cho các truy cập mới.
        </div>
      </section>

      <section className="panel" aria-labelledby="maint-config-heading">
        <h2 id="maint-config-heading" className="h-panel">
          Thiết lập chế độ bảo trì
        </h2>
        <div className="stack">
          <TextArea
            id="maintenance-message"
            label="Lý do bảo trì"
            value={message}
            maxLength={MAX_MAINTENANCE_MESSAGE_LENGTH}
            required
            error={fieldErrors.message}
            placeholder="Nhập lý do bảo trì hiển thị cho người học…"
            onChange={(e) => {
              setMessage(e.target.value);
              if (fieldErrors.message) {
                setFieldErrors((prev) => ({ ...prev, message: undefined }));
              }
            }}
          />

          <TextInput
            id="maintenance-return-at"
            label="Thời điểm dự kiến quay lại"
            type="datetime-local"
            value={expectedReturnAt}
            hint="Tuỳ chọn. Để trống nếu chưa xác định giờ mở lại; thời gian hiển thị theo giờ địa phương."
            error={fieldErrors.expectedReturnAt}
            onChange={(e) => {
              setExpectedReturnAt(e.target.value);
              if (fieldErrors.expectedReturnAt) {
                setFieldErrors((prev) => ({ ...prev, expectedReturnAt: undefined }));
              }
            }}
          />

          <div className="row">
            {!state.enabled ? (
              <Button variant="danger" onClick={() => openToggleConfirm(true)}>
                Bật chế độ bảo trì
              </Button>
            ) : (
              <>
                <Button variant="primary" onClick={() => openToggleConfirm(false)}>
                  Tắt chế độ bảo trì
                </Button>
                <Button variant="secondary" onClick={() => openToggleConfirm(true)}>
                  Cập nhật thông báo bảo trì
                </Button>
              </>
            )}
          </div>
        </div>
      </section>

      <Modal
        open={pending !== null}
        title={
          pending?.mode === 'enable'
            ? pending.isUpdate
              ? 'Cập nhật thông báo bảo trì'
              : 'Bật chế độ bảo trì'
            : 'Tắt chế độ bảo trì'
        }
        onClose={closeModal}
      >
        {pending && (
          <div className="stack">
            {pending.mode === 'enable' ? (
              <>
                <p>
                  {pending.isUpdate
                    ? 'Thông báo trên trang bảo trì sẽ được cập nhật ngay cho các truy cập mới.'
                    : 'Hệ thống sẽ tạm dừng mở phiên lab mới và hiển thị trang bảo trì cho các truy cập mới.'}
                </p>
                <div className="notice" role="note">
                  Các instance lab đang chạy của người học sẽ không bị cắt và vẫn hoạt động cho tới
                  khi người học kết thúc phiên.
                </div>
                <p className="small">
                  <strong>Lý do hiển thị:</strong> {pending.payload.message}
                </p>
                <p className="small muted">
                  Dự kiến quay lại:{' '}
                  <strong>{formatMaintenanceTime(pending.payload.expectedReturnAt)}</strong>
                </p>
              </>
            ) : (
              <p>
                Hệ thống sẽ mở lại truy cập và cho phép người học mở phiên lab mới. Các instance lab
                đang chạy tiếp tục hoạt động bình thường.
              </p>
            )}

            {submitError && <InlineError message={submitError} />}

            <div className="row">
              {pending.mode === 'enable' ? (
                <Button variant="danger" disabled={submitting} onClick={() => void confirmToggle()}>
                  {submitting
                    ? 'Đang lưu cấu hình…'
                    : pending.isUpdate
                      ? 'Cập nhật thông báo bảo trì'
                      : 'Bật chế độ bảo trì'}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  disabled={submitting}
                  onClick={() => void confirmToggle()}
                >
                  {submitting ? 'Đang tắt chế độ bảo trì…' : 'Tắt chế độ bảo trì'}
                </Button>
              )}
              <Button variant="ghost" disabled={submitting} onClick={closeModal}>
                Để sau
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Toast message={toast?.message ?? null} kind={toast?.kind} onClose={() => setToast(null)} />
    </div>
  );
}
