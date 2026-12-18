'use client';
import { memo, useEffect, useState } from 'react';
import Markdown from '@/components/Markdown';
import { countValidNoteLines, hasEnoughNoteLinesForL3 } from '@/components/hint-confirm';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import { ApiError, api } from '@/lib/api';
import type { Hints, LabNoteItem } from '@/lib/types';

export interface BriefHintsPanelProps {
  labId: string;
  brief: string;
  solved: boolean;
  replayMode?: boolean;
  isCapstone: boolean;
  isExamMode: boolean;
  hintsData: Hints | null;
  onReloadHints: () => void;
  scratchpad: string;
  onChangeScratchpad: (v: string) => void;
  savedNotes: LabNoteItem[];
  onReloadNotes: () => void;
  isMobile?: boolean;
  flagInput?: string;
  onChangeFlagInput?: (v: string) => void;
  submittingFlag?: boolean;
  onSubmitFlag?: (e: React.FormEvent) => void;
  onOpenReset?: () => void;
  resetBusy?: boolean;
}

const BriefHintsPanel = memo(function BriefHintsPanel({
  labId,
  brief,
  solved,
  replayMode = false,
  isCapstone,
  isExamMode,
  hintsData,
  onReloadHints,
  scratchpad,
  onChangeScratchpad,
  savedNotes,
  onReloadNotes,
  isMobile = false,
  flagInput = '',
  onChangeFlagInput,
  submittingFlag = false,
  onSubmitFlag,
  onOpenReset,
  resetBusy = false,
}: BriefHintsPanelProps) {
  const [savingNote, setSavingNote] = useState(false);
  const [noteStatus, setNoteStatus] = useState<string | null>(null);
  const [hintBusyLevel, setHintBusyLevel] = useState<number | null>(null);
  const [hintFeedback, setHintFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Automatically clear any stale hint unlock error/feedback banner as soon as the lab becomes solved
  useEffect(() => {
    if (solved) {
      setHintFeedback(null);
    }
  }, [solved]);

  async function unlockHintLevel(level: number, opts?: { earlyUnlock?: boolean }) {
    setHintBusyLevel(level);
    setHintFeedback(null);
    try {
      if (opts?.earlyUnlock) {
        await api(`/labs/${labId}/hints`, {
          method: 'POST',
          body: { level, earlyUnlock: true },
        });
      } else {
        await api(`/labs/${labId}/hints/${level}`, { method: 'POST', body: {} });
      }
      setHintFeedback({
        kind: 'ok',
        text: opts?.earlyUnlock
          ? `Hint L${level} unlocked early (hint XP trade-off applied).`
          : `Hint L${level} unlocked.`,
      });
      onReloadHints();
    } catch (e) {
      const err = e as ApiError;
      setHintFeedback({
        kind: 'err',
        text: err.message || `Could not unlock hint L${level}.`,
      });
    } finally {
      setHintBusyLevel(null);
    }
  }

  async function saveNoteToPortal() {
    const cleaned = scratchpad.trim();
    if (!cleaned) {
      setNoteStatus('Write notes before saving to your lab journal.');
      return;
    }
    setSavingNote(true);
    setNoteStatus(null);
    try {
      await api(`/labs/${labId}/notes`, { method: 'POST', body: { text: cleaned } });
      setNoteStatus('Reflection note saved to your lab journal.');
      onReloadNotes();
      if (!isCapstone && !isExamMode) onReloadHints();
    } catch (e) {
      const err = e as ApiError;
      setNoteStatus(err.message || 'Could not save note.');
    } finally {
      setSavingNote(false);
    }
  }

  const noteLines = countValidNoteLines(scratchpad);
  const l3Ready = hasEnoughNoteLinesForL3(scratchpad);
  const hintsDisabled = isCapstone || isExamMode;
  const flagLocked = solved && !replayMode;

  return (
    <>
      {/* Mobile docked compact Flag submission bar */}
      {isMobile && onSubmitFlag && onChangeFlagInput && (
        <div className={styles.mobileFlagCard} aria-label="Submit lab flag">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <strong style={{ fontSize: '0.82rem' }}>
              {replayMode
                ? 'Replay Mode — Verify Flag'
                : solved
                  ? 'Lab Solved ✓'
                  : 'Submit Captured Flag'}
            </strong>
            {onOpenReset && (
              <button
                type="button"
                className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                onClick={onOpenReset}
                disabled={resetBusy}
              >
                Reset Lab
              </button>
            )}
          </div>
          <form onSubmit={onSubmitFlag} className={styles.flagForm}>
            <label htmlFor="mobile-workspace-flag" className="sr-only">
              Submit flag
            </label>
            <input
              id="mobile-workspace-flag"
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
              {submittingFlag ? '…' : flagLocked ? 'Solved ✓' : replayMode ? 'Verify' : 'Submit'}
            </button>
          </form>
        </div>
      )}

      {/* Full cleanly scrollable Lab Objective Brief (zero clipping) */}
      <div className={styles.briefSectionBox}>
        <div className={styles.sectionHead}>
          <span>Lab Objective Brief</span>
          <span className="muted mono">{labId}</span>
        </div>
        <div className={styles.briefContent}>
          {brief ? (
            <Markdown text={brief} />
          ) : (
            <p className="muted">
              Explore the target application, identify the vulnerability, and capture your personal{' '}
              <code>FLAG&#123;...&#125;</code>.
            </p>
          )}
        </div>
      </div>

      {/* Strictly omit hints for Capstone & Exam labs */}
      {!isCapstone && !isExamMode && (
        <div className={styles.briefSectionBox}>
          <div className={styles.sectionHead}>
            <span>Progressive Hint Ladder</span>
            {hintsData && <span className="muted mono">Unlocked: L{hintsData.level}</span>}
          </div>
          <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {hintFeedback && !solved && (
              <p
                className="small"
                role={hintFeedback.kind === 'err' ? 'alert' : 'status'}
                style={{
                  margin: 0,
                  color: hintFeedback.kind === 'err' ? 'var(--warn)' : 'var(--success)',
                }}
              >
                {hintFeedback.text}
              </p>
            )}
            {(hintsData?.levels ?? []).map((lv) => (
              <div key={lv.level} className={styles.hintCard}>
                <div className={styles.hintCardHead}>
                  <span>
                    L{lv.level} · {lv.title}
                  </span>
                  {lv.unlocked ? (
                    <span className={`${styles.badge} ${styles.diffApprentice}`}>Unlocked</span>
                  ) : (
                    <button
                      type="button"
                      className={styles.toolBtn}
                      disabled={hintBusyLevel === lv.level}
                      onClick={() => void unlockHintLevel(lv.level)}
                    >
                      {hintBusyLevel === lv.level ? 'Unlocking…' : `Unlock L${lv.level}`}
                    </button>
                  )}
                </div>
                {lv.unlocked && lv.text ? (
                  <div style={{ fontSize: '0.85rem' }}>
                    <Markdown text={lv.text} />
                  </div>
                ) : (
                  <>
                    {lv.condition && (
                      <p className="muted small" style={{ margin: 0 }}>
                        Requirement: {lv.condition.need}
                        {lv.condition.have?.trim() ? ` (Current: ${lv.condition.have})` : ''}
                      </p>
                    )}
                    {lv.level === 2 && (
                      <div style={{ marginTop: 4 }}>
                        <button
                          type="button"
                          className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                          disabled={hintBusyLevel === 2}
                          onClick={() => void unlockHintLevel(2, { earlyUnlock: true })}
                        >
                          {hintBusyLevel === 2
                            ? 'Unlocking L2…'
                            : 'Unlock L2 now (uses hint XP trade-off)'}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Auto-saved Scratchpad Notes */}
      <div className={styles.briefSectionBox}>
        <div className={styles.sectionHead}>
          <span>Scratchpad &amp; Investigation Notes (auto-saved)</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="muted" style={{ fontSize: '0.73rem' }}>
              {noteLines} lines {!hintsDisabled && l3Ready ? '✓ L3 ready' : ''}
            </span>
            <button
              type="button"
              className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
              onClick={() => void saveNoteToPortal()}
              disabled={savingNote}
            >
              {savingNote ? 'Saving…' : 'Save to Journal'}
            </button>
          </div>
        </div>
        <textarea
          aria-label="Scratchpad notes"
          className={styles.editorArea}
          style={{ minHeight: 140, fontFamily: 'var(--sans)' }}
          value={scratchpad}
          onChange={(e) => onChangeScratchpad(e.target.value)}
          placeholder={
            hintsDisabled
              ? 'Record endpoints, parameters, and findings here...'
              : 'Record endpoints, payloads, credentials, and hypotheses here. Drafts auto-save in your browser; save 3+ lines to unlock L3 hints.'
          }
        />
        {noteStatus && (
          <div
            style={{
              padding: '6px 12px',
              borderTop: '1px solid var(--line)',
              fontSize: '0.78rem',
            }}
            className="muted"
          >
            {noteStatus}
          </div>
        )}
        {savedNotes.length > 0 && (
          <div
            style={{
              padding: '8px 12px',
              borderTop: '1px solid var(--line)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <strong style={{ fontSize: '0.76rem' }}>
              Saved Journal Entries ({savedNotes.length})
            </strong>
            {savedNotes.slice(0, 5).map((n) => (
              <div
                key={n.id}
                style={{
                  padding: '6px 8px',
                  borderRadius: 6,
                  background: 'var(--bg)',
                  border: '1px solid var(--line)',
                  fontSize: '0.78rem',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {n.text}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
});

export default BriefHintsPanel;
