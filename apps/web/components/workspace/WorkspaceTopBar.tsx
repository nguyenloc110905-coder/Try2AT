'use client';
import Link from 'next/link';
import { memo } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import type { LayoutMode } from './types';

export interface WorkspaceTopBarProps {
  detailHref: string;
  displayTitle: string;
  difficultyLabel?: string;
  solved: boolean;
  replayMode?: boolean;
  isExamMode: boolean;
  examAttemptId: string | null;
  layoutMode: LayoutMode;
  onSelectLayout: (mode: LayoutMode) => void;
  resetBusy: boolean;
  onOpenReset: () => void;
  launchUrl: string | null;
  flagInput: string;
  onChangeFlagInput: (val: string) => void;
  submittingFlag: boolean;
  onSubmitFlag: (e: React.FormEvent) => void;
  onMobileStatusClick?: () => void;
  onOpenGuide?: () => void;
}

const LAYOUT_PRESETS = [
  ['split', '◧ Split', 'Side-by-side Split'],
  ['bottom', '⬓ Bottom', 'Bottom Dock (Chrome DevTools style)'],
  ['tools', '◰ Tools', 'Maximize Security Tools'],
  ['app', '◱ App', 'Maximize Target App'],
] as const;

const WorkspaceTopBar = memo(function WorkspaceTopBar({
  detailHref,
  displayTitle,
  difficultyLabel,
  solved,
  replayMode = false,
  isExamMode,
  examAttemptId,
  layoutMode,
  onSelectLayout,
  resetBusy,
  onOpenReset,
  launchUrl,
  flagInput,
  onChangeFlagInput,
  submittingFlag,
  onSubmitFlag,
  onMobileStatusClick,
  onOpenGuide,
}: WorkspaceTopBarProps) {
  const backHref = examAttemptId
    ? `/exam/${encodeURIComponent(examAttemptId)}`
    : isExamMode
      ? '/exam'
      : detailHref;
  const backLabel = examAttemptId ? '← Exam Room' : isExamMode ? '← Exam' : '← Lab';
  const flagLocked = solved && !replayMode;

  return (
    <header className={styles.toolbar}>
      <div className={styles.toolbarLeft}>
        <Link href={backHref} className={styles.backLink} data-tour="ws-back">
          {backLabel}
        </Link>
        <h1
          className={styles.labTitle}
          title={difficultyLabel ? `${displayTitle} (${difficultyLabel})` : displayTitle}
        >
          {displayTitle}
        </h1>
        {onMobileStatusClick ? (
          <button
            type="button"
            onClick={onMobileStatusClick}
            className={`${styles.badge} ${styles.statusBtnPill} ${
              solved ? styles.statusSolved : styles.statusUnsolved
            }`}
            role="status"
            aria-live="polite"
            title="Jump to Brief & Flag submission"
          >
            {solved ? 'SOLVED ✓' : 'NOT SOLVED'}
          </button>
        ) : (
          <span
            className={`${styles.badge} ${solved ? styles.statusSolved : styles.statusUnsolved}`}
            role="status"
            aria-live="polite"
          >
            {solved ? 'SOLVED ✓' : 'NOT SOLVED'}
          </span>
        )}
        {onOpenGuide && (
          <button
            type="button"
            className={styles.toolBtn}
            onClick={onOpenGuide}
            title="Show what each button does"
            data-tour="ws-guide"
          >
            Guide
          </button>
        )}
      </div>

      <div className={styles.toolbarCenter}>
        <div
          className={styles.layoutGroup}
          role="group"
          aria-label="Workspace layout mode"
          data-tour="ws-layout"
        >
          {LAYOUT_PRESETS.map(([mode, label, title]) => (
            <button
              key={mode}
              type="button"
              title={title}
              className={`${styles.layoutBtn} ${layoutMode === mode ? styles.layoutBtnActive : ''}`}
              onClick={() => onSelectLayout(mode)}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={styles.toolBtn}
          onClick={onOpenReset}
          disabled={resetBusy}
          title="Reset lab state, traffic history, and Forge cookies"
          data-tour="ws-reset"
        >
          Reset
        </button>

        {launchUrl && (
          <a
            href={launchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.toolBtn}
            title="Open Target App in New Tab"
            aria-label="Open Target App in New Tab"
            data-tour="ws-newtab"
          >
            ↗
          </a>
        )}
      </div>

      <div className={styles.toolbarRight}>
        <form onSubmit={onSubmitFlag} className={styles.flagForm} data-tour="ws-flag">
          <label htmlFor="workspace-flag" className="sr-only">
            Submit flag
          </label>
          <input
            id="workspace-flag"
            className={styles.flagInput}
            value={flagInput}
            onChange={(e) => onChangeFlagInput(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text');
              if (pasted) {
                e.preventDefault();
                onChangeFlagInput(pasted.trim());
              }
            }}
            placeholder={
              replayMode
                ? 'Replay mode: paste FLAG{...} to verify'
                : solved
                  ? 'Lab solved ✓'
                  : 'Paste FLAG{...}'
            }
            autoComplete="off"
            spellCheck={false}
            maxLength={200}
            disabled={flagLocked}
          />
          <button
            type="submit"
            className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
            disabled={submittingFlag || flagLocked || !flagInput.trim()}
          >
            {submittingFlag ? '…' : flagLocked ? 'Solved ✓' : replayMode ? 'Verify' : 'Submit flag'}
          </button>
        </form>
      </div>
    </header>
  );
});

export default WorkspaceTopBar;
