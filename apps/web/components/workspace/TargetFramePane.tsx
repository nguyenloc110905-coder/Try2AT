'use client';
import Link from 'next/link';
import { memo, useEffect, useState } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import { COMPANION_TARGETS, sanitizeTargetNavigationPath, type CompanionTarget } from './types';

export interface TargetFramePaneProps {
  style?: React.CSSProperties;
  displayTitle: string;
  reportHref?: string;
  launchUrl: string | null;
  iframeSrc: string | null;
  iframeKey: number;
  companionTarget: CompanionTarget;
  iframePathLabel: string;
  launching: boolean;
  launchError: { message: string; code?: string } | null;
  isDragging: boolean;
  onNavigateCompanion: (target: CompanionTarget) => void;
  onNavigatePath: (rawPath: string) => { ok: boolean; error?: string } | void;
  onSendCurrentToRepeater: () => void;
  onReloadIframe: () => void;
  onRetryLaunch: () => void;
}

const TargetFramePane = memo(function TargetFramePane({
  style,
  displayTitle,
  reportHref,
  launchUrl,
  iframeSrc,
  iframeKey,
  companionTarget,
  iframePathLabel,
  launching,
  launchError,
  isDragging,
  onNavigateCompanion,
  onNavigatePath,
  onSendCurrentToRepeater,
  onReloadIframe,
  onRetryLaunch,
}: TargetFramePaneProps) {
  const [addressValue, setAddressValue] = useState(iframePathLabel);
  const [addressError, setAddressError] = useState<string | null>(null);
  const needsRules = launchError?.code === 'rules_not_accepted';
  const [checkedFrame, setCheckedFrame] = useState<number | null>(null);
  const [loadedFrame, setLoadedFrame] = useState<number | null>(null);
  const [failedFrame, setFailedFrame] = useState<number | null>(null);
  const frameReady = checkedFrame === iframeKey && loadedFrame === iframeKey;
  const frameFailed = Boolean(iframeSrc) && failedFrame === iframeKey;

  useEffect(() => {
    if (!iframeSrc || !launchUrl) return;
    const controller = new AbortController();
    // Cross-origin iframes also fire load for browser error pages.
    // Probe runtime reachability without sending the student's launch token or cookies.
    const healthUrl = new URL('/healthz', launchUrl);
    void fetch(healthUrl, {
      mode: 'no-cors',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) return;
        if (response.type === 'opaque' || response.ok) setCheckedFrame(iframeKey);
        else setFailedFrame(iframeKey);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailedFrame(iframeKey);
      });
    return () => {
      controller.abort();
    };
  }, [iframeKey, iframeSrc, launchUrl]);

  useEffect(() => {
    if (!iframeSrc || frameReady || frameFailed) return;
    const timeout = window.setTimeout(() => setFailedFrame(iframeKey), 20_000);
    return () => window.clearTimeout(timeout);
  }, [frameReady, frameFailed, iframeSrc, iframeKey]);

  useEffect(() => {
    setAddressValue(iframePathLabel);
    setAddressError(null);
  }, [iframePathLabel]);

  function handleAddressSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanPath = sanitizeTargetNavigationPath(addressValue);
    if (!cleanPath) {
      setAddressError('Relative path only (e.g. /account or /orders/1002)');
      return;
    }
    setAddressError(null);
    setAddressValue(cleanPath);
    const res = onNavigatePath(cleanPath);
    if (res && !res.ok && res.error) {
      setAddressError(res.error);
    }
  }

  return (
    <section
      className={styles.rightPane}
      style={style}
      aria-label="Live target application browser"
    >
      <div className={styles.browserBar}>
        <div
          className={styles.browserSwitch}
          role="group"
          aria-label="Target companion views"
          data-tour="ws-views"
        >
          {COMPANION_TARGETS.map((t) => (
            <button
              key={t.key}
              type="button"
              title={t.title}
              className={`${styles.browserSwitchBtn} ${
                companionTarget === t.key ? styles.browserSwitchBtnActive : ''
              }`}
              onClick={() => onNavigateCompanion(t.key)}
              disabled={!launchUrl || launching}
            >
              {t.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleAddressSubmit} className={styles.addressForm} data-tour="ws-address">
          <input
            type="text"
            aria-label="Target application path"
            aria-invalid={Boolean(addressError)}
            aria-describedby={addressError ? 'target-path-error' : undefined}
            title={addressError ?? 'Enter a relative path inside the target app (e.g. /account)'}
            className={`${styles.addressInput} ${addressError ? styles.addressInputError : ''}`}
            value={addressValue}
            onChange={(e) => {
              setAddressValue(e.target.value);
              if (addressError) setAddressError(null);
            }}
            placeholder="/account"
            spellCheck={false}
            autoComplete="off"
            disabled={!launchUrl || launching}
          />
          <button
            type="submit"
            className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
            disabled={!launchUrl || launching}
            title="Navigate Target App to path"
          >
            Go
          </button>
        </form>
        {addressError && (
          <span id="target-path-error" className="form-err" role="alert">
            {addressError}
          </span>
        )}

        <div className={styles.browserActions}>
          <button
            type="button"
            className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
            onClick={onSendCurrentToRepeater}
            title="Load current target page request into Forge"
            data-tour="ws-to-forge"
          >
            → Forge
          </button>
          <button
            type="button"
            className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
            onClick={onReloadIframe}
            disabled={!iframeSrc || launching}
            title="Reload target frame"
            aria-label="Reload target frame"
            data-tour="ws-reload"
          >
            ↻
          </button>
        </div>
      </div>

      <div className={styles.iframeWrap}>
        {isDragging && <div className={styles.iframeBlockingOverlay} />}
        {launching ? (
          <div className={styles.iframePlaceholder}>
            <strong>Launching isolated lab environment…</strong>
            <span>Provisioning per-tenant SQLite database and session token.</span>
          </div>
        ) : launchError ? (
          <div className={styles.iframePlaceholder} role="status">
            <strong style={{ color: 'var(--danger)' }}>
              {needsRules ? 'Accept the Rules of Engagement to start' : 'Could not load target app'}
            </strong>
            <span>
              {needsRules ? 'Review and accept the rules to launch this lab.' : launchError.message}
            </span>
            <button
              type="button"
              className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
              onClick={onRetryLaunch}
            >
              {needsRules ? 'Review Rules of Engagement' : 'Retry Launch'}
            </button>
          </div>
        ) : frameFailed ? (
          <div className={styles.iframePlaceholder} role="status">
            <strong>Could not connect to the Target</strong>
            <span>Your lab session was created, but the Target could not be reached.</span>
            <button
              type="button"
              className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
              onClick={onRetryLaunch}
            >
              Retry Launch
            </button>
            {reportHref && (
              <Link href={reportHref} className="link">
                Report a lab issue
              </Link>
            )}
          </div>
        ) : iframeSrc ? (
          <>
            {!frameReady && (
              <div className={styles.iframePlaceholder} role="status">
                Connecting to the Target…
              </div>
            )}
            <iframe
              key={iframeKey}
              src={iframeSrc}
              title={`Live lab target: ${displayTitle}`}
              className={styles.iframe}
              style={{
                pointerEvents: isDragging ? 'none' : undefined,
                visibility: frameReady ? undefined : 'hidden',
              }}
              onLoad={() => setLoadedFrame(iframeKey)}
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </>
        ) : (
          <div className={styles.iframePlaceholder}>
            <span>Lab runtime is not configured in this environment.</span>
          </div>
        )}
      </div>
    </section>
  );
});

export default TargetFramePane;
