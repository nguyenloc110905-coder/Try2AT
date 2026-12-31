'use client';
import Link from 'next/link';
import { memo } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import type { FlagBannerState, LeftTab, MobilePane } from './types';

export const FlagBannerStrip = memo(function FlagBannerStrip({
  banner,
  onDismiss,
}: {
  banner: FlagBannerState;
  onDismiss: () => void;
}) {
  return (
    <div
      className={banner.kind === 'ok' ? styles.bannerOk : styles.bannerErr}
      role="status"
      aria-live="polite"
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span>{banner.text}</span>
        {banner.linkHref &&
          banner.linkLabel &&
          (banner.external ? (
            <a
              href={banner.linkHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
            >
              {banner.linkLabel}
            </a>
          ) : (
            <Link href={banner.linkHref} className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}>
              {banner.linkLabel}
            </Link>
          ))}
      </span>
      <button
        type="button"
        className={styles.toolBtn}
        onClick={onDismiss}
        aria-label="Dismiss notification"
      >
        ✕
      </button>
    </div>
  );
});

export const WorkbenchTabStrip = memo(function WorkbenchTabStrip({
  activeTab,
  effectiveLeftTab,
  onSelectTab,
  historyCount,
  capturePaused,
  streamMode,
  effectiveCookieNames,
  isMobile,
  mobilePane,
  gateCount,
}: {
  activeTab: LeftTab;
  effectiveLeftTab: LeftTab;
  onSelectTab: (tab: LeftTab) => void;
  historyCount: number;
  capturePaused: boolean;
  streamMode: 'sse' | 'polling' | 'paused' | 'error' | 'connecting' | 'unavailable';
  effectiveCookieNames: string[];
  isMobile: boolean;
  mobilePane: MobilePane;
  gateCount: number;
}) {
  return (
    <>
      <div className={`${styles.tabBar} ${styles.desktopTabBar}`}>
        <div className={styles.tabs} role="tablist" aria-label="Workbench tools">
          {(
            [
              ['history', 'Traffic', historyCount],
              ['gate', 'Gate', gateCount || null],
              ['repeater', 'Forge', null],
              ['volley', 'Volley', null],
              ['echo', 'Echo', null],
              ['radar', 'Radar', null],
              ['decoder', 'Cipher', null],
              ['brief', 'Brief & Hints', null],
            ] as const
          ).map(([tabKey, label, count]) => (
            <button
              key={tabKey}
              type="button"
              role="tab"
              aria-selected={activeTab === tabKey}
              data-tour={`tab-${tabKey}`}
              className={`${styles.tab} ${activeTab === tabKey ? styles.tabActive : ''}`}
              onClick={() => onSelectTab(tabKey)}
            >
              {label}
              {count !== null && <span className={styles.tabCount}>{count}</span>}
            </button>
          ))}
        </div>
        <div className={styles.tabMeta}>
          {capturePaused ? (
            <span className={styles.pausedPill}>⏸ Paused</span>
          ) : (
            <span
              className={
                streamMode === 'sse' || streamMode === 'polling'
                  ? styles.livePill
                  : styles.pausedPill
              }
            >
              {(streamMode === 'sse' || streamMode === 'polling') && (
                <span className={styles.liveDot} />
              )}
              {streamMode === 'sse'
                ? 'SSE Live'
                : streamMode === 'unavailable'
                  ? 'Traffic unavailable'
                  : streamMode === 'error'
                    ? 'Updates unavailable'
                    : streamMode === 'connecting'
                      ? 'Connecting…'
                      : 'Live'}
            </span>
          )}
          <span
            className="muted"
            style={{ fontSize: '0.7rem', fontFamily: 'var(--mono)', whiteSpace: 'nowrap' }}
            title={
              effectiveCookieNames.length > 0
                ? `Cookies: ${effectiveCookieNames.join(', ')}`
                : 'No cookies captured yet'
            }
          >
            Cookies: {effectiveCookieNames.length}
          </span>
        </div>
      </div>

      {isMobile && mobilePane === 'tools' && (
        <div className={styles.mobileSubBar}>
          <div className={styles.modeSwitch} role="tablist" aria-label="HTTP tools">
            {(
              [
                ['history', `Traffic (${historyCount})`],
                ['gate', 'Gate'],
                ['repeater', 'Forge'],
                ['volley', 'Volley'],
                ['echo', 'Echo'],
                ['radar', 'Radar'],
                ['decoder', 'Cipher'],
              ] as const
            ).map(([tKey, label]) => (
              <button
                key={tKey}
                type="button"
                role="tab"
                aria-selected={effectiveLeftTab === tKey}
                data-tour={`tab-${tKey}`}
                className={`${styles.modeBtn} ${effectiveLeftTab === tKey ? styles.modeBtnActive : ''}`}
                onClick={() => onSelectTab(tKey)}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="muted mono" style={{ fontSize: '0.7rem', whiteSpace: 'nowrap' }}>
            Cookies: {effectiveCookieNames.length}
          </span>
        </div>
      )}
    </>
  );
});
