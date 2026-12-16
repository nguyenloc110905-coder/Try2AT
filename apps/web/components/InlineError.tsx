export interface InlineErrorProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

/** Thông báo lỗi trong khối, kèm nút thử lại. */
export default function InlineError({
  message,
  onRetry,
  retryLabel = 'Thử lại',
}: InlineErrorProps) {
  return (
    <div className="inline-error" role="alert">
      <p className="form-err">{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </div>
  );
}
