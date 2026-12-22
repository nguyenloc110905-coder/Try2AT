'use client';
import PageTitle from '@/components/PageTitle';
import { useState } from 'react';
import Badge from '../../../components/Badge';
import ConfirmDialog from '../../../components/ConfirmDialog';
import Countdown from '../../../components/Countdown';
import EmptyState from '../../../components/EmptyState';
import InlineError from '../../../components/InlineError';
import ProgressBar from '../../../components/ProgressBar';
import Skeleton from '../../../components/Skeleton';
import { applyThemePreference } from '../../../components/ThemeSync';
import Toast from '../../../components/Toast';
import { formatActionableError } from '../../../lib/error-messages';

/** DSN-054: Internal Design System & Component Showcase (Light & Dark tokens). */
export default function DesignSystemClient() {
  const [demoTarget] = useState(() => Date.now() + 15 * 60_000);
  const [warnTarget] = useState(() => Date.now() + 2 * 60_000);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  return (
    <section aria-labelledby="ds-title" className="stack">
      <div className="page-head">
        <div>
          <p className="eyebrow">Try2AT Design System</p>
          <PageTitle id="ds-title" className="h-page" text="Tokens, Primitives &amp; States" />
          <p className="muted small">
            Calm, credible, focused — semantic tokens with full Light/Dark parity and WCAG AA+
            contrast.
          </p>
        </div>
        <div className="row">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => applyThemePreference('dark')}
          >
            Dark mode
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => applyThemePreference('light')}
          >
            Light mode
          </button>
        </div>
      </div>

      <div className="panel stack">
        <h2 className="h-panel">Badges, Timers &amp; Buttons</h2>
        <div className="row" style={{ alignItems: 'center' }}>
          <Badge label="Default" />
          <Badge label="Solved" tone="success" />
          <Badge label="Warning" tone="warning" />
          <Countdown targetMs={demoTarget} label="Session" />
          <Countdown targetMs={warnTarget} label="Expiring" />
        </div>
        <div className="row">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setToastMsg('Action saved.')}
          >
            Primary action
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setConfirmOpen(true)}>
            Open ConfirmDialog
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setConfirmOpen(true)}>
            Destructive action
          </button>
        </div>
      </div>

      <div className="panel stack">
        <h2 className="h-panel">Progress, Skeleton &amp; Feedback States</h2>
        <ProgressBar value={3} max={5} label="Sample progress 3/5" />
        <Skeleton lines={3} />
        <InlineError
          message="Sample 3-part error"
          actionable={formatActionableError({
            status: 429,
            retryAfterSec: 45,
            traceId: 'trc-demo-429',
          })}
          onRetry={() => setToastMsg('Retried sample request.')}
        />
        <EmptyState
          title="No matching labs"
          description="Clear filters to see the full catalog of live security scenarios."
          actionLabel="Clear filters"
          onAction={() => setToastMsg('Filters cleared.')}
        />
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Reset sample lab?"
        description="This preview confirms destructive or deliberate learner actions clearly."
        bullets={[
          'Resets sample lab database to seed state.',
          'Keeps your account and solved labs untouched.',
        ]}
        confirmLabel="Confirm reset"
        tone="danger"
        onConfirm={() => {
          setConfirmOpen(false);
          setToastMsg('Sample lab reset confirmed.');
        }}
        onCancel={() => setConfirmOpen(false)}
      />

      <Toast message={toastMsg} kind="success" onClose={() => setToastMsg(null)} />
    </section>
  );
}
