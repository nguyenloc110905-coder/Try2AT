'use client';
import { memo } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import { COMPANION_TARGETS, type CompanionTarget } from './types';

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
  isDragging: boolean;
  onNavigateCompanion: (target: CompanionTarget) => void;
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
  isDragging,
  onNavigateCompanion,
  onSendCurrentToRepeater,
  onReloadIframe,
  onRetryLaunch,
}: TargetFramePaneProps) {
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

        <div className={styles.addressChip} title={iframePathLabel}>
          {iframePathLabel}
        </div>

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
