'use client';

import PageTitle from '@/components/PageTitle';
import { useEffect, useState } from 'react';
import Logo from '../../components/Logo';
import { describeScheduledReturn, type MaintenanceInfo } from '../../lib/maintenance-page';

type CheckState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'checking' }
  | { readonly kind: 'ready'; readonly message: string }
  | { readonly kind: 'busy'; readonly message: string };

const STATUS_CHECK_TIMEOUT_MS = 5000;
const SCHEDULE_REFRESH_INTERVAL_MS = 30_000;

function computeScheduleDisplay(
  initialInfo: MaintenanceInfo,
  nowMs: number,
): {
  formattedReturnTime: string | null;
  returnSummary: string;
  returnGuidance: string;
} {
  if (initialInfo.schedule.kind !== 'scheduled') {
    return {
      formattedReturnTime: initialInfo.formattedReturnTime,
      returnSummary: initialInfo.returnSummary,
      returnGuidance: initialInfo.returnGuidance,
    };
  }
  const described = describeScheduledReturn(initialInfo.schedule.untilMs, nowMs);
  return {
    formattedReturnTime: described.formattedReturnTime,
    returnSummary: described.returnSummary,
    returnGuidance: described.returnGuidance,
  };
}

export default function MaintenanceView({
  initialInfo,
}: {
  readonly initialInfo: MaintenanceInfo;
}) {
  const [scheduleDisplay, setScheduleDisplay] = useState(() => ({
    formattedReturnTime: initialInfo.formattedReturnTime,
    returnSummary: initialInfo.returnSummary,
    returnGuidance: initialInfo.returnGuidance,
  }));
  // What the operator wrote in site control wins over the text built into the site.
  const [live, setLive] = useState<{ message: string; eta: string | null } | null>(null);
  useEffect(() => {
    let wasLocked = false;
    const read = () =>
      void fetch('/api/maintenance', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((m) => {
          if (!m) return;
          if (m.enabled) setLive({ message: m.message, eta: m.eta });
          const locked = m.enabled && m.mode === 'lock';
          // Shown in place of the page someone asked for: load that page once the site is back.
          if (wasLocked && !locked && window.location.pathname !== '/maintenance')
            window.location.reload();
          wasLocked = locked;
        })
        .catch(() => {});
    read();
    const timer = window.setInterval(read, SCHEDULE_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, []);
  const [checkState, setCheckState] = useState<CheckState>({ kind: 'idle' });

  useEffect(() => {
    if (initialInfo.schedule.kind !== 'scheduled') return;
    const syncLocalTime = () => {
      setScheduleDisplay(computeScheduleDisplay(initialInfo, Date.now()));
    };
    syncLocalTime();
    const timerId = window.setInterval(syncLocalTime, SCHEDULE_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timerId);
  }, [initialInfo]);

  async function handleCheckStatus() {
    setCheckState({ kind: 'checking' });
    if (initialInfo.schedule.kind === 'scheduled') {
      setScheduleDisplay(computeScheduleDisplay(initialInfo, Date.now()));
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), STATUS_CHECK_TIMEOUT_MS);

    try {
      const response = await fetch('/api/maintenance', {
        method: 'GET',
        cache: 'no-store',
        headers: { 'x-requested-with': 'fetch' },
        signal: controller.signal,
      });
      const state = response.ok ? await response.json() : null;
      if (state && !(state.enabled && state.mode === 'lock')) {
        setCheckState({
          kind: 'ready',
          message: 'The platform is responding normally again. You can return to Home to continue.',
        });
      } else {
        setCheckState({
          kind: 'busy',
          message: 'Maintenance is still in progress. Please check again in a few minutes.',
        });
      }
    } catch {
      setCheckState({
        kind: 'busy',
        message:
          'Maintenance is still in progress or the server is temporarily unreachable. Please check again shortly.',
      });
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  const isExternalContact =
    initialInfo.contact.href !== null && !initialInfo.contact.href.startsWith('mailto:');

  return (
    <main className="wrap app-main maint-wrap">
      <div className="maint-head">
        <Logo href="/home" size={30} />
        <span className="pill">Maintenance Status</span>
      </div>

      <section className="panel maint-card" aria-labelledby="maint-title">
        <p className="eyebrow">Maintenance Notice</p>
        <PageTitle id="maint-title" className="h-page" text={initialInfo.title} />
        <p className="maint-reason">{live?.message || initialInfo.reason}</p>

        <div className="maint-schedule" aria-labelledby="maint-return-heading">
          <h2 id="maint-return-heading" className="h-panel">
            Estimated return time
          </h2>
          {live?.eta ? (
            <p className="maint-time">{live.eta}</p>
          ) : initialInfo.schedule.kind === 'scheduled' && scheduleDisplay.formattedReturnTime ? (
            <p className="maint-time">
              <time dateTime={initialInfo.schedule.untilIso}>
                {scheduleDisplay.formattedReturnTime}
              </time>
            </p>
          ) : (
            <p className="maint-time">
              In about{' '}
              {initialInfo.schedule.kind === 'estimated'
                ? initialInfo.schedule.checkAgainMinutes
                : 15}{' '}
              minutes
            </p>
          )}
          {!live?.eta && (
            <>
              <p>{scheduleDisplay.returnSummary}</p>
              <p className="small muted">{scheduleDisplay.returnGuidance}</p>
            </>
          )}
        </div>

        <div className="maint-section" aria-labelledby="maint-commitments-heading">
          <h2 id="maint-commitments-heading" className="h-panel">
            Your lab sessions and progress
          </h2>
          <ul className="checks">
            {initialInfo.commitments.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="row maint-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              void handleCheckStatus();
            }}
            disabled={checkState.kind === 'checking'}
          >
            {checkState.kind === 'checking' ? 'Checking status…' : 'Check status again'}
          </button>
          <a href="/home" className="btn btn-ghost">
            Back to home
          </a>
          <a href="/login?staff=1" className="link small">
            Staff sign-in
          </a>
        </div>

        {checkState.kind === 'ready' && (
          <p className="form-ok" role="status" aria-live="polite">
            {checkState.message}
          </p>
        )}
        {checkState.kind === 'busy' && (
          <p className="notice maint-status" role="status" aria-live="polite">
            {checkState.message}
          </p>
        )}

        <div className="maint-contact" aria-labelledby="maint-contact-heading">
          <h2 id="maint-contact-heading" className="h-panel">
            Instructor contact
          </h2>
          {initialInfo.contact.href ? (
            <p className="small muted">
              If you need assistance during maintenance, contact your instructor via{' '}
              <a
                href={initialInfo.contact.href}
                className="link"
                target={isExternalContact ? '_blank' : undefined}
                rel={isExternalContact ? 'noopener noreferrer' : undefined}
              >
                {initialInfo.contact.label}
              </a>
              .
            </p>
          ) : (
            <p className="small muted">{initialInfo.contact.label}</p>
          )}
        </div>
      </section>
    </main>
  );
}
