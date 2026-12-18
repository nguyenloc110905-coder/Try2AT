'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, api, resetLab, sendLabProxyRequest, submitExamFlag } from '@/lib/api';
import { formatRawHttpRequest, parseRawHttpRequest } from '@/lib/decoder';
import { formatActionableError, formatWrongFlagMessage } from '@/lib/error-messages';
import type { LabProxyMethod, LabProxyResponse } from '@/lib/types';
import {
  COMPANION_TARGETS,
  extractLabBaseFromLaunchUrl,
  getEffectiveCookieNames,
  headerMapToRows,
  normalizeLoopbackForIframe,
  rowsToHeaderMap,
  type CompanionTarget,
  type FlagBannerState,
  type HeaderRow,
  type HistoryEntry,
  type LeftTab,
  type MobilePane,
  type RepeaterEditorMode,
  type ResponseViewMode,
} from './types';

export interface UseWorkspaceControllerOptions {
  labId: string;
  launchable: boolean;
  isCapstone: boolean;
  isExamMode: boolean;
  examAttemptId: string | null;
  examStageIndex: number | null;
  history: HistoryEntry[];
  capturePaused: boolean;
  sseConnected: boolean;
  pollTraffic: () => Promise<void>;
  resetLocalHistory: () => void;
  reloadLab: () => void;
  reloadHints: () => void;
  onExamStageSolved?: (result: { passed: boolean }) => void;
  setActiveTab: (tab: LeftTab) => void;
  setMobilePane: (pane: MobilePane) => void;
}

export function useWorkspaceController(opts: UseWorkspaceControllerOptions) {
  const {
    labId,
    launchable,
    isCapstone,
    isExamMode,
    examAttemptId,
    examStageIndex,
    history,
    capturePaused,
    sseConnected,
    pollTraffic,
    resetLocalHistory,
    reloadLab,
    reloadHints,
    onExamStageSolved,
    setActiveTab,
    setMobilePane,
  } = opts;
  const isOpaqueExamStage = isExamMode || labId.startsWith('stg_');

  // Target iframe state (guard ensures background refreshes never reset active lab iframe session)
  const [launchUrl, setLaunchUrl] = useState<string | null>(null);
  const [iframeSrc, setIframeSrc] = useState<string | null>(null);
  const [iframeKey, setIframeKey] = useState(0);
  const [companionTarget, setCompanionTarget] = useState<CompanionTarget>('app');
  const [iframePathLabel, setIframePathLabel] = useState('/');
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const initializedLabRef = useRef<string | null>(null);
  const launchingRef = useRef(false);

  // Flag & reset state
  const [flagInput, setFlagInput] = useState('');
  const [submittingFlag, setSubmittingFlag] = useState(false);
  const [flagBanner, setFlagBanner] = useState<FlagBannerState | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  // Repeater state
  const [repeaterMode, setRepeaterMode] = useState<RepeaterEditorMode>('raw');
  const [method, setMethod] = useState<LabProxyMethod>('GET');
  const [reqPath, setReqPath] = useState('/');
  const [headerRows, setHeaderRows] = useState<HeaderRow[]>([
    { id: 'hdr-accept', key: 'Accept', value: 'application/json, text/html' },
  ]);
  const [reqBody, setReqBody] = useState('');
  const [rawRequestText, setRawRequestText] = useState(() =>
    formatRawHttpRequest('GET', '/', { Accept: 'application/json, text/html' }, ''),
  );
  const [sending, setSending] = useState(false);
  const [proxyError, setProxyError] = useState<string | null>(null);
  const [activeCookies, setActiveCookies] = useState<Array<{ name: string; value: string }>>([]);
  const [currentEntry, setCurrentEntry] = useState<HistoryEntry | null>(null);
  const [diffBaseEntry, setDiffBaseEntry] = useState<HistoryEntry | null>(null);
  const [responseView, setResponseView] = useState<ResponseViewMode>('raw');

  const initializeLabFrame = useCallback(
    async (initOpts?: { fresh?: boolean; force?: boolean }) => {
      const force = Boolean(initOpts?.force || initOpts?.fresh);
      if (!force && initializedLabRef.current === labId) return;
      if (launchingRef.current) return;
      launchingRef.current = true;
      setLaunching(true);
      setLaunchError(null);
      try {
        const res = await api<{ url: string }>(`/labs/${labId}/launch`, {
          method: 'POST',
          body: {},
        });
        const normalized = normalizeLoopbackForIframe(res.url);
        let targetSrc = normalized;
        if (initOpts?.fresh) {
          try {
            const parsed = new URL(normalized);
            parsed.searchParams.set('fresh', '1');
            targetSrc = parsed.toString();
          } catch {
            // Keep normalized URL if parsing fails
          }
        }
        initializedLabRef.current = labId;
        setLaunchUrl(normalized);
        setIframeSrc(targetSrc);
        setCompanionTarget('app');
        setIframePathLabel('/');
        setIframeKey((k) => k + 1);
      } catch (e) {
        setLaunchError((e as ApiError).message || 'Unable to launch target lab environment.');
      } finally {
        launchingRef.current = false;
        setLaunching(false);
      }
    },
    [labId],
  );

  useEffect(() => {
    if (
      launchable &&
      initializedLabRef.current !== labId &&
      !launchingRef.current &&
      !launchError
    ) {
      void initializeLabFrame();
    }
  }, [labId, launchable, launchError, initializeLabFrame]);

  const reloadIframe = useCallback(() => {
    if (!iframeSrc) return;
    const base = launchUrl ? extractLabBaseFromLaunchUrl(launchUrl) : null;
    if (base) {
      const safePath = iframePathLabel.startsWith('/') ? iframePathLabel : '/';
      setIframeSrc(`${base}${safePath}`);
    }
    setIframeKey((k) => k + 1);
  }, [iframeSrc, launchUrl, iframePathLabel]);

  const navigateIframe = useCallback(
    (target: CompanionTarget) => {
      if (!launchUrl) return;
      const base = extractLabBaseFromLaunchUrl(launchUrl);
      const meta = COMPANION_TARGETS.find((t) => t.key === target);
      if (!base || !meta) return;
      setCompanionTarget(target);
      setIframePathLabel(meta.relPath);
      setIframeSrc(`${base}${meta.relPath}`);
      setIframeKey((k) => k + 1);
    },
    [launchUrl],
  );

  const switchRepeaterMode = useCallback(
    (nextMode: RepeaterEditorMode) => {
      if (nextMode === repeaterMode) return;
      setProxyError(null);
      if (nextMode === 'raw') {
        setRawRequestText(
          formatRawHttpRequest(method, reqPath.trim() || '/', rowsToHeaderMap(headerRows), reqBody),
        );
        setRepeaterMode('raw');
      } else {
        const parsed = parseRawHttpRequest(rawRequestText);
        if (parsed.error) return setProxyError(parsed.error);
        setMethod(parsed.method);
        setReqPath(parsed.path);
        setHeaderRows(headerMapToRows(parsed.headers));
        setReqBody(parsed.body);
        setRepeaterMode('form');
      }
    },
    [repeaterMode, method, reqPath, headerRows, reqBody, rawRequestText],
  );

  const handleSendProxy = useCallback(
    async (sendOpts?: { resetCookies?: boolean }) => {
      setSending(true);
      setProxyError(null);
      try {
        let payload: Parameters<typeof sendLabProxyRequest>[1];
        if (repeaterMode === 'raw') {
          const parsed = parseRawHttpRequest(rawRequestText);
          if (parsed.error) {
            setProxyError(parsed.error);
            setSending(false);
            return;
          }
          setMethod(parsed.method);
          setReqPath(parsed.path);
          setHeaderRows(headerMapToRows(parsed.headers));
          setReqBody(parsed.body);
          payload = {
            rawRequest: rawRequestText,
            ...(sendOpts?.resetCookies ? { resetCookies: true } : {}),
          };
        } else {
          const cleanPath = reqPath.trim() || '/';
          const headersMap = rowsToHeaderMap(headerRows);
          setRawRequestText(formatRawHttpRequest(method, cleanPath, headersMap, reqBody));
          payload = {
            method,
            path: cleanPath,
            headers: headersMap,
            body: method === 'GET' || method === 'HEAD' ? undefined : reqBody,
            ...(sendOpts?.resetCookies ? { resetCookies: true } : {}),
          };
        }

        const res: LabProxyResponse = await sendLabProxyRequest(labId, payload);
        setActiveCookies(res.cookies);
        const seq = (history[history.length - 1]?.seq ?? 0) + 1;
        const entry: HistoryEntry = {
          key: `rep-${Date.now()}-${seq}`,
          seq,
          ts: Date.now(),
          source: 'repeater',
          method: res.request.method,
          path: res.request.path,
          requestHeaders: res.requestHeaders ?? res.request.headers ?? {},
          requestBody: res.request.body ?? '',
          rawRequest: res.rawRequest ?? res.request.rawRequest ?? '',
          status: res.response.status,
          statusText: res.response.statusText,
          durationMs: res.response.durationMs,
          sizeBytes: res.response.responseLength ?? res.response.sizeBytes,
          truncated: res.response.truncated,
          contentType: res.response.contentType,
          responseHeaders: res.responseHeaders ?? res.response.headers ?? {},
          responseBody: res.response.body,
          rawResponse: res.rawResponse ?? res.response.rawResponse ?? '',
        };
        if (currentEntry) setDiffBaseEntry(currentEntry);
        setCurrentEntry(entry);
        if (!capturePaused && !sseConnected) void pollTraffic();
      } catch (e) {
        setProxyError((e as ApiError).message || 'Proxy request failed.');
      } finally {
        setSending(false);
      }
    },
    [
      labId,
      repeaterMode,
      rawRequestText,
      method,
      reqPath,
      headerRows,
      reqBody,
      history,
      currentEntry,
      capturePaused,
      sseConnected,
      pollTraffic,
    ],
  );

  const submitFlagToken = useCallback(
    async (rawFlag: string) => {
      const cleaned = rawFlag.trim();
      if (!cleaned) {
        setFlagBanner({ kind: 'err', text: 'Paste a FLAG{...} token before submitting.' });
        return;
      }
      setSubmittingFlag(true);
      setFlagBanner(null);
      try {
        if (examAttemptId && examStageIndex !== null) {
          const examRes = await submitExamFlag(examAttemptId, {
            stageIndex: examStageIndex,
            flag: cleaned,
          });
          if (examRes.correct) {
            const roomHref = `/exam/${encodeURIComponent(examAttemptId)}`;
            setFlagBanner(
              examRes.passed
                ? {
                    kind: 'ok',
                    text: 'Exam Passed! Download Official Certificate',
                    linkHref: examRes.attempt.pdfUrl ?? roomHref,
                    linkLabel: examRes.attempt.pdfUrl
                      ? 'Download Official Certificate ↗'
                      : 'Return to Exam Room →',
                    external: Boolean(examRes.attempt.pdfUrl),
                  }
                : {
                    kind: 'ok',
                    text: `Stage ${examStageIndex + 1} Passed ✓ — Return to Exam Room`,
                    linkHref: roomHref,
                    linkLabel: 'Return to Exam Room →',
                  },
            );
            setFlagInput('');
            onExamStageSolved?.({ passed: examRes.passed });
            // Never reload /api/labs/stg_... after an exam stage completes (the final stage closes
            // the active exam and invalidates the opaque stageToken, which would return 404).
            if (!examRes.passed && !isOpaqueExamStage) {
              reloadLab();
            }
          } else {
            setFlagBanner({
              kind: 'err',
              text: 'Incorrect exam flag for this stage. Verify you captured the unique flag from this target.',
            });
          }
          return;
        }
        const res = await api<{ correct: boolean }>(`/labs/${labId}/submit`, {
          method: 'POST',
          body: { flag: cleaned },
        });
        if (res.correct) {
          setFlagBanner({
            kind: 'ok',
            text: isExamMode
              ? 'Flag verified for this target. Return to the Exam Command Room to submit your stage flag.'
              : isCapstone
                ? 'Correct! Capstone assessment solved.'
                : 'Correct! Lab solved — official Solution (L4) writeup is now unlocked.',
          });
          setFlagInput('');
          if (!isOpaqueExamStage) {
            reloadLab();
          }
          if (!isCapstone && !isExamMode) reloadHints();
        } else {
          setFlagBanner({ kind: 'err', text: formatWrongFlagMessage().what });
        }
      } catch (e) {
        const err = e as ApiError;
        setFlagBanner({
          kind: 'err',
          text: formatActionableError({
            status: err.status,
            code: err.code,
            message: err.message,
            retryAfterSec: err.retryAfterSec,
            traceId: err.traceId,
          }).what,
        });
      } finally {
        setSubmittingFlag(false);
      }
    },
    [
      labId,
      isCapstone,
      isExamMode,
      isOpaqueExamStage,
      examAttemptId,
      examStageIndex,
      onExamStageSolved,
      reloadLab,
      reloadHints,
    ],
  );

  const handleConfirmReset = useCallback(async () => {
    setResetBusy(true);
    try {
      await resetLab(labId);
      setResetOpen(false);
      setActiveCookies([]);
      resetLocalHistory();
      setFlagBanner({
        kind: 'ok',
        text: 'Lab state, traffic history, and Repeater cookies reset cleanly.',
      });
      if (!isOpaqueExamStage) reloadLab();
      void initializeLabFrame({ fresh: true });
    } catch (e) {
      setResetOpen(false);
      setFlagBanner({ kind: 'err', text: (e as ApiError).message || 'Could not reset lab.' });
    } finally {
      setResetBusy(false);
    }
  }, [labId, isOpaqueExamStage, resetLocalHistory, reloadLab, initializeLabFrame]);

  const loadHistoryIntoRepeater = useCallback(
    (entry: HistoryEntry) => {
      setMethod(entry.method);
      setReqPath(entry.path);
      setHeaderRows(headerMapToRows(entry.requestHeaders));
      setReqBody(entry.requestBody);
      const formattedRaw =
        entry.rawRequest ||
        formatRawHttpRequest(entry.method, entry.path, entry.requestHeaders, entry.requestBody);
      setRawRequestText(formattedRaw.replace(/\r\n/g, '\n'));
      setRepeaterMode('raw');
      setProxyError(null);
      setDiffBaseEntry(entry);
      setCurrentEntry(entry);
      setActiveTab('repeater');
      setMobilePane('tools');
    },
    [setActiveTab, setMobilePane],
  );

  const handleSendCurrentTargetToRepeater = useCallback(() => {
    const matched = [...history]
      .reverse()
      .find((h) => h.path === iframePathLabel && h.source === 'target');
    if (matched) return loadHistoryIntoRepeater(matched);
    setMethod('GET');
    setReqPath(iframePathLabel);
    setRawRequestText(
      formatRawHttpRequest('GET', iframePathLabel, rowsToHeaderMap(headerRows), ''),
    );
    setActiveTab('repeater');
    setMobilePane('tools');
  }, [history, iframePathLabel, headerRows, loadHistoryIntoRepeater, setActiveTab, setMobilePane]);

  const effectiveCookieNames = useMemo(
    () =>
      getEffectiveCookieNames({ activeCookies, repeaterMode, rawRequestText, headerRows, history }),
    [activeCookies, repeaterMode, rawRequestText, headerRows, history],
  );

  return {
    launchUrl,
    iframeSrc,
    iframeKey,
    reloadIframe,
    companionTarget,
    iframePathLabel,
    setIframePathLabel,
    launching,
    launchError,
    initializeLabFrame,
    navigateIframe,
    flagInput,
    setFlagInput,
    submittingFlag,
    flagBanner,
    setFlagBanner,
    submitFlagToken,
    resetOpen,
    setResetOpen,
    resetBusy,
    handleConfirmReset,
    repeaterMode,
    switchRepeaterMode,
    method,
    setMethod,
    reqPath,
    setReqPath,
    headerRows,
    setHeaderRows,
    reqBody,
    setReqBody,
    rawRequestText,
    setRawRequestText,
    sending,
    proxyError,
    handleSendProxy,
    setActiveCookies,
    effectiveCookieNames,
    currentEntry,
    setCurrentEntry,
    diffBaseEntry,
    setDiffBaseEntry,
    responseView,
    setResponseView,
    loadHistoryIntoRepeater,
    handleSendCurrentTargetToRepeater,
  };
}
