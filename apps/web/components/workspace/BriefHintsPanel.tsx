'use client';
import Link from 'next/link';
import { memo, useEffect, useState } from 'react';
import Markdown from '@/components/Markdown';
import ConfirmDialog from '@/components/ConfirmDialog';
import { countValidNoteLines } from '@/components/hint-confirm';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import { ApiError, api } from '@/lib/api';
import type { Hints, LabNoteItem } from '@/lib/types';
import { useLabDraft } from '@/lib/use-lab-draft';
import { useJournalPending } from '@/lib/use-journal-pending';

const LAB_TASKS: readonly string[] = [
  'Explore the target application and inspect captured HTTP requests',
  'Identify the broken authorization, scope, or validation boundary',
  'Reproduce the finding in Forge and locate your tenant flag',
  'Submit your flag and review the engineering remediation writeup',
];

function readSavedTasks(raw: string): boolean[] {
  try {
    if (!raw) return [false, false, false, false];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return LAB_TASKS.map((_, idx) => Boolean(parsed[idx]));
    }
  } catch {
    // Ignore malformed localStorage entries
  }
  return [false, false, false, false];
}

export interface BriefHintsPanelProps {
  userId?: string;
  labId: string;
  brief: string;
  solved: boolean;
  replayMode?: boolean;
  isCapstone: boolean;
  isExamMode: boolean;
  isMystery: boolean;
  hintsData: Hints | null;
  hintsLoading: boolean;
  hintsError: boolean;
  onReloadHints: () => void;
  scratchpad: string;
  scratchpadReady: boolean;
  scratchpadStorageError: boolean;
  scratchpadConflict: { mine: string; other: string } | null;
  onResolveScratchpadConflict: (choice: 'mine' | 'other' | 'combine') => Promise<void>;
  scratchpadResolving: boolean;
  scratchpadCoordinationError: boolean;
  onChangeScratchpad: (v: string) => void;
  savedNotes: LabNoteItem[];
  notesState: 'loading' | 'ready' | 'error';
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
  userId,
  labId,
  brief,
  solved,
  replayMode = false,
  isCapstone,
  isExamMode,
  isMystery,
  hintsData,
  hintsLoading,
  hintsError,
  onReloadHints,
  scratchpad,
  scratchpadReady,
  scratchpadStorageError,
  scratchpadConflict,
  onResolveScratchpadConflict,
  scratchpadResolving,
  scratchpadCoordinationError,
  onChangeScratchpad,
  savedNotes,
  notesState,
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
  const [crossTabSupported, setCrossTabSupported] = useState(true);
  const [lastSavedText, setLastSavedText] = useState<string | null>(null);
  const pendingJournal = useJournalPending(userId, labId);
  const [allowedNotes, setAllowedNotes] = useState<string[]>([]);
  const [showAllNotes, setShowAllNotes] = useState(false);
  const [noteStatus, setNoteStatus] = useState<string | null>(null);
  const [hintBusyLevel, setHintBusyLevel] = useState<number | null>(null);
  const [confirmEarly, setConfirmEarly] = useState(false);
  const [hintFeedback, setHintFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [storedTasks, setStoredTasks, tasksReady, tasksStorageError, , , , tasksCoordinationError] =
    useLabDraft('tasks', userId, labId);
  useEffect(() => {
    setAllowedNotes([]);
    setLastSavedText(null);
    setNoteStatus(null);
  }, [userId, labId]);
  useEffect(() => {
    setCrossTabSupported(Boolean(navigator.locks));
  }, []);
  const taskState = readSavedTasks(storedTasks);

  function toggleTask(index: number) {
    const next = [...taskState];
    next[index] = index === 3 && solved ? true : !next[index];
    setStoredTasks(JSON.stringify(next));
  }

  const effectiveTasks = LAB_TASKS.map((_, idx) =>
    idx === 3 && solved ? true : Boolean(taskState[idx]),
  );
  const completedTaskCount = effectiveTasks.filter(Boolean).length;
  const taskProgressPct = Math.round((completedTaskCount / LAB_TASKS.length) * 100);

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
      let earlyUnlockApplied = false;
      if (opts?.earlyUnlock) {
        const result = await api<{ earlyUnlock?: boolean }>(`/labs/${labId}/hints`, {
          method: 'POST',
          body: { level, earlyUnlock: true },
        });
        earlyUnlockApplied = result.earlyUnlock === true;
      } else {
        await api(`/labs/${labId}/hints/${level}`, { method: 'POST', body: {} });
      }
      setHintFeedback({
        kind: 'ok',
        text: earlyUnlockApplied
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
    if (scratchpadConflict || scratchpadResolving) return;
    const cleaned = scratchpad.trim();
    if (
      !pendingJournal.ready ||
      (cleaned && pendingJournal.notes.includes(cleaned) && !allowedNotes.includes(cleaned))
    )
      return;
    if (!cleaned) {
      setNoteStatus('Write notes before saving to your lab journal.');
      return;
    }
    if (cleaned === lastSavedText || savedNotes.some((n) => n.text === cleaned)) {
      setNoteStatus('This exact note is already in your journal. Edit it before saving again.');
      return;
    }
    setSavingNote(true);
    setNoteStatus(null);
    const requestId = pendingJournal.add(cleaned);
    setAllowedNotes((previous) => previous.filter((text) => text !== cleaned));
    try {
      const result = await api<{ valid: boolean; reason?: string }>(`/labs/${labId}/notes`, {
        method: 'POST',
        body: { text: cleaned, ...(requestId ? { requestId } : {}) },
      });
      pendingJournal.remove(cleaned);
      setLastSavedText(cleaned);
      setNoteStatus(
        result.valid
          ? hintsDisabled || (hintsData?.level ?? 0) >= 2
            ? 'Reflection note saved and accepted.'
            : 'Reflection note saved and accepted. Unlock L2 before L3 becomes available.'
          : `Reflection note saved but not accepted for L3. ${result.reason ?? 'Add detail about what you tried.'}`,
      );
      onReloadNotes();
      if (!hintsDisabled) onReloadHints();
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 0 || err.status >= 500 || err.code === 'invalid_response') {
        onReloadNotes();
      } else {
        pendingJournal.remove(cleaned);
        setNoteStatus(err.message || 'Could not save note.');
      }
    } finally {
      setSavingNote(false);
    }
  }

  const noteLines = countValidNoteLines(scratchpad);
  const alreadySaved =
    Boolean(scratchpad.trim()) &&
    (scratchpad.trim() === lastSavedText || savedNotes.some((n) => n.text === scratchpad.trim()));
  const currentNoteUncertain =
    Boolean(scratchpad.trim()) && pendingJournal.notes.includes(scratchpad.trim());
  const currentNoteAllowed = allowedNotes.includes(scratchpad.trim());
  const orderedNotes = [...savedNotes].sort(
    (a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt),
  );
  const hintsDisabled = isCapstone || isExamMode || isMystery;
  const flagLocked = solved && !replayMode;

  return (
    <>
      {/* Mobile docked compact Flag submission bar */}
      {isMobile && onSubmitFlag && onChangeFlagInput && (
        <div className={styles.mobileFlagCard} aria-label="Submit lab flag" data-tour="brief-flag">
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
              {submittingFlag
                ? '…'
                : flagLocked
                  ? 'Solved ✓'
                  : replayMode
                    ? 'Verify'
                    : 'Submit flag'}
            </button>
          </form>
        </div>
      )}

      {/* Full cleanly scrollable Lab Objective Brief (zero clipping) */}
      <div className={styles.briefSectionBox}>
        <div className={styles.sectionHead}>
          <span>Lab Objective Brief</span>
          {!isMystery && <span className="muted mono">{labId}</span>}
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

      {/* Guided Lab Task Checklist (omitted in timed exam mode) */}
      {!isExamMode && (
        <div className={styles.briefSectionBox} aria-label="Lab task checklist">
          <div className={styles.sectionHead}>
            <span>Lab Task Checklist</span>
            <span className={styles.taskCounter}>
              {completedTaskCount}/{LAB_TASKS.length} tasks
            </span>
          </div>
          <div className={styles.taskPanelBody}>
            {tasksStorageError && (
              <p className="form-err" role="alert">
                Checklist changes could not be saved in this browser. Keep this tab open, allow site
                storage or free space, then change a task to retry.
              </p>
            )}
            {tasksCoordinationError && (
              <p className="form-err" role="alert">
                Checklist changes in different tabs may overwrite each other. Use one tab for this
                lab.
              </p>
            )}
            <div
              className={styles.taskProgressTrack}
              role="progressbar"
              aria-label="Lab task completion"
              aria-valuenow={completedTaskCount}
              aria-valuemin={0}
              aria-valuemax={LAB_TASKS.length}
            >
              <div className={styles.taskProgressFill} style={{ width: `${taskProgressPct}%` }} />
            </div>
            <ul className={styles.taskList}>
              {LAB_TASKS.map((label, idx) => {
                const checked = effectiveTasks[idx];
                return (
                  <li key={idx}>
                    <label className={`${styles.taskItem} ${checked ? styles.taskItemDone : ''}`}>
                      <input
                        type="checkbox"
                        className={styles.taskCheckbox}
                        checked={checked}
                        disabled={!tasksReady}
                        onChange={() => toggleTask(idx)}
                      />
                      <span className={styles.taskLabel}>{label}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* Strictly omit hints for Capstone & Exam labs */}
      {!hintsDisabled && (
        <div className={styles.briefSectionBox}>
          <div className={styles.sectionHead} data-tour="brief-hints">
            <span>Progressive Hint Ladder</span>
            {hintsData && <span className="muted mono">Unlocked: L{hintsData.level}</span>}
          </div>
          <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {hintsLoading && !hintsData && <p role="status">Loading hints…</p>}
            {hintsError && (
              <div role="alert">
                <p>Could not load hints. Please try again.</p>
                <button type="button" className={styles.toolBtn} onClick={onReloadHints}>
                  Retry loading hints
                </button>
              </div>
            )}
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
                    {lv.level === 4 && <p className="muted small">Solution summary</p>}
                    <Markdown text={lv.text} />
                    {lv.level === 4 && (
                      <Link href={`/labs/${encodeURIComponent(labId)}/writeup`}>
                        Open full writeup reader →
                      </Link>
                    )}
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
                          onClick={() => setConfirmEarly(true)}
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
              {noteLines} lines · Checked when saved
            </span>
            <button
              type="button"
              className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
              onClick={() => void saveNoteToPortal()}
              data-tour="brief-notes"
              disabled={
                savingNote ||
                !scratchpadReady ||
                !pendingJournal.ready ||
                alreadySaved ||
                Boolean(scratchpadConflict) ||
                scratchpadResolving ||
                (currentNoteUncertain && !currentNoteAllowed)
              }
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
          disabled={!scratchpadReady || scratchpadResolving}
          onChange={(e) => onChangeScratchpad(e.target.value)}
          placeholder={
            hintsDisabled
              ? 'Record endpoints, parameters, and findings here...'
              : 'Record endpoints, payloads, credentials, and hypotheses here. Drafts auto-save in your browser; save 3+ lines to unlock L3 hints.'
          }
        />
        {scratchpadConflict && (
          <div role="alert" style={{ padding: '8px 12px' }}>
            <p>
              Another tab changed this scratchpad. Keep both drafts, or choose one to replace the
              shared draft.
            </p>
            <p>Resolve this conflict before saving to the Journal.</p>
            <p>
              <strong>Other tab:</strong>
            </p>
            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {scratchpadConflict.other || '(empty)'}
            </pre>
            <p>
              <strong>Your draft:</strong>
            </p>
            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {scratchpadConflict.mine || '(empty)'}
            </pre>
            <div className="row">
              <button
                type="button"
                className={styles.toolBtn}
                disabled={scratchpadResolving}
                onClick={() => void onResolveScratchpadConflict('combine')}
              >
                Keep both drafts
              </button>
              <button
                type="button"
                className={styles.toolBtn}
                disabled={scratchpadResolving}
                onClick={() => void onResolveScratchpadConflict('mine')}
              >
                Use my draft
              </button>
              <button
                type="button"
                className={styles.toolBtn}
                disabled={scratchpadResolving}
                onClick={() => void onResolveScratchpadConflict('other')}
              >
                Use other draft
              </button>
            </div>
          </div>
        )}
        {(!crossTabSupported || scratchpadCoordinationError) && (
          <p className="form-err" role="alert">
            This browser cannot coordinate scratchpad edits between tabs. Use one tab at a time to
            avoid overwriting notes.
          </p>
        )}
        {scratchpadStorageError && (
          <p className="form-err" role="alert">
            The browser could not save this draft. Copy your notes before leaving this page or save
            them to the Journal.
          </p>
        )}
        {alreadySaved && (
          <p className="muted small">
            This exact note is already saved. Edit it to save a new entry.
          </p>
        )}
        {pendingJournal.storageError && (
          <p role="alert" className="form-err">
            This browser cannot remember pending Journal saves after a reload. Check your Journal
            before retrying.
          </p>
        )}
        {pendingJournal.idError && (
          <p role="alert" className="form-err">
            This browser cannot identify safe Journal retries. Check your Journal before trying
            again.
          </p>
        )}
        {currentNoteUncertain && !savingNote && (
          <p role="alert">
            Save result could not be confirmed. Check your Journal before trying again.
          </p>
        )}
        {currentNoteUncertain && !currentNoteAllowed && notesState === 'ready' && !alreadySaved && (
          <div role="alert" style={{ padding: '8px 12px' }}>
            <p>
              The Journal does not show this note yet. Another attempt could create a duplicate if
              the first save finishes later.
            </p>
            <button
              type="button"
              className={styles.toolBtn}
              onClick={() => setAllowedNotes((previous) => [...previous, scratchpad.trim()])}
            >
              Allow another attempt
            </button>
          </div>
        )}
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
        {notesState === 'loading' && <p role="status">Loading journal entries…</p>}
        {notesState === 'error' && (
          <div role="alert" style={{ padding: '8px 12px' }}>
            <p>Could not load journal entries. Please try again.</p>
            <button type="button" className={styles.toolBtn} onClick={onReloadNotes}>
              Retry loading journal
            </button>
          </div>
        )}
        {notesState === 'ready' && savedNotes.length === 0 && (
          <p className="muted small">No journal entries yet.</p>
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
            {(showAllNotes ? orderedNotes : orderedNotes.slice(0, 5)).map((n) => (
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
            {savedNotes.length > 5 && (
              <button
                type="button"
                className={styles.toolBtn}
                onClick={() => setShowAllNotes((v) => !v)}
              >
                {showAllNotes ? 'Show fewer entries' : 'Show all entries'}
              </button>
            )}
          </div>
        )}
      </div>
      <ConfirmDialog
        open={confirmEarly}
        title="Unlock L2 early?"
        description="An early unlock reduces the lab's base XP to 80% (rounded). You can cancel and wait until the normal unlock requirements are met."
        confirmLabel="Unlock L2 early"
        cancelLabel="Keep waiting"
        onCancel={() => setConfirmEarly(false)}
        onConfirm={() => {
          setConfirmEarly(false);
          void unlockHintLevel(2, { earlyUnlock: true });
        }}
      />
    </>
  );
});

export default BriefHintsPanel;
