'use client';
import { memo, useEffect, useState } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import ProPaywallCard from '@/components/ProPaywallCard';
import { COMPANION_TARGETS, sanitizeTargetNavigationPath, type CompanionTarget } from './types';

export interface TargetFramePaneProps {
  style?: React.CSSProperties;
  displayTitle: string;
  launchUrl: string | null;
  iframeSrc: string | null;
  iframeKey: number;
  companionTarget: CompanionTarget;
  iframePathLabel: string;
  launching: boolean;
  launchError: string | null;
  launchErrorCode?: string | null;
  launchProRequired?: boolean;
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
  launchUrl,
  iframeSrc,
  iframeKey,
  companionTarget,
  iframePathLabel,
  launching,
  launchError,
  launchErrorCode,
  launchProRequired = false,
  isDragging,
  onNavigateCompanion,
  onNavigatePath,
  onSendCurrentToRepeater,
  onReloadIframe,
  onRetryLaunch,
}: TargetFramePaneProps) {
  const [addressValue, setAddressValue] = useState(iframePathLabel);
  const [addressError, setAddressError] = useState<string | null>(null);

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
        <div className={styles.browserSwitch} role="group" aria-label="Target companion views">
          {COMPANION_TARGETS.map((t) => (
            <button
              key={t.key}
              type="button"
              title={t.title}
              className={`${styles.browserSwitchBtn} ${
                companionTarget === t.key ? styles.browserSwitchBtnActive : ''
              }`}
              onClick={() => onNavigateCompanion(t.key)}
              disabled={!launchUrl}
            >
              {t.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleAddressSubmit} className={styles.addressForm}>
          <input
            type="text"
            aria-label="Target application path"
            aria-invalid={Boolean(addressError)}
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
            disabled={!launchUrl}
          />
          <button
            type="submit"
            className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
            disabled={!launchUrl}
            title="Navigate Target App to path"
          >
            Go
          </button>
        </form>

        <div className={styles.browserActions}>
          <button
            type="button"
            className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
            onClick={onSendCurrentToRepeater}
            title="Load current target page request into Repeater"
          >
            → Repeater
          </button>
          <button
            type="button"
            className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
            onClick={onReloadIframe}
            disabled={!iframeSrc}
            title="Reload target frame"
            aria-label="Reload target frame"
          >
            ↻
          </button>
        </div>
      </div>

      <div className={styles.iframeWrap}>
        {isDragging && <div className={styles.iframeBlockingOverlay} />}
        {launching && !iframeSrc ? (
          <div className={styles.iframePlaceholder}>
            <strong>Launching isolated lab environment…</strong>
            <span>Provisioning per-tenant SQLite database and session token.</span>
          </div>
        ) : launchProRequired || launchErrorCode === 'pro_required' ? (
          <div className={styles.iframePlaceholder}>
            <ProPaywallCard labTitle={displayTitle} compact />
          </div>
        ) : launchError ? (
          <div className={styles.iframePlaceholder}>
            <strong style={{ color: 'var(--danger)' }}>Could not load target app</strong>
            <span>{launchError}</span>
            <button
              type="button"
              className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
              onClick={onRetryLaunch}
            >
              Retry Launch
            </button>
          </div>
        ) : iframeSrc ? (
          <iframe
            key={iframeKey}
            src={iframeSrc}
            title={`Live lab target: ${displayTitle}`}
            className={styles.iframe}
            style={isDragging ? { pointerEvents: 'none' } : undefined}
            referrerPolicy="strict-origin-when-cross-origin"
          />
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
