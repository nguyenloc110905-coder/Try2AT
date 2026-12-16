import { formatUserError } from '../lib/error-messages';

export interface InlineErrorProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

/** Thông báo lỗi trong khối theo quy ước ba phần, kèm nút thử lại. */
export default function InlineError({
  message,
  onRetry,
  retryLabel = 'Thử lại',
}: InlineErrorProps) {
  const displayMessage = formatUserError(message);
  return (
    <div className="inline-error" role="alert">
      <p className="form-err">{displayMessage}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </div>
  );
}
