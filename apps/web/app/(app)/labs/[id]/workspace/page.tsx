'use client';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import InlineError from '@/components/InlineError';
import Skeleton from '@/components/Skeleton';
import SpotlightTour from '@/components/SpotlightTour';
import BriefHintsPanel from '@/components/workspace/BriefHintsPanel';
import DecoderJwtPanel from '@/components/workspace/DecoderJwtPanel';
import HttpHistoryPanel from '@/components/workspace/HttpHistoryPanel';
import RepeaterWorkbench from '@/components/workspace/RepeaterWorkbench';
import VolleyPanel from '../../../../../components/workspace/VolleyPanel';
import { flipMethod } from '@/lib/bench';
import RadarPanel from '../../../../../components/workspace/RadarPanel';
import GatePanel from '../../../../../components/workspace/GatePanel';
import EchoPanel from '../../../../../components/workspace/EchoPanel';
import BenchExtras from '../../../../../components/workspace/BenchExtras';
import SolveCelebration from '@/components/workspace/SolveCelebration';
import TargetFramePane from '@/components/workspace/TargetFramePane';
import { FlagBannerStrip, WorkbenchTabStrip } from '@/components/workspace/WorkbenchTabStrip';
import WorkspaceTopBar from '@/components/workspace/WorkspaceTopBar';
import type { LeftTab } from '@/components/workspace/types';
import { useTrafficStream } from '@/components/workspace/useTrafficStream';
import { useWorkspaceController } from '@/components/workspace/useWorkspaceController';
import { useWorkspaceLayout } from '@/components/workspace/useWorkspaceLayout';
import { formatActionableError } from '@/lib/error-messages';
import { catalogFilterQuery, labNavigationQuery } from '@/lib/lab-catalog-navigation';
import { type TourStep, workspaceIntroTour, workspaceTour } from '@/lib/lab-tour';
import { DIFFICULTY_LABEL, type Difficulty, getTopicForLab } from '@/lib/topics';
import type { BillingMeResponse, Hints, LabDetail, Me } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { useSolvedWatch } from '@/lib/use-solved-watch';
import { useTour } from '@/lib/use-tour';
import styles from './workspace.module.css';

const DIFFICULTY_XP: Record<Difficulty, number> = {
  apprentice: 100,
  practitioner: 250,
  expert: 500,
};

export default function LabWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const lab = useApi<LabDetail>(`/labs/${id}`);
  const me = useApi<Me>('/me', true);
  const billing = useApi<BillingMeResponse>('/billing/me');
  const [examSolvedOverride, setExamSolvedOverride] = useState(false);
  const [examClosed, setExamClosed] = useState(false);
  const effectiveSolved = Boolean(lab.data?.solved) || examSolvedOverride;
  const ui = useWorkspaceLayout(id, me.data?.id, Boolean(lab.data), effectiveSolved);

  const isCapstone = lab.data?.mode === 'capstone';
  const hasExamSubmitContext = Boolean(
    ui.examContext.attemptId && ui.examContext.stageIndex !== null,
  );
  const isExamMode = Boolean(lab.data?.examMode) || hasExamSubmitContext || id.startsWith('stg_');
  const isMystery =
    !isExamMode &&
    !effectiveSolved &&
    (searchParams.get('mystery') === '1' || Boolean(lab.data?.mysteryMode));
  const detailHref = `/labs/${id}${labNavigationQuery(
    isMystery,
    catalogFilterQuery(searchParams.get('catalog') ?? ''),
  )}`;
  const isFreePlan = Boolean(
    me.data && me.data.role !== 'staff' && billing.data && billing.data.plan === 'free',
  );
  const hintsEnabled = Boolean(lab.data) && !isCapstone && !isExamMode && !isMystery;
  const hints = useApi<Hints>(hintsEnabled ? `/labs/${id}/hints` : null);
  const reloadHints = hints.reload;

  useEffect(() => {
    if (!hintsEnabled) return;
    const refreshHints = () => {
      if (document.visibilityState === 'visible') void reloadHints();
    };
    window.addEventListener('focus', refreshHints);
    document.addEventListener('visibilitychange', refreshHints);
    const timer = window.setInterval(refreshHints, 30_000);
    return () => {
      window.removeEventListener('focus', refreshHints);
      document.removeEventListener('visibilitychange', refreshHints);
      window.clearInterval(timer);
    };
  }, [hintsEnabled, reloadHints]);

  useSolvedWatch(id, Boolean(lab.data?.launchable) && !effectiveSolved && !isExamMode, () => {
    void lab.reload();
    void hints.reload();
  });

  const setPathRef = useRef<(path: string) => void>(() => {});
  const traffic = useTrafficStream({
    labId: id,
    launchable: Boolean(lab.data?.launchable) && !examClosed,
    isExamMode,
    onIframePathChange: useCallback((p: string) => setPathRef.current(p), []),
  });

  const [gateCount, setGateCount] = useState(0);
  const { setActiveTab, setMobilePane } = ui;
  const showGate = useCallback(() => {
    setActiveTab('gate');
    setMobilePane('tools');
  }, [setActiveTab, setMobilePane]);

  const handleExamStageSolved = useCallback(({ passed }: { passed: boolean }) => {
    setExamSolvedOverride(true);
    if (passed) setExamClosed(true);
  }, []);

  const labMeta = lab.data ? getTopicForLab(lab.data) : null;
  const defaultXp = labMeta ? DIFFICULTY_XP[labMeta.difficulty] : 100;

  const ctrl = useWorkspaceController({
    labId: id,
    sessionScope: ui.sessionScope,
    launchable: Boolean(lab.data?.launchable) && !examClosed,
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

  // Not during an exam: its clock is running.
  const tour = useTour(
    'workspace',
    Boolean(lab.data) &&
      !isExamMode &&
      Boolean(
        ctrl.launchUrl || (ctrl.launchError && ctrl.launchError.code !== 'rules_not_accepted'),
      ) &&
      !ctrl.celebration,
  );
  const tourSteps = useMemo(
    () => (tour.manual ? workspaceTour(ui.isMobile) : workspaceIntroTour(ui.isMobile)),
    [tour.manual, ui.isMobile],
  );
  const viewBeforeTour = useRef<Pick<typeof ui, 'activeTab' | 'mobilePane' | 'layoutMode'> | null>(
    null,
  );
  const showTourStep = (step: TourStep) => {
    viewBeforeTour.current ??= {
      activeTab: ui.activeTab,
      mobilePane: ui.mobilePane,
      layoutMode: ui.layoutMode,
    };
    if (!step.pane) return;
    ui.setMobilePane(step.pane);
    if (step.tab) ui.setActiveTab(step.tab);
    if (ui.layoutMode === (step.pane === 'target' ? 'tools' : 'app')) ui.applyLayoutPreset('split');
  };
  const closeTour = () => {
    const before = viewBeforeTour.current;
    viewBeforeTour.current = null;
    if (before) {
      ui.setActiveTab(before.activeTab);
      ui.setMobilePane(before.mobilePane);
      if (before.layoutMode !== ui.layoutMode) ui.applyLayoutPreset(before.layoutMode);
    }
    tour.close();
  };

  const handleSubmitFlag = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      void ctrl.submitFlagToken(ctrl.flagInput);
    },
    [ctrl],
  );

  function openTargetRequestInForge() {
    if (!ui.isMobile && ui.layoutMode === 'app') ui.applyLayoutPreset('split');
    ctrl.handleSendCurrentTargetToRepeater();
  }

  if (!me.data?.id) {
    if (me.error) {
      const actionable = formatActionableError({
        status: me.error.status,
        code: me.error.code,
        message: me.error.message,
        traceId: me.error.traceId,
      });
      return (
        <div className={styles.shell}>
          <div style={{ padding: 24, maxWidth: 640 }}>
            <InlineError
              message={actionable.what}
              actionable={actionable}
              onRetry={me.reload}
              retryLabel="Retry account"
            />
          </div>
        </div>
      );
    }
    return (
      <div
        className={styles.shell}
        role="status"
        aria-label="Loading learner account"
        aria-busy="true"
      >
        <div style={{ padding: 24, maxWidth: 720 }}>
          <p>Loading your account before opening the workspace…</p>
          <Skeleton lines={4} />
        </div>
      </div>
    );
  }

  if (lab.loading && !lab.data) {
    return (
      <div className={styles.shell} aria-busy="true" aria-label="Loading lab workspace">
        <div style={{ padding: 24, maxWidth: 720 }}>
          <Skeleton lines={4} />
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
            <Link href={detailHref} className="link-arrow">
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
    : isMystery
      ? 'Mystery lab challenge'
      : isCapstone
        ? `Capstone: ${titleEn ?? d.title}`
        : (titleEn ?? d.title);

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
        detailHref={detailHref}
        displayTitle={displayTitle}
        difficultyLabel={isMystery ? undefined : DIFFICULTY_LABEL[difficulty]}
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
        onOpenGuide={isExamMode ? undefined : tour.start}
      />

      <nav
        className={styles.mobileNavBar}
        aria-label="Mobile workspace sections"
        data-tour="ws-panes"
      >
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
            data-tour={pane === 'brief' ? 'tab-brief' : undefined}
            aria-pressed={ui.mobilePane === pane}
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
              streamMode={traffic.streamMode}
              effectiveCookieNames={ctrl.effectiveCookieNames}
              isMobile={ui.isMobile}
              mobilePane={ui.mobilePane}
              gateCount={gateCount}
            />

            <div className={styles.tabBody}>
              <div hidden={effectiveLeftTab !== 'history'} style={{ height: '100%', minHeight: 0 }}>
                <HttpHistoryPanel
                  history={traffic.history}
                  isExamMode={isExamMode}
                  selectedHistoryKey={traffic.selectedHistoryKey}
                  onSelectHistoryKey={traffic.setSelectedHistoryKey}
                  capturePaused={traffic.capturePaused}
                  streamMode={traffic.streamMode}
                  onToggleCapturePaused={traffic.toggleCapturePaused}
                  onClearHistory={() => void traffic.clearHistory()}
                  clearError={traffic.clearError}
                  clearing={traffic.clearing}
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
              </div>

              <div
                hidden={effectiveLeftTab !== 'gate'}
                style={{ height: '100%', minHeight: 0 }}
                data-tour="gate-panel"
              >
                <GatePanel
                  labId={id}
                  onHeld={showGate}
                  onCountChange={setGateCount}
                  onSendToForge={ctrl.openRawInForge}
                />
              </div>

              <div hidden={effectiveLeftTab !== 'radar'} style={{ height: '100%', minHeight: 0 }}>
                <RadarPanel
                  labId={id}
                  history={traffic.history}
                  getForgeRequest={ctrl.getForgeRequest}
                  onSendToForge={ctrl.openRawInForge}
                />
              </div>

              {/* Stays mounted so a running volley survives switching tabs. */}
              <div hidden={effectiveLeftTab !== 'volley'} style={{ height: '100%', minHeight: 0 }}>
                <VolleyPanel
                  labId={id}
                  isExamMode={isExamMode}
                  isFreePlan={isFreePlan}
                  getForgeRequest={ctrl.getForgeRequest}
                  onGetSyncedCallerCookies={ctrl.getSyncedCallerCookies}
                  onUpdateActiveCookies={ctrl.setActiveCookies}
                  onOpenInForge={ctrl.loadHistoryIntoRepeater}
                  onSubmitDetectedFlag={(flag) => {
                    ctrl.setFlagInput(flag);
                    void ctrl.submitFlagToken(flag);
                  }}
                />
              </div>

              {effectiveLeftTab === 'echo' && <EchoPanel labId={id} />}

              {effectiveLeftTab === 'repeater' && (
                <RepeaterWorkbench
                  sessionScope={ui.sessionScope}
                  launchUrl={ctrl.launchUrl}
                  isExamMode={isExamMode}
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
                  forgeStorageError={ctrl.forgeStorageError}
                  forgeReadError={ctrl.forgeReadError}
                  onChangeRawRequestText={ctrl.setRawRequestText}
                  sending={ctrl.sending}
                  proxyError={ctrl.proxyError}
                  onSendProxy={(opts) => void ctrl.handleSendProxy(opts)}
                  effectiveCookieNames={ctrl.effectiveCookieNames}
                  onSyncTargetCookies={ctrl.syncTargetCookies}
                  currentEntry={ctrl.currentEntry}
                  diffBaseEntry={ctrl.diffBaseEntry}
                  responseView={ctrl.responseView}
                  onChangeResponseView={ctrl.setResponseView}
                  onSendToDecoder={ui.sendToDecoder}
                  submittingFlag={ctrl.submittingFlag}
                  onSubmitDetectedFlag={(flag) => {
                    ctrl.setFlagInput(flag);
                    void ctrl.submitFlagToken(flag);
                  }}
                  onOpenVolley={() => ui.setActiveTab('volley')}
                  onFlipMethod={() => ctrl.openRawInForge(flipMethod(ctrl.getForgeRequest()))}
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
                  extras={
                    <BenchExtras
                      labId={id}
                      history={traffic.history}
                      input={ui.decoderInput}
                      onOutput={ui.setDecoderOutput}
                      onError={ui.setDecoderError}
                      getForgeRequest={ctrl.getForgeRequest}
                      labBase={(ctrl.launchUrl ?? '').split('/enter')[0]}
                    />
                  }
                />
              )}

              {effectiveLeftTab === 'brief' && (
                <BriefHintsPanel
                  userId={me.data?.id}
                  labId={d.id}
                  brief={
                    isMystery
                      ? 'Explore the target, map its attack surface, and submit your personal flag.'
                      : d.brief
                  }
                  solved={effectiveSolved}
                  replayMode={ctrl.replayMode}
                  isCapstone={isCapstone}
                  isExamMode={isExamMode}
                  isMystery={isMystery}
                  hintsData={ctrl.resetBusy ? null : hints.data}
                  hintsLoading={ctrl.resetBusy || hints.loading}
                  hintsError={Boolean(hints.error)}
                  onReloadHints={() => void hints.reload()}
                  scratchpad={ui.scratchpad}
                  scratchpadReady={ui.scratchpadReady}
                  scratchpadStorageError={ui.scratchpadStorageError}
                  scratchpadConflict={ui.scratchpadConflict}
                  onResolveScratchpadConflict={ui.resolveScratchpadConflict}
                  scratchpadResolving={ui.scratchpadResolving}
                  scratchpadCoordinationError={ui.scratchpadCoordinationError}
                  onChangeScratchpad={ui.setScratchpad}
                  savedNotes={ui.savedNotes}
                  notesState={ui.notesState}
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
          reportHref={isExamMode ? undefined : `${detailHref}#report-lab`}
          launchUrl={ctrl.launchUrl}
          iframeSrc={ctrl.iframeSrc}
          iframeKey={ctrl.iframeKey}
          companionTarget={ctrl.companionTarget}
          iframePathLabel={ctrl.iframePathLabel}
          launching={ctrl.launching || ctrl.resetBusy}
          launchError={ctrl.launchError}
          isDragging={ui.isDragging}
          onNavigateCompanion={ctrl.navigateIframe}
          onNavigatePath={ctrl.navigateToPath}
          onSendCurrentToRepeater={openTargetRequestInForge}
          onReloadIframe={ctrl.reloadIframe}
          onRetryLaunch={() => void ctrl.initializeLabFrame({ force: true })}
        />
      </div>

      <ConfirmDialog
        open={ctrl.resetOpen}
        title="Reset this lab?"
        description="Restores a clean starting state and clears your Forge cookie jar for this lab."
        bullets={[
          'Resets your current session state and attempt counters for this lab only.',
          'Keeps your account, solved labs, first-open date, Journal, and browser scratchpad draft intact.',
          'Resets activity time and wrong attempts; some unsolved hint levels may lock again.',
        ]}
        confirmLabel="Reset lab"
        cancelLabel="Cancel"
        tone="danger"
        busy={ctrl.resetBusy}
        onConfirm={() => void ctrl.handleConfirmReset()}
        onCancel={() => ctrl.setResetOpen(false)}
      />

      {tour.open && <SpotlightTour steps={tourSteps} onStep={showTourStep} onClose={closeTour} />}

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
