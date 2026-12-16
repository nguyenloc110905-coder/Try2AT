'use client';

import Link from 'next/link';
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
      const response = await fetch('/api/auth/config', {
        method: 'GET',
        cache: 'no-store',
        headers: { 'x-requested-with': 'fetch' },
        signal: controller.signal,
      });
      if (response.ok) {
        setCheckState({
          kind: 'ready',
          message: 'Hệ thống đã phản hồi bình thường. Bạn có thể bấm Về trang chủ để tiếp tục.',
        });
      } else {
        setCheckState({
          kind: 'busy',
          message: 'Hệ thống vẫn đang bảo trì. Bạn hãy thử kiểm tra lại sau vài phút.',
        });
      }
    } catch {
      setCheckState({
        kind: 'busy',
        message:
          'Hệ thống vẫn đang bảo trì hoặc tạm chưa phản hồi. Bạn hãy kiểm tra lại sau vài phút.',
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
        <span className="pill">Trạng thái bảo trì</span>
      </div>

      <section className="panel maint-card" aria-labelledby="maint-title">
        <p className="eyebrow">Thông báo bảo trì</p>
        <h1 id="maint-title" className="h-page">
          {initialInfo.title}
        </h1>
        <p className="maint-reason">{initialInfo.reason}</p>

        <div className="maint-schedule" aria-labelledby="maint-return-heading">
          <h2 id="maint-return-heading" className="h-panel">
            Thời điểm dự kiến quay lại
          </h2>
          {initialInfo.schedule.kind === 'scheduled' && scheduleDisplay.formattedReturnTime ? (
            <p className="maint-time">
              <time dateTime={initialInfo.schedule.untilIso}>
                {scheduleDisplay.formattedReturnTime}
              </time>
            </p>
          ) : (
            <p className="maint-time">
              Sau khoảng{' '}
              {initialInfo.schedule.kind === 'estimated'
                ? initialInfo.schedule.checkAgainMinutes
                : 15}{' '}
              phút
            </p>
          )}
          <p>{scheduleDisplay.returnSummary}</p>
          <p className="small muted">{scheduleDisplay.returnGuidance}</p>
        </div>

        <div className="maint-section" aria-labelledby="maint-commitments-heading">
          <h2 id="maint-commitments-heading" className="h-panel">
            Trạng thái phiên lab và tiến độ của bạn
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
            {checkState.kind === 'checking'
              ? 'Đang kiểm tra trạng thái…'
              : 'Kiểm tra lại trạng thái'}
          </button>
          <Link href="/home" className="btn btn-ghost">
            Về trang chủ
          </Link>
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
            Kênh liên hệ giảng viên
          </h2>
          {initialInfo.contact.href ? (
            <p className="small muted">
              Nếu bạn cần hỗ trợ trong thời gian bảo trì, hãy liên hệ giảng viên qua{' '}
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
