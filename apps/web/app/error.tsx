'use client';
import PageTitle from '@/components/PageTitle';
import Link from 'next/link';
import { useMemo, useState } from 'react';

/**
 * Global Error Boundary (500): shows calm 3-part actionable guidance and a copyable trace ID
 * without exposing stack traces or internal system details.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const traceId = useMemo(() => error.digest || `trc-${Date.now().toString(36)}`, [error.digest]);
  const [copied, setCopied] = useState(false);

  async function copyTrace() {
    try {
      await navigator.clipboard.writeText(traceId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="wrap error-page"
      role="alert"
      aria-live="assertive"
    >
      <p className="eyebrow">500 · Unexpected error</p>
      <PageTitle className="h-page" text="Something interrupted this page" />
      <p className="muted">
        <strong>Why:</strong> An internal error prevented the screen from rendering. Your account,
        lab progress, and saved browser note drafts were not affected.
      </p>
      <p className="muted">
        <strong>Next step:</strong> Retry loading this view, or return to the dashboard. If the
        issue repeats, share the trace ID below with your instructor.
      </p>
      <div className="trace-id">
        <span>Trace ID:</span>
        <code>{traceId}</code>
        <button type="button" className="link small" onClick={copyTrace}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <button type="button" className="btn btn-primary" onClick={reset}>
          Retry
        </button>
        <Link href="/home" className="btn btn-ghost">
          Back to Dashboard
        </Link>
      </div>
    </main>
  );
}
