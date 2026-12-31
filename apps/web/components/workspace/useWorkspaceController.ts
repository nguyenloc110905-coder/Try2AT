'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, api, resetLab, sendLabProxyRequest, submitExamFlag } from '@/lib/api';
import { formatRawHttpRequest, parseRawHttpRequest } from '@/lib/decoder';
import { formatActionableError, formatWrongFlagMessage } from '@/lib/error-messages';
import type { LabProxyMethod, LabProxyResponse } from '@/lib/types';
import { useWorkspaceSessionState } from '@/lib/use-workspace-session-state';
import {
  COMPANION_TARGETS,
  cookieListToRecord,
  deduplicateCookieList,
  extractCookieHeaderFromMap,
  extractLabBaseFromLaunchUrl,
  extractLatestTargetCookies,
  formatCookieHeader,
  getEffectiveCookieNames,
  headerMapToRows,
  normalizeLoopbackForIframe,
  parseCookieHeader,
  rowsToHeaderMap,
  sanitizeTargetNavigationPath,
  upsertCookieInHeaderMap,
  type CompanionTarget,
  type FlagBannerState,
  type HeaderRow,
  type HistoryEntry,
  type LeftTab,
  type MobilePane,
  type RepeaterEditorMode,
  type ResponseViewMode,
} from './types';

export interface SolveCelebrationState {
  flag: string;
  xpEarned: number;
}

export interface UseWorkspaceControllerOptions {
  labId: string;
  sessionScope: string | null;
  launchable: boolean;
  solved: boolean;
  defaultXp?: number;
  activeTab: LeftTab;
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
  reloadHints: () => Promise<void>;
  onExamStageSolved?: (result: { passed: boolean }) => void;
  setActiveTab: (tab: LeftTab) => void;
  setMobilePane: (pane: MobilePane) => void;
}

const DEFAULT_FORGE_HEADERS: HeaderRow[] = [
  { id: 'hdr-accept', key: 'Accept', value: 'application/json, text/html' },
];
const DEFAULT_FORGE_REQUEST = formatRawHttpRequest(
  'GET',
  '/',
  { Accept: 'application/json, text/html' },
  '',
);

export function useWorkspaceController(opts: UseWorkspaceControllerOptions) {
  const {
    labId,
    sessionScope,
    launchable,
    solved,
    defaultXp = 100,
    activeTab,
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
  const [launchError, setLaunchError] = useState<{ message: string; code?: string } | null>(null);
  const initializedLabRef = useRef<string | null>(null);
  const launchingRef = useRef(false);

  // Flag & reset state
  const [flagInput, setFlagInput] = useState('');
  const [submittingFlag, setSubmittingFlag] = useState(false);
  const [flagBanner, setFlagBanner] = useState<FlagBannerState | null>(null);
  const [celebration, setCelebration] = useState<SolveCelebrationState | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [replayMode, setReplayMode] = useState(false);

  useEffect(() => {
    setReplayMode(false);
    setCelebration(null);
  }, [labId]);

  const dismissCelebration = useCallback(() => {
    setCelebration(null);
  }, []);

  // Forge state
  const [repeaterMode, setRepeaterMode, modeStorageError, modeReadError] =
    useWorkspaceSessionState<RepeaterEditorMode>(sessionScope, 'forge-mode', 'raw');
  const [method, setMethod, methodStorageError, methodReadError] =
    useWorkspaceSessionState<LabProxyMethod>(sessionScope, 'forge-method', 'GET');
  const [reqPath, setReqPath, pathStorageError, pathReadError] = useWorkspaceSessionState(
    sessionScope,
    'forge-path',
    '/',
  );
  const [headerRows, setHeaderRows, headersStorageError, headersReadError] =
    useWorkspaceSessionState(sessionScope, 'forge-headers', DEFAULT_FORGE_HEADERS);
  const [reqBody, setReqBody, bodyStorageError, bodyReadError] = useWorkspaceSessionState(
    sessionScope,
    'forge-body',
    '',
  );
  const [rawRequestText, setRawRequestText, rawStorageError, rawReadError] =
    useWorkspaceSessionState(sessionScope, 'forge-raw', DEFAULT_FORGE_REQUEST);
  const [sending, setSending] = useState(false);
  const [proxyError, setProxyError] = useState<string | null>(null);
  const [activeCookies, setActiveCookies] = useState<Array<{ name: string; value: string }>>([]);
  const [currentEntry, setCurrentEntry] = useState<HistoryEntry | null>(null);
  const [diffBaseEntry, setDiffBaseEntry] = useState<HistoryEntry | null>(null);
  const [responseView, setResponseView] = useState<ResponseViewMode>('raw');

  // Auto-sync latest Target Iframe cookies from captured target traffic (SSE / polling)
  const latestTargetCookies = useMemo(() => extractLatestTargetCookies(history), [history]);
  const targetCookiesRef = useRef<Record<string, string>>({});
  const prevTargetCookiesRef = useRef<Record<string, string>>({});
  const autoCookieBaselineRef = useRef<string | null>(null);

  // Auto-clear proxy error banner when lab becomes solved or user switches workbench tabs
  useEffect(() => {
    if (solved) {
      setProxyError(null);
    }
  }, [solved]);

  useEffect(() => {
    setProxyError(null);
  }, [activeTab]);

  const clearProxyError = useCallback(() => {
    setProxyError(null);
  }, []);

  const updateActiveCookies = useCallback((cookies: Array<{ name: string; value: string }>) => {
    setActiveCookies(deduplicateCookieList(cookies));
  }, []);

  useEffect(() => {
    const prevObserved = prevTargetCookiesRef.current;
    const changedEntries: Array<[string, string]> = [];
    for (const [name, value] of Object.entries(latestTargetCookies)) {
      if (prevObserved[name] !== value) {
        changedEntries.push([name, value]);
      }
    }
    prevTargetCookiesRef.current = latestTargetCookies;
    if (changedEntries.length === 0) return;

    targetCookiesRef.current = {
      ...targetCookiesRef.current,
      ...Object.fromEntries(changedEntries),
    };
    setActiveCookies((prev) => {
      const merged = new Map<string, string>(prev.map((c) => [c.name, c.value]));
      let changed = false;
      for (const [name, value] of changedEntries) {
        if (merged.get(name) !== value) {
          merged.set(name, value);
          changed = true;
        }
      }
      if (!changed) return prev;
      return [...merged.entries()].map(([name, value]) => ({ name, value }));
    });
  }, [latestTargetCookies]);

  const getSyncedCallerCookies = useCallback(
    (explicitCookieHeader?: string): Record<string, string> => {
      const merged: Record<string, string> = {};
      for (const [k, v] of Object.entries(targetCookiesRef.current)) {
        if (k.trim() && v && v !== '[REDACTED]') {
          merged[k.trim()] = v;
        }
      }
      for (const c of deduplicateCookieList(activeCookies)) {
        merged[c.name] = c.value;
      }
      const trimmedExplicit = explicitCookieHeader?.trim() ?? '';
      const baseline = autoCookieBaselineRef.current?.trim() ?? '';
      if (trimmedExplicit && trimmedExplicit !== baseline) {
        for (const [k, v] of Object.entries(parseCookieHeader(trimmedExplicit))) {
          merged[k] = v;
        }
      }
      return merged;
    },
    [activeCookies],
  );

  const syncTargetCookies = useCallback((): { count: number; names: string[] } => {
    const fresh = targetCookiesRef.current;
    const names = Object.keys(fresh);
    if (names.length === 0) {
      return { count: 0, names: [] };
    }
    const cookieHeader = formatCookieHeader(fresh);
    autoCookieBaselineRef.current = cookieHeader;
    setActiveCookies((prev) => {
      const merged = new Map<string, string>(prev.map((c) => [c.name, c.value]));
      for (const [k, v] of Object.entries(fresh)) {
        merged.set(k, v);
      }
      return [...merged.entries()].map(([name, value]) => ({ name, value }));
    });

    if (repeaterMode === 'raw') {
      const parsed = parseRawHttpRequest(rawRequestText);
      if (!parsed.error) {
        const nextHeaders = upsertCookieInHeaderMap(parsed.headers, cookieHeader);
        setHeaderRows(headerMapToRows(nextHeaders));
        setRawRequestText(
          formatRawHttpRequest(parsed.method, parsed.path, nextHeaders, parsed.body),
        );
      } else {
        const nextHeaders = upsertCookieInHeaderMap(rowsToHeaderMap(headerRows), cookieHeader);
        setHeaderRows(headerMapToRows(nextHeaders));
        setRawRequestText(
          formatRawHttpRequest(method, reqPath.trim() || '/', nextHeaders, reqBody),
        );
      }
    } else {
      const nextHeaders = upsertCookieInHeaderMap(rowsToHeaderMap(headerRows), cookieHeader);
      setHeaderRows(headerMapToRows(nextHeaders));
      setRawRequestText(formatRawHttpRequest(method, reqPath.trim() || '/', nextHeaders, reqBody));
    }
    return { count: names.length, names };
  }, [
    repeaterMode,
    rawRequestText,
    headerRows,
    method,
    reqPath,
    reqBody,
    setHeaderRows,
    setRawRequestText,
  ]);

  /** Open a raw request in Forge without sending it. */
  const openRawInForge = useCallback(
    (raw: string) => {
      setRepeaterMode('raw');
      setRawRequestText(raw);
      setActiveTab('repeater');
    },
    [setActiveTab, setRawRequestText, setRepeaterMode],
  );

  /** The request as Forge currently holds it, in raw form. */
  const getForgeRequest = useCallback(
    () =>
      repeaterMode === 'raw'
        ? rawRequestText
        : formatRawHttpRequest(method, reqPath.trim() || '/', rowsToHeaderMap(headerRows), reqBody),
    [repeaterMode, rawRequestText, method, reqPath, headerRows, reqBody],
  );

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
        const err = e as ApiError;
        setLaunchError({
          message: err.message || 'Unable to launch target lab environment.',
          code: err.code,
        });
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

  const navigateToPath = useCallback(
    (rawPath: string): { ok: boolean; error?: string; path?: string } => {
      const cleanPath = sanitizeTargetNavigationPath(rawPath);
      if (!cleanPath) {
        return {
          ok: false,
          error: 'Enter a safe relative path starting with / (external URLs are blocked).',
        };
      }
      const base = launchUrl ? extractLabBaseFromLaunchUrl(launchUrl) : null;
      if (!base) {
        return { ok: false, error: 'Target application is not ready yet.' };
      }
      const pathnameOnly = cleanPath.split(/[?#]/)[0] || '/';
      const matchedCompanion = COMPANION_TARGETS.find(
        (t) =>
          t.key !== 'app' &&
          (pathnameOnly === t.relPath || pathnameOnly.startsWith(`${t.relPath}/`)),
      );
      setCompanionTarget(matchedCompanion ? matchedCompanion.key : 'app');
      setIframePathLabel(cleanPath);
      setIframeSrc(`${base}${cleanPath}`);
      setIframeKey((k) => k + 1);
      return { ok: true, path: cleanPath };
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
    [
      repeaterMode,
      method,
      reqPath,
      headerRows,
      reqBody,
      rawRequestText,
      setHeaderRows,
      setMethod,
      setRawRequestText,
      setRepeaterMode,
      setReqBody,
      setReqPath,
    ],
  );

  const handleSendProxy = useCallback(
    async (sendOpts?: { resetCookies?: boolean }) => {
      setSending(true);
      setProxyError(null);
      try {
        if (sendOpts?.resetCookies) {
          autoCookieBaselineRef.current = null;
        }
        let payload: Parameters<typeof sendLabProxyRequest>[1];
        if (repeaterMode === 'raw') {
          const parsed = parseRawHttpRequest(rawRequestText);
          if (parsed.error) {
            setProxyError(parsed.error);
            setSending(false);
            return;
          }
          const existingCookieHeader = extractCookieHeaderFromMap(parsed.headers);
          const baseline = autoCookieBaselineRef.current?.trim() ?? '';
          const userEditedCookie =
            Boolean(existingCookieHeader) && existingCookieHeader.trim() !== baseline;
          const syncedCookies = sendOpts?.resetCookies
            ? {}
            : getSyncedCallerCookies(userEditedCookie ? existingCookieHeader : undefined);

          let effectiveHeaders = parsed.headers;
          let effectiveRaw = rawRequestText;
          if (
            !sendOpts?.resetCookies &&
            !userEditedCookie &&
            existingCookieHeader &&
            Object.keys(syncedCookies).length > 0
          ) {
            const freshCookieHeader = formatCookieHeader(syncedCookies);
            if (freshCookieHeader && freshCookieHeader !== existingCookieHeader.trim()) {
              effectiveHeaders = upsertCookieInHeaderMap(parsed.headers, freshCookieHeader);
              effectiveRaw = formatRawHttpRequest(
                parsed.method,
                parsed.path,
                effectiveHeaders,
                parsed.body,
              );
              autoCookieBaselineRef.current = freshCookieHeader;
              setRawRequestText(effectiveRaw);
            }
          }

          setMethod(parsed.method);
          setReqPath(parsed.path);
          setHeaderRows(headerMapToRows(effectiveHeaders));
          setReqBody(parsed.body);
          payload = {
            rawRequest: effectiveRaw,
            ...(!sendOpts?.resetCookies && Object.keys(syncedCookies).length > 0
              ? { callerCookies: syncedCookies }
              : {}),
            ...(sendOpts?.resetCookies ? { resetCookies: true } : {}),
          };
        } else {
          const cleanPath = reqPath.trim() || '/';
          let headersMap = rowsToHeaderMap(headerRows);
          const existingCookieHeader = extractCookieHeaderFromMap(headersMap);
          const baseline = autoCookieBaselineRef.current?.trim() ?? '';
          const userEditedCookie =
            Boolean(existingCookieHeader) && existingCookieHeader.trim() !== baseline;
          const syncedCookies = sendOpts?.resetCookies
            ? {}
            : getSyncedCallerCookies(userEditedCookie ? existingCookieHeader : undefined);

          if (
            !sendOpts?.resetCookies &&
            !userEditedCookie &&
            existingCookieHeader &&
            Object.keys(syncedCookies).length > 0
          ) {
            const freshCookieHeader = formatCookieHeader(syncedCookies);
            if (freshCookieHeader && freshCookieHeader !== existingCookieHeader.trim()) {
              headersMap = upsertCookieInHeaderMap(headersMap, freshCookieHeader);
              autoCookieBaselineRef.current = freshCookieHeader;
              setHeaderRows(headerMapToRows(headersMap));
            }
          }

          setRawRequestText(formatRawHttpRequest(method, cleanPath, headersMap, reqBody));
          payload = {
            method,
            path: cleanPath,
            headers: headersMap,
            body: method === 'GET' || method === 'HEAD' ? undefined : reqBody,
            ...(!sendOpts?.resetCookies && Object.keys(syncedCookies).length > 0
              ? { callerCookies: syncedCookies }
              : {}),
            ...(sendOpts?.resetCookies ? { resetCookies: true } : {}),
          };
        }

        const res: LabProxyResponse = await sendLabProxyRequest(labId, payload);
        const dedupedCookies = deduplicateCookieList(res.cookies);
        setActiveCookies(dedupedCookies);

        // When Forge receives Set-Cookie (e.g. POST /login) or resets cookies, sync the
        // deduplicated cookie map back into the editor Cookie header & target cookie ref so
        // the very next Forge request uses the fresh logged-in session immediately.
        if (res.response.setCookies.length > 0 || sendOpts?.resetCookies) {
          const nextCookieRecord = cookieListToRecord(dedupedCookies);
          targetCookiesRef.current = sendOpts?.resetCookies
            ? nextCookieRecord
            : { ...targetCookiesRef.current, ...nextCookieRecord };
          const nextCookieHeader = formatCookieHeader(nextCookieRecord);
          autoCookieBaselineRef.current = nextCookieHeader || null;

          if (repeaterMode === 'raw') {
            const parsedAfter = parseRawHttpRequest(rawRequestText);
            if (!parsedAfter.error) {
              const updatedHeaders = upsertCookieInHeaderMap(parsedAfter.headers, nextCookieHeader);
              setHeaderRows(headerMapToRows(updatedHeaders));
              setRawRequestText(
                formatRawHttpRequest(
                  parsedAfter.method,
                  parsedAfter.path,
                  updatedHeaders,
                  parsedAfter.body,
                ),
              );
            }
          } else {
            const updatedHeaders = upsertCookieInHeaderMap(
              rowsToHeaderMap(headerRows),
              nextCookieHeader,
            );
            setHeaderRows(headerMapToRows(updatedHeaders));
            setRawRequestText(
              formatRawHttpRequest(method, reqPath.trim() || '/', updatedHeaders, reqBody),
            );
          }
        }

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

        // Auto-sync Target App iframe after mutating Forge requests (POST/PUT/PATCH/DELETE 2xx/3xx)
        const sentMethod = res.request.method.toUpperCase();
        if (
          (sentMethod === 'POST' ||
            sentMethod === 'PUT' ||
            sentMethod === 'PATCH' ||
            sentMethod === 'DELETE') &&
          res.response.status >= 200 &&
          res.response.status < 400
        ) {
          reloadIframe();
        }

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
      getSyncedCallerCookies,
      reloadIframe,
      setHeaderRows,
      setMethod,
      setRawRequestText,
      setReqBody,
      setReqPath,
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
        const res = await api<{
          correct: boolean;
          xpEarned?: number;
          points?: number;
          alreadySolved?: boolean;
        }>(`/labs/${labId}/submit`, {
          method: 'POST',
          body: { flag: cleaned },
        });
        if (res.correct) {
          if (replayMode && solved) {
            setReplayMode(false);
            setFlagBanner({
              kind: 'ok',
              text: 'Replay verified ✓ — your official solved status and XP remain preserved.',
            });
            setFlagInput('');
            return;
          }
          if (!solved && !replayMode && !isExamMode && !res.alreadySolved) {
            setCelebration({
              flag: cleaned,
              xpEarned: res.xpEarned ?? res.points ?? defaultXp,
            });
          }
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
      solved,
      defaultXp,
      replayMode,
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
      const done = await resetLab(labId);
      setResetOpen(false);
      if (!done.runtimeReset) {
        setFlagBanner({
          kind: 'err',
          text: 'The lab was not reset: its server did not answer in time. Wait a minute and try again.',
        });
        return;
      }
      if (!isCapstone && !isExamMode) await reloadHints();
      setActiveCookies([]);
      targetCookiesRef.current = {};
      prevTargetCookiesRef.current = {};
      autoCookieBaselineRef.current = null;
      resetLocalHistory();
      if (solved && !isExamMode) {
        setReplayMode(true);
        setFlagInput('');
        setFlagBanner({
          kind: 'ok',
          text: 'Lab reset in Replay Mode — paste FLAG{...} to verify practice runs without changing your official solved status or XP.',
        });
      } else {
        setFlagBanner({
          kind: 'ok',
          text: 'Lab state, traffic history, and Forge cookies reset cleanly.',
        });
      }
      if (!isOpaqueExamStage) reloadLab();
      await initializeLabFrame({ fresh: true });
    } catch (e) {
      setResetOpen(false);
      setFlagBanner({ kind: 'err', text: (e as ApiError).message || 'Could not reset lab.' });
    } finally {
      setResetBusy(false);
    }
  }, [
    labId,
    solved,
    isExamMode,
    isCapstone,
    isOpaqueExamStage,
    resetLocalHistory,
    reloadLab,
    reloadHints,
    initializeLabFrame,
  ]);

  const loadHistoryIntoRepeater = useCallback(
    (entry: HistoryEntry) => {
      const entryCookies = parseCookieHeader(extractCookieHeaderFromMap(entry.requestHeaders));
      const mergedCookies: Record<string, string> = {
        ...entryCookies,
        ...targetCookiesRef.current,
      };
      const mergedCookieHeader = formatCookieHeader(mergedCookies);
      const mergedHeaders = mergedCookieHeader
        ? upsertCookieInHeaderMap(entry.requestHeaders, mergedCookieHeader)
        : entry.requestHeaders;
      autoCookieBaselineRef.current = mergedCookieHeader || null;

      setMethod(entry.method);
      setReqPath(entry.path);
      setHeaderRows(headerMapToRows(mergedHeaders));
      setReqBody(entry.requestBody);
      const formattedRaw = mergedCookieHeader
        ? formatRawHttpRequest(entry.method, entry.path, mergedHeaders, entry.requestBody)
        : entry.rawRequest ||
          formatRawHttpRequest(entry.method, entry.path, mergedHeaders, entry.requestBody);
      setRawRequestText(formattedRaw.replace(/\r\n/g, '\n'));
      setRepeaterMode('raw');
      setProxyError(null);
      setDiffBaseEntry(entry);
      setCurrentEntry(entry);
      setActiveTab('repeater');
      setMobilePane('tools');
    },
    [
      setActiveTab,
      setMobilePane,
      setHeaderRows,
      setMethod,
      setRawRequestText,
      setRepeaterMode,
      setReqBody,
      setReqPath,
    ],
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
  }, [
    history,
    iframePathLabel,
    headerRows,
    loadHistoryIntoRepeater,
    setActiveTab,
    setMobilePane,
    setMethod,
    setRawRequestText,
    setReqPath,
  ]);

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
    navigateToPath,
    flagInput,
    setFlagInput,
    submittingFlag,
    flagBanner,
    setFlagBanner,
    celebration,
    dismissCelebration,
    submitFlagToken,
    resetOpen,
    setResetOpen,
    resetBusy,
    replayMode,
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
    forgeStorageError:
      modeStorageError ||
      methodStorageError ||
      pathStorageError ||
      headersStorageError ||
      bodyStorageError ||
      rawStorageError,
    forgeReadError:
      modeReadError ||
      methodReadError ||
      pathReadError ||
      headersReadError ||
      bodyReadError ||
      rawReadError,
    sending,
    proxyError,
    clearProxyError,
    handleSendProxy,
    setActiveCookies: updateActiveCookies,
    effectiveCookieNames,
    getSyncedCallerCookies,
    syncTargetCookies,
    currentEntry,
    setCurrentEntry,
    diffBaseEntry,
    setDiffBaseEntry,
    responseView,
    setResponseView,
    loadHistoryIntoRepeater,
    getForgeRequest,
    openRawInForge,
    handleSendCurrentTargetToRepeater,
  };
}
