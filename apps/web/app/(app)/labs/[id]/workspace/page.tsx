'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import InlineError from '@/components/InlineError';
import ProPaywallCard from '@/components/ProPaywallCard';
import Skeleton from '@/components/Skeleton';
import BriefHintsPanel from '@/components/workspace/BriefHintsPanel';
import DecoderJwtPanel from '@/components/workspace/DecoderJwtPanel';
import HttpHistoryPanel from '@/components/workspace/HttpHistoryPanel';
import RepeaterWorkbench from '@/components/workspace/RepeaterWorkbench';
import SolveCelebration from '@/components/workspace/SolveCelebration';
import TargetFramePane from '@/components/workspace/TargetFramePane';
import { FlagBannerStrip, WorkbenchTabStrip } from '@/components/workspace/WorkbenchTabStrip';
import WorkspaceTopBar from '@/components/workspace/WorkspaceTopBar';
import type { LeftTab } from '@/components/workspace/types';
import { useTrafficStream } from '@/components/workspace/useTrafficStream';
import { useWorkspaceController } from '@/components/workspace/useWorkspaceController';
import { useWorkspaceLayout } from '@/components/workspace/useWorkspaceLayout';
import { formatActionableError } from '@/lib/error-messages';
import { DIFFICULTY_LABEL, type Difficulty, getTopicForLab } from '@/lib/topics';
import type { BillingMeResponse, Hints, LabDetail, Me } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import styles from './workspace.module.css';

const DIFFICULTY_XP: Record<Difficulty, number> = {
  apprentice: 100,
  practitioner: 250,
  expert: 500,
};

export default function LabWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const lab = useApi<LabDetail>(`/labs/${id}`);
  const me = useApi<Me>('/me');
  const billing = useApi<BillingMeResponse>('/billing/me');
  const [examSolvedOverride, setExamSolvedOverride] = useState(false);
  const [examClosed, setExamClosed] = useState(false);
  const effectiveSolved = Boolean(lab.data?.solved) || examSolvedOverride;
  const ui = useWorkspaceLayout(id, Boolean(lab.data), effectiveSolved);

  const isCapstone = lab.data?.mode === 'capstone';
  const hasExamSubmitContext = Boolean(
    ui.examContext.attemptId && ui.examContext.stageIndex !== null,
  );
  const isExamMode = Boolean(lab.data?.examMode) || hasExamSubmitContext || id.startsWith('stg_');
  const isProLocked = Boolean(lab.data?.proLocked && !effectiveSolved && !isExamMode);
  const isFreePlan = Boolean(
    me.data && me.data.role !== 'staff' && billing.data && billing.data.plan === 'free',
  );
  const hints = useApi<Hints>(
    lab.data && !isCapstone && !isExamMode && !isProLocked ? `/labs/${id}/hints` : null,
  );

  const setPathRef = useRef<(path: string) => void>(() => {});
  const traffic = useTrafficStream({
    labId: id,
    launchable: Boolean(lab.data?.launchable) && !examClosed && !isProLocked,
    isExamMode,
    onIframePathChange: useCallback((p: string) => setPathRef.current(p), []),
  });

  const handleExamStageSolved = useCallback(({ passed }: { passed: boolean }) => {
    setExamSolvedOverride(true);
    if (passed) setExamClosed(true);
  }, []);

  const labMeta = lab.data ? getTopicForLab(lab.data) : null;
  const defaultXp = labMeta ? DIFFICULTY_XP[labMeta.difficulty] : 100;

  const ctrl = useWorkspaceController({
    labId: id,
    launchable: Boolean(lab.data?.launchable) && !examClosed && !isProLocked,
    solved: effectiveSolved,
    defaultXp,
    activeTab: ui.activeTab,
    isCapstone,
    isExamMode,
    examAttemptId: ui.examContext.attemptId,
    examStageIndex: ui.examContext.stageIndex,
    history: traffic.history,
    capturePaused: traffic.capturePaused,
    sseConnected: traffic.sseConnected,
    pollTraffic: traffic.pollTraffic,
    resetLocalHistory: traffic.resetLocalHistory,
    reloadLab: lab.reload,
    reloadHints: hints.reload,
    onExamStageSolved: handleExamStageSolved,
    setActiveTab: ui.setActiveTab,
    setMobilePane: ui.setMobilePane,
  });
  setPathRef.current = ctrl.setIframePathLabel;

  const handleSubmitFlag = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      void ctrl.submitFlagToken(ctrl.flagInput);
    },
    [ctrl],
  );

  if (lab.loading && !lab.data) {
    return (
      <div className={styles.shell} aria-busy="true" aria-label="Loading lab workspace">
        <div style={{ padding: 24, maxWidth: 720 }}>
          <Skeleton lines={4} />
        </div>
      </div>
    );
  }

  if (lab.error?.status === 403 && lab.error?.code === 'pro_required') {
    return (
      <div className={styles.shell}>
        <div className={styles.paywallCenter}>
          <ProPaywallCard />
        </div>
      </div>
    );
  }

  if (lab.error || !lab.data) {
    const actionable = formatActionableError({
      status: lab.error?.status ?? 404,
      code: lab.error?.code,
      message: lab.error?.message,
      traceId: lab.error?.traceId,
    });
    return (
      <div className={styles.shell}>
        <div style={{ padding: 24, maxWidth: 640 }}>
          <InlineError
            message={actionable.what}
            actionable={actionable}
            onRetry={lab.reload}
            retryLabel="Retry workspace"
          />
          <p style={{ marginTop: 14 }}>
            <Link href={`/labs/${id}`} className="link-arrow">
              ← Back to Lab
            </Link>
          </p>
        </div>
      </div>
    );
  }

  const d = lab.data;
  const { difficulty, titleEn } = getTopicForLab(d);
  const displayTitle = isExamMode
    ? 'Active Exam Target'
    : isCapstone
      ? `Capstone: ${titleEn ?? d.title}`
      : (titleEn ?? d.title);

  if (isProLocked) {
    return (
      <div className={styles.shell}>
        <div className={styles.paywallCenter}>
          <ProPaywallCard labTitle={displayTitle} />
        </div>
      </div>
    );
  }

  const showLeft = ui.isMobile ? ui.mobilePane !== 'target' : ui.layoutMode !== 'app';
  const showRight = ui.isMobile ? ui.mobilePane === 'target' : ui.layoutMode !== 'tools';
  const isBottomDock = !ui.isMobile && ui.layoutMode === 'bottom';
  const effectiveLeftTab: LeftTab = ui.isMobile
    ? ui.mobilePane === 'brief'
      ? 'brief'
      : ui.activeTab === 'brief'
        ? 'history'
        : ui.activeTab
    : ui.activeTab;

  const leftPaneStyle: React.CSSProperties =
    ui.isMobile || ui.layoutMode === 'tools'
      ? { flex: '1 1 0', width: '100%', height: '100%' }
      : isBottomDock
        ? { flex: '1 1 0', width: '100%' }
        : { flex: `0 0 ${ui.splitPercent}%`, height: '100%' };

  const rightPaneStyle: React.CSSProperties =
    ui.isMobile || ui.layoutMode === 'app'
      ? { flex: '1 1 0', width: '100%', height: '100%' }
      : isBottomDock
        ? { flex: `0 0 ${ui.bottomSplitPercent}%`, width: '100%' }
        : { flex: '1 1 0', height: '100%' };

  const shellDragClass = ui.isDragging
    ? isBottomDock
      ? styles.shellDraggingRow
      : styles.shellDraggingCol
    : '';

  return (
    <div className={`${styles.shell} ${shellDragClass}`}>
      <WorkspaceTopBar
        labId={id}
        displayTitle={displayTitle}
        difficultyLabel={DIFFICULTY_LABEL[difficulty]}
        solved={effectiveSolved}
        replayMode={ctrl.replayMode}
        isExamMode={isExamMode}
        examAttemptId={ui.examContext.attemptId}
        layoutMode={ui.layoutMode}
        onSelectLayout={ui.applyLayoutPreset}
        resetBusy={ctrl.resetBusy}
        onOpenReset={() => ctrl.setResetOpen(true)}
        launchUrl={ctrl.launchUrl}
        flagInput={ctrl.flagInput}
        onChangeFlagInput={ctrl.setFlagInput}
        submittingFlag={ctrl.submittingFlag}
        onSubmitFlag={handleSubmitFlag}
        onMobileStatusClick={ui.isMobile ? () => ui.setMobilePane('brief') : undefined}
      />

      <nav className={styles.mobileNavBar} aria-label="Mobile workspace sections">
        {(
          [
            ['target', 'Target App'],
            ['tools', `HTTP Tools (${traffic.history.length})`],
            ['brief', 'Brief & Flag'],
          ] as const
        ).map(([pane, label]) => (
          <button
            key={pane}
            type="button"
            className={`${styles.mobileNavBtn} ${ui.mobilePane === pane ? styles.mobileNavBtnActive : ''}`}
            onClick={() => {
              ui.setMobilePane(pane);
              if (pane === 'tools' && ui.activeTab === 'brief') ui.setActiveTab('history');
            }}
          >
            {label}
          </button>
        ))}
      </nav>

      {ctrl.flagBanner && (
        <FlagBannerStrip banner={ctrl.flagBanner} onDismiss={() => ctrl.setFlagBanner(null)} />
      )}

      <div
        className={`${styles.splitRoot} ${isBottomDock ? styles.splitRootBottom : ''}`}
        ref={ui.splitRef}
      >
        {showLeft && (
          <section
            className={styles.leftPane}
            style={leftPaneStyle}
            aria-label="Security workbench"
          >
            <WorkbenchTabStrip
              activeTab={ui.activeTab}
              effectiveLeftTab={effectiveLeftTab}
              onSelectTab={ui.setActiveTab}
              historyCount={traffic.history.length}
              capturePaused={traffic.capturePaused}
              sseConnected={traffic.sseConnected}
              effectiveCookieNames={ctrl.effectiveCookieNames}
              isMobile={ui.isMobile}
              mobilePane={ui.mobilePane}
            />

            <div className={styles.tabBody}>
              {effectiveLeftTab === 'history' && (
                <HttpHistoryPanel
                  history={traffic.history}
                  isExamMode={isExamMode}
                  selectedHistoryKey={traffic.selectedHistoryKey}
                  onSelectHistoryKey={traffic.setSelectedHistoryKey}
                  capturePaused={traffic.capturePaused}
                  streamMode={traffic.streamMode}
                  onToggleCapturePaused={traffic.toggleCapturePaused}
                  onClearHistory={() => void traffic.clearHistory()}
                  inspectorLayout={ui.inspectorLayout}
                  onChangeInspectorLayout={ui.setInspectorLayout}
                  onSendToRepeater={ctrl.loadHistoryIntoRepeater}
                  onUseAsDiffBaseline={(entry) => {
                    ctrl.setDiffBaseEntry(entry);
                    ctrl.setResponseView('diff');
                    ui.setActiveTab('repeater');
                  }}
                  onSendToDecoder={ui.sendToDecoder}
                  submittingFlag={ctrl.submittingFlag}
                  onSubmitDetectedFlag={(flag) => {
                    ctrl.setFlagInput(flag);
                    void ctrl.submitFlagToken(flag);
                  }}
                />
              )}

              {effectiveLeftTab === 'repeater' && (
                <RepeaterWorkbench
                  labId={id}
                  launchUrl={ctrl.launchUrl}
                  solved={effectiveSolved}
                  isExamMode={isExamMode}
                  isFreePlan={isFreePlan}
                  repeaterMode={ctrl.repeaterMode}
                  onSwitchRepeaterMode={ctrl.switchRepeaterMode}
                  method={ctrl.method}
                  onChangeMethod={ctrl.setMethod}
                  reqPath={ctrl.reqPath}
                  onChangeReqPath={ctrl.setReqPath}
                  headerRows={ctrl.headerRows}
                  onChangeHeaderRows={ctrl.setHeaderRows}
                  reqBody={ctrl.reqBody}
                  onChangeReqBody={ctrl.setReqBody}
                  rawRequestText={ctrl.rawRequestText}
                  onChangeRawRequestText={ctrl.setRawRequestText}
                  sending={ctrl.sending}
                  proxyError={ctrl.proxyError}
                  onClearProxyError={ctrl.clearProxyError}
                  onSendProxy={(opts) => void ctrl.handleSendProxy(opts)}
                  effectiveCookieNames={ctrl.effectiveCookieNames}
                  onGetSyncedCallerCookies={ctrl.getSyncedCallerCookies}
                  onSyncTargetCookies={ctrl.syncTargetCookies}
                  currentEntry={ctrl.currentEntry}
                  diffBaseEntry={ctrl.diffBaseEntry}
                  onSelectEntry={(entry) => {
                    if (ctrl.currentEntry) ctrl.setDiffBaseEntry(ctrl.currentEntry);
                    ctrl.setCurrentEntry(entry);
                  }}
                  onUpdateActiveCookies={ctrl.setActiveCookies}
                  responseView={ctrl.responseView}
                  onChangeResponseView={ctrl.setResponseView}
                  onSendToDecoder={ui.sendToDecoder}
                  submittingFlag={ctrl.submittingFlag}
                  onSubmitDetectedFlag={(flag) => {
                    ctrl.setFlagInput(flag);
                    void ctrl.submitFlagToken(flag);
                  }}
                />
              )}

              {effectiveLeftTab === 'decoder' && (
                <DecoderJwtPanel
                  decoderInput={ui.decoderInput}
                  onChangeDecoderInput={ui.setDecoderInput}
                  decoderOutput={ui.decoderOutput}
                  onChangeDecoderOutput={ui.setDecoderOutput}
                  decoderError={ui.decoderError}
                  onChangeDecoderError={ui.setDecoderError}
                  jwtInput={ui.jwtInput}
                  onChangeJwtInput={ui.setJwtInput}
                />
              )}

              {effectiveLeftTab === 'brief' && (
                <BriefHintsPanel
                  labId={d.id}
                  brief={d.brief}
                  solved={effectiveSolved}
                  replayMode={ctrl.replayMode}
                  isCapstone={isCapstone}
                  isExamMode={isExamMode}
                  hintsData={hints.data}
                  onReloadHints={() => void hints.reload()}
                  scratchpad={ui.scratchpad}
                  onChangeScratchpad={ui.setScratchpad}
                  savedNotes={ui.savedNotes}
                  onReloadNotes={ui.loadNotes}
                  isMobile={ui.isMobile}
                  flagInput={ctrl.flagInput}
                  onChangeFlagInput={ctrl.setFlagInput}
                  submittingFlag={ctrl.submittingFlag}
                  onSubmitFlag={handleSubmitFlag}
                  onOpenReset={() => ctrl.setResetOpen(true)}
                  resetBusy={ctrl.resetBusy}
                />
              )}
            </div>
          </section>
        )}

        {!ui.isMobile && showLeft && showRight && (
          <div
            role="separator"
            aria-orientation={isBottomDock ? 'horizontal' : 'vertical'}
            aria-label="Resize workspace panes"
            className={`${styles.divider} ${isBottomDock ? styles.dividerHorizontal : ''} ${ui.isDragging ? styles.dividerActive : ''}`}
            onPointerDown={(e) => {
              e.preventDefault();
              ui.setIsDragging(true);
            }}
          />
        )}

        <TargetFramePane
          style={showRight ? rightPaneStyle : { display: 'none' }}
          displayTitle={displayTitle}
          launchUrl={ctrl.launchUrl}
          iframeSrc={ctrl.iframeSrc}
          iframeKey={ctrl.iframeKey}
          companionTarget={ctrl.companionTarget}
          iframePathLabel={ctrl.iframePathLabel}
          launching={ctrl.launching}
          launchError={ctrl.launchError}
          launchErrorCode={ctrl.launchErrorCode}
          launchProRequired={ctrl.launchProRequired}
          isDragging={ui.isDragging}
          onNavigateCompanion={ctrl.navigateIframe}
          onNavigatePath={ctrl.navigateToPath}
          onSendCurrentToRepeater={ctrl.handleSendCurrentTargetToRepeater}
          onReloadIframe={ctrl.reloadIframe}
          onRetryLaunch={() => void ctrl.initializeLabFrame({ force: true })}
        />
      </div>

      <ConfirmDialog
        open={ctrl.resetOpen}
        title="Reset this lab?"
        description="Restores a clean starting state and clears your Repeater cookie jar for this lab."
        bullets={[
          'Resets your current session state and attempt counters for this lab only.',
          'Keeps your account, solved labs, and browser scratchpad draft intact.',
        ]}
        confirmLabel="Reset lab"
        cancelLabel="Cancel"
        tone="danger"
        busy={ctrl.resetBusy}
        onConfirm={() => void ctrl.handleConfirmReset()}
        onCancel={() => ctrl.setResetOpen(false)}
      />

      {ctrl.celebration && (
        <SolveCelebration
          labId={id}
          labTitle={displayTitle}
          flag={ctrl.celebration.flag}
          xpEarned={ctrl.celebration.xpEarned}
          onDismiss={ctrl.dismissCelebration}
        />
      )}
    </div>
  );
}
