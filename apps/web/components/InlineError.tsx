import type { ActionableError } from '@/lib/error-messages';
import { localText } from '../lib/admin-vi';

export interface InlineErrorProps {
  message: string;
  /** Optional structured 3-part actionable error (what / why / nextStep). */
  actionable?: ActionableError;
  onRetry?: () => void;
  retryLabel?: string;
}

/**
 * Inline error block supporting both plain messages and structured 3-part actionable guidance
 * (What happened / Why / What to do next).
 */
export default function InlineError({
  message,
  actionable,
  onRetry,
  retryLabel = localText('Retry'),
}: InlineErrorProps) {
  return (
    <div className="inline-error-3part" role="alert" aria-live="assertive">
      {actionable ? (
        <>
          <strong>{actionable.what}</strong>
          <p>{actionable.why}</p>
          <p>
            <strong>{localText('Next step:')}</strong> {actionable.nextStep}
          </p>
          {actionable.traceId && (
            <p className="mono" style={{ fontSize: 'var(--text-xs)' }}>
              Trace ID: <code>{actionable.traceId}</code>
            </p>
          )}
        </>
      ) : (
        <p className="form-err" style={{ margin: 0 }}>
          {message}
        </p>
      )}
      {onRetry && (
        <div style={{ marginTop: 8 }}>
          <button type="button" className="btn btn-secondary" onClick={onRetry}>
            {retryLabel}
          </button>
        </div>
      )}
    </div>
  );
}
