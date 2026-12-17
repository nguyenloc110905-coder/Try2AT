'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import InlineError from '@/components/InlineError';
import Markdown from '@/components/Markdown';
import Skeleton from '@/components/Skeleton';
import { countValidNoteLines, hasEnoughNoteLinesForL3 } from '@/components/hint-confirm';
import {
  ApiError,
  api,
  clearLabTraffic,
  fetchLabNotes,
  fetchLabTraffic,
  resetLab,
  sendLabProxyRequest,
  submitExamFlag,
} from '@/lib/api';
import {
  computeLineDiff,
  decodeBase64,
  decodeBase64Url,
  decodeHex,
  decodeHtmlEntities,
  decodeUrl,
  detectFlagInText,
  encodeBase64,
  encodeBase64Url,
  encodeHex,
  encodeHtmlEntities,
  encodeUrl,
  formatRawHttpRequest,
  formatRawHttpResponse,
  inspectJwt,
  parseRawHttpRequest,
} from '@/lib/decoder';
import { formatActionableError, formatWrongFlagMessage } from '@/lib/error-messages';
import { DIFFICULTY_LABEL, getTopicForLab } from '@/lib/topics';
import type {
  Hints,
  LabDetail,
  LabNoteItem,
  LabProxyMethod,
  LabProxyResponse,
  LabTrafficEntry,
} from '@/lib/types';
import { useApi } from '@/lib/use-api';
import styles from './workspace.module.css';

type LeftTab = 'history' | 'repeater' | 'decoder' | 'brief';
type LayoutMode = 'split' | 'bottom' | 'tools' | 'app';
type RepeaterEditorMode = 'raw' | 'form';
type RequestSubTab = 'headers' | 'body';
type ResponseViewMode = 'raw' | 'pretty' | 'headers' | 'html' | 'diff';
type InspectorLayout = 'split' | 'request' | 'response';
type InspectorReqTab = 'raw' | 'headers';
type InspectorResTab = 'raw' | 'pretty' | 'headers';
type HistorySourceFilter = 'all' | 'target' | 'repeater';
type CompanionTarget = 'app' | 'mail' | 'sandbox' | 'webhooks';

interface HeaderRow {
  id: string;
  key: string;
  value: string;
}

interface HistoryEntry {
  key: string;
  seq: number;
  ts: number;
  source: 'target' | 'repeater';
  method: LabProxyMethod;
  path: string;
  requestHeaders: Record<string, string>;
  requestBody: string;
  rawRequest: string;
  status: number;
  statusText: string;
  durationMs: number;
  sizeBytes: number;
  truncated: boolean;
  contentType: string;
  responseHeaders: Record<string, string>;
  responseBody: string;
  rawResponse: string;
}

const HTTP_METHODS: readonly LabProxyMethod[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
];

const HEADER_PRESETS: ReadonlyArray<{ label: string; key: string; value: string }> = [
  { label: '+ Origin', key: 'Origin', value: 'https://attacker.example' },
  { label: '+ Authorization', key: 'Authorization', value: 'Bearer <token>' },
  { label: '+ X-Forwarded-For', key: 'X-Forwarded-For', value: '127.0.0.1' },
  { label: '+ Content-Type: JSON', key: 'Content-Type', value: 'application/json' },
  {
    label: '+ Content-Type: Form',
    key: 'Content-Type',
    value: 'application/x-www-form-urlencoded',
  },
];

const COMPANION_TARGETS: ReadonlyArray<{
  key: CompanionTarget;
  label: string;
  title: string;
  relPath: string;
}> = [
  { key: 'app', label: 'Target', title: 'Target App', relPath: '/' },
  { key: 'mail', label: 'Mail', title: 'Email Client', relPath: '/mail' },
  { key: 'sandbox', label: 'Sandbox', title: 'Response Sandbox', relPath: '/sandbox' },
  { key: 'webhooks', label: 'Webhooks', title: 'Webhook Inspector', relPath: '/webhooks' },
];

const QUICK_REPEATER_PATHS = ['/', '/api/products', '/account', '/orders', '/api/status'];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusToneClass(status: number): string {
  if (status >= 200 && status < 300) return styles.status2xx;
  if (status >= 300 && status < 400) return styles.status3xx;
  if (status >= 400 && status < 500) return styles.status4xx;
  return styles.status5xx;
}

function methodToneClass(method: string): string {
  const m = method.toUpperCase();
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return styles.methodGet;
  if (m === 'POST') return styles.methodPost;
  if (m === 'DELETE') return styles.methodDelete;
  return styles.methodMutate;
}

function normalizeMethod(raw: string): LabProxyMethod {
  const upper = raw.toUpperCase() as LabProxyMethod;
  return HTTP_METHODS.includes(upper) ? upper : 'GET';
}

function trafficToHistoryEntry(e: LabTrafficEntry): HistoryEntry {
  const method = normalizeMethod(e.method);
  return {
    key: `srv-${e.id}`,
    seq: e.id,
    ts: e.ts,
    source: e.source === 'repeater' ? 'repeater' : 'target',
    method,
    path: e.path,
    requestHeaders: e.requestHeaders ?? {},
    requestBody: e.requestBody ?? '',
    rawRequest:
      e.rawRequest ||
      formatRawHttpRequest(method, e.path, e.requestHeaders ?? {}, e.requestBody ?? ''),
    status: e.status,
    statusText: e.statusText ?? '',
    durationMs: e.durationMs,
    sizeBytes: e.responseLength,
    truncated: Boolean(e.responseTruncated),
    contentType: e.contentType ?? '',
    responseHeaders: e.responseHeaders ?? {},
    responseBody: e.responseBody ?? '',
    rawResponse:
      e.rawResponse ||
      formatRawHttpResponse(
        e.status,
        e.statusText ?? '',
        e.responseHeaders ?? {},
        e.responseBody ?? '',
      ),
  };
}

function formatPrettyBody(body: string, contentType: string): string {
  const trimmed = body.trim();
  if (!trimmed) return '';
  if (
    contentType.toLowerCase().includes('json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[')
  ) {
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      return body;
    }
  }
  return body;
}

function normalizeLoopbackForIframe(rawUrl: string): string {
  if (typeof window === 'undefined') return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    const parentHost = window.location.hostname;
    if (parentHost === 'localhost' && parsed.hostname === '127.0.0.1') {
      parsed.hostname = 'localhost';
      return parsed.toString();
    }
    if (parentHost === '127.0.0.1' && parsed.hostname === 'localhost') {
      parsed.hostname = '127.0.0.1';
      return parsed.toString();
    }
  } catch {
    return rawUrl;
  }
  return rawUrl;
}

function extractLabBaseFromLaunchUrl(launchUrl: string): string | null {
  try {
    const parsed = new URL(launchUrl);
    const cleanPath = parsed.pathname.replace(/\/enter\/?$/, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return null;
  }
}

function buildSandboxedHtmlPreview(html: string, launchUrl: string | null): string {
  const base = launchUrl ? extractLabBaseFromLaunchUrl(launchUrl) : null;
  const safeBase = base
    ? `${base.replace(/\/+$/, '')}/`.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    : null;
  const baseTag = safeBase ? `<base href="${safeBase}">` : '';
  const styleTag =
    '<style>.academy-bar, .academy-drawer, .academy-backdrop, .drawer-backdrop { display: none !important; } html, body { margin: 0 !important; padding: 0 !important; }</style>';
  const injection = `${baseTag}${styleTag}`;
  if (/<head(\s[^>]*)?>/i.test(html)) {
    return html.replace(/<head(\s[^>]*)?>/i, (m) => `${m}${injection}`);
  }
  return `${injection}${html}`;
}

function rowsToHeaderMap(rows: HeaderRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of rows) {
    const k = row.key.trim();
    if (k && /^[A-Za-z0-9-]+$/.test(k)) {
      out[k] = row.value;
    }
  }
  return out;
}

function headerMapToRows(map: Record<string, string>): HeaderRow[] {
  const entries = Object.entries(map);
  if (entries.length === 0) {
    return [{ id: 'hdr-0', key: 'Accept', value: 'application/json, text/html' }];
  }
  return entries.map(([key, value], idx) => ({ id: `hdr-${idx}-${key}`, key, value }));
}

export default function LabWorkspacePage() {
  const { id } = useParams<{ id: string }>();

  // Active exam context parsed from query params (?exam=1&examAttempt=<id>&stage=<n>)
  const [examContext, setExamContext] = useState<{
    attemptId: string | null;
    stageIndex: number | null;
  }>({ attemptId: null, stageIndex: null });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const attemptId = params.get('examAttempt')?.trim() || null;
    const rawStage = params.get('stage')?.trim() ?? '';
    const parsedStage = /^\d+$/.test(rawStage) ? Number.parseInt(rawStage, 10) : null;
    setExamContext({ attemptId, stageIndex: parsedStage });
  }, []);

  const hasExamSubmitContext = Boolean(examContext.attemptId && examContext.stageIndex !== null);

  const lab = useApi<LabDetail>(`/labs/${id}`);
  const isCapstone = lab.data?.mode === 'capstone';
  const isExamMode = Boolean(lab.data?.examMode) || hasExamSubmitContext;
  const hints = useApi<Hints>(lab.data && !isCapstone && !isExamMode ? `/labs/${id}/hints` : null);

  // Split & Bottom-Dock layout + smooth drag state
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('split');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [bottomSplitPercent, setBottomSplitPercent] = useState<number>(48);
  const [isDragging, setIsDragging] = useState(false);
  const splitRef = useRef<HTMLDivElement | null>(null);

  // Active left workbench tab — default to live Burp-style HTTP History
  const [activeTab, setActiveTab] = useState<LeftTab>('history');

  // Target iframe state
  const [launchUrl, setLaunchUrl] = useState<string | null>(null);
  const [iframeSrc, setIframeSrc] = useState<string | null>(null);
  const [iframeKey, setIframeKey] = useState(0);
  const [companionTarget, setCompanionTarget] = useState<CompanionTarget>('app');
  const [iframePathLabel, setIframePathLabel] = useState<string>('/');
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);

  // Quick flag submit & celebration state
  const [flagInput, setFlagInput] = useState('');
  const [submittingFlag, setSubmittingFlag] = useState(false);
  const [flagBanner, setFlagBanner] = useState<{
    kind: 'ok' | 'err';
    text: string;
    linkHref?: string;
    linkLabel?: string;
    external?: boolean;
  } | null>(null);

  // Reset confirmation
  const [resetOpen, setResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  // Repeater state (supports Raw HTTP <-> Form + Headers seamlessly)
  const [repeaterMode, setRepeaterMode] = useState<RepeaterEditorMode>('raw');
  const [method, setMethod] = useState<LabProxyMethod>('GET');
  const [reqPath, setReqPath] = useState<string>('/');
  const [reqSubTab, setReqSubTab] = useState<RequestSubTab>('headers');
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
  const [copiedRepeater, setCopiedRepeater] = useState(false);

  // Current & previous response for Diff
  const [currentEntry, setCurrentEntry] = useState<HistoryEntry | null>(null);
  const [diffBaseEntry, setDiffBaseEntry] = useState<HistoryEntry | null>(null);
  const [responseView, setResponseView] = useState<ResponseViewMode>('raw');

  // Live HTTP History state (real-time target + repeater capture)
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [historySourceFilter, setHistorySourceFilter] = useState<HistorySourceFilter>('all');
  const [selectedHistoryKey, setSelectedHistoryKey] = useState<string | null>(null);
  const [capturePaused, setCapturePaused] = useState(false);
  const [inspectorLayout, setInspectorLayout] = useState<InspectorLayout>('request');
  const [inspectorReqTab, setInspectorReqTab] = useState<InspectorReqTab>('raw');
  const [inspectorResTab, setInspectorResTab] = useState<InspectorResTab>('raw');
  const [copiedInspectorPart, setCopiedInspectorPart] = useState<'req' | 'res' | null>(null);
  const latestTrafficIdRef = useRef<number>(0);
  const trafficPollInFlightRef = useRef<boolean>(false);

  // Decoder & JWT state
  const [decoderInput, setDecoderInput] = useState('');
  const [decoderOutput, setDecoderOutput] = useState('');
  const [decoderError, setDecoderError] = useState<string | null>(null);
  const [jwtInput, setJwtInput] = useState('');
  const [copiedDecoder, setCopiedDecoder] = useState(false);

  // Brief / Hints / Notes state
  const draftKey = `try2at:note:${id}`;
  const [scratchpad, setScratchpad] = useState('');
  const [savedNotes, setSavedNotes] = useState<LabNoteItem[]>([]);
  const [savingNote, setSavingNote] = useState(false);
  const [noteStatus, setNoteStatus] = useState<string | null>(null);
  const [hintBusyLevel, setHintBusyLevel] = useState<number | null>(null);
  const [hintFeedback, setHintFeedback] = useState<string | null>(null);

  // Load local scratchpad draft on mount / lab change
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setScratchpad(localStorage.getItem(draftKey) ?? '');
  }, [draftKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (scratchpad) localStorage.setItem(draftKey, scratchpad);
    else localStorage.removeItem(draftKey);
  }, [draftKey, scratchpad]);

  const loadNotes = useCallback(() => {
    void fetchLabNotes(id)
      .then((res) => {
        const list = Array.isArray(res) ? res : (res.notes ?? []);
        setSavedNotes(list);
      })
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    if (lab.data) loadNotes();
  }, [lab.data, loadNotes]);

  // Real-time live traffic polling from lab instance (strictly scoped to user's own tenant)
  const pollTraffic = useCallback(async () => {
    if (!lab.data?.launchable || trafficPollInFlightRef.current) return;
    trafficPollInFlightRef.current = true;
    try {
      const res = await fetchLabTraffic(id, latestTrafficIdRef.current);
      if (typeof res.latestId === 'number' && res.latestId > latestTrafficIdRef.current) {
        latestTrafficIdRef.current = res.latestId;
      }
      if (res.entries.length > 0) {
        const incoming = res.entries.map(trafficToHistoryEntry);
        setHistory((prev) => {
          const seen = new Set(prev.map((p) => p.key));
          const merged = [...prev];
          for (const item of incoming) {
            if (!seen.has(item.key)) {
              seen.add(item.key);
              merged.push(item);
            }
          }
          return merged.length > 200 ? merged.slice(merged.length - 200) : merged;
        });
        setSelectedHistoryKey((prev) => prev ?? incoming[incoming.length - 1].key);
      }
    } catch {
      // Silently ignore transient polling errors while lab is initializing
    } finally {
      trafficPollInFlightRef.current = false;
    }
  }, [id, lab.data?.launchable]);

  // Poll every 1.2s while live capture is enabled
  useEffect(() => {
    if (!lab.data?.launchable || capturePaused) return;
    void pollTraffic();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void pollTraffic();
      }
    }, 1200);
    return () => clearInterval(timer);
  }, [lab.data?.launchable, capturePaused, pollTraffic]);

  // Instant (<100ms) refresh triggered by postMessage from Target App iframe
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data as { type?: string; labId?: string; path?: string } | null;
      if (!data || data.type !== 'try2at:lab-activity') return;
      if (!isExamMode && data.labId && data.labId !== id) return;
      if (typeof data.path === 'string' && data.path.startsWith('/')) {
        setIframePathLabel(data.path);
      }
      if (!capturePaused) {
        void pollTraffic();
        setTimeout(() => void pollTraffic(), 140);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [id, isExamMode, capturePaused, pollTraffic]);

  // Launch target lab automatically into iframe
  const initializeLabFrame = useCallback(async () => {
    setLaunching(true);
    setLaunchError(null);
    try {
      const res = await api<{ url: string }>(`/labs/${id}/launch`, {
        method: 'POST',
        body: {},
      });
      const normalized = normalizeLoopbackForIframe(res.url);
      setLaunchUrl(normalized);
      setIframeSrc(normalized);
      setCompanionTarget('app');
      setIframePathLabel('/');
      setIframeKey((k) => k + 1);
    } catch (e) {
      const err = e as ApiError;
      setLaunchError(err.message || 'Unable to launch target lab environment.');
    } finally {
      setLaunching(false);
    }
  }, [id]);

  useEffect(() => {
    if (lab.data?.launchable && !launchUrl && !launching && !launchError) {
      void initializeLabFrame();
    }
  }, [lab.data?.launchable, launchUrl, launching, launchError, initializeLabFrame]);

  // Heartbeat every 60s while active & unsolved
  useEffect(() => {
    if (!lab.data || lab.data.solved) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void api(`/labs/${id}/heartbeat`, { method: 'POST', body: {} }).catch(() => {});
      }
    }, 60_000);
    return () => clearInterval(t);
  }, [id, lab.data]);

  // Smooth pointer drag for vertical (Split) and horizontal (Bottom Dock) dividers
  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: PointerEvent) => {
      const rect = splitRef.current?.getBoundingClientRect();
      if (!rect) return;
      if (layoutMode === 'bottom') {
        if (rect.height <= 0) return;
        const pct = ((e.clientY - rect.top) / rect.height) * 100;
        const clamped = Math.max(25, Math.min(75, Math.round(pct * 10) / 10));
        setBottomSplitPercent(clamped);
      } else {
        if (rect.width <= 0) return;
        const pct = ((e.clientX - rect.left) / rect.width) * 100;
        const clamped = Math.max(25, Math.min(75, Math.round(pct * 10) / 10));
        setSplitPercent(clamped);
      }
    };
    const onUp = () => setIsDragging(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [isDragging, layoutMode]);

  function applyLayoutPreset(mode: LayoutMode) {
    setLayoutMode(mode);
    if (mode === 'bottom' || mode === 'tools') {
      setInspectorLayout('split');
    } else if (mode === 'split') {
      setInspectorLayout((prev) => (prev === 'split' ? 'request' : prev));
    }
  }

  function navigateIframe(target: CompanionTarget) {
    if (!launchUrl) return;
    const base = extractLabBaseFromLaunchUrl(launchUrl);
    const meta = COMPANION_TARGETS.find((t) => t.key === target);
    if (!base || !meta) return;
    setCompanionTarget(target);
    setIframePathLabel(meta.relPath);
    setIframeSrc(`${base}${meta.relPath}`);
    setIframeKey((k) => k + 1);
  }

  function reloadIframe() {
    setIframeKey((k) => k + 1);
  }

  // Seamless sync when switching Repeater between Raw HTTP <-> Form + Headers
  function switchRepeaterMode(nextMode: RepeaterEditorMode) {
    if (nextMode === repeaterMode) return;
    setProxyError(null);
    if (nextMode === 'raw') {
      const headersMap = rowsToHeaderMap(headerRows);
      setRawRequestText(formatRawHttpRequest(method, reqPath.trim() || '/', headersMap, reqBody));
      setRepeaterMode('raw');
    } else {
      const parsed = parseRawHttpRequest(rawRequestText);
      if (parsed.error) {
        setProxyError(parsed.error);
        return;
      }
      setMethod(parsed.method);
      setReqPath(parsed.path);
      setHeaderRows(headerMapToRows(parsed.headers));
      setReqBody(parsed.body);
      setRepeaterMode('form');
    }
  }

  // Quick header preset injector (works seamlessly in both Raw HTTP and Form + Headers modes)
  function applyHeaderPreset(key: string, value: string) {
    setProxyError(null);
    if (repeaterMode === 'raw') {
      const parsed = parseRawHttpRequest(rawRequestText);
      if (parsed.error) {
        const nextHeaders = { ...rowsToHeaderMap(headerRows), [key]: value };
        setHeaderRows(headerMapToRows(nextHeaders));
        setRawRequestText(
          formatRawHttpRequest(method, reqPath.trim() || '/', nextHeaders, reqBody),
        );
        return;
      }
      const nextHeaders: Record<string, string> = {};
      let replaced = false;
      for (const [k, v] of Object.entries(parsed.headers)) {
        if (k.toLowerCase() === key.toLowerCase()) {
          nextHeaders[key] = value;
          replaced = true;
        } else {
          nextHeaders[k] = v;
        }
      }
      if (!replaced) nextHeaders[key] = value;
      setHeaderRows(headerMapToRows(nextHeaders));
      setRawRequestText(formatRawHttpRequest(parsed.method, parsed.path, nextHeaders, parsed.body));
    } else {
      const nextHeaders: Record<string, string> = {};
      let replaced = false;
      for (const [k, v] of Object.entries(rowsToHeaderMap(headerRows))) {
        if (k.toLowerCase() === key.toLowerCase()) {
          nextHeaders[key] = value;
          replaced = true;
        } else {
          nextHeaders[k] = v;
        }
      }
      if (!replaced) nextHeaders[key] = value;
      setHeaderRows(headerMapToRows(nextHeaders));
      setRawRequestText(formatRawHttpRequest(method, reqPath.trim() || '/', nextHeaders, reqBody));
    }
  }

  // Repeater send handler (supports both Raw HTTP and Form + Headers modes)
  const handleSendProxy = useCallback(
    async (opts?: { resetCookies?: boolean }) => {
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
            ...(opts?.resetCookies ? { resetCookies: true } : {}),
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
            ...(opts?.resetCookies ? { resetCookies: true } : {}),
          };
        }

        const res: LabProxyResponse = await sendLabProxyRequest(id, payload);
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
        if (currentEntry) {
          setDiffBaseEntry(currentEntry);
        }
        setCurrentEntry(entry);
        // Immediately sync authoritative live traffic stream so HTTP History updates without duplicates
        if (!capturePaused) {
          void pollTraffic();
        }
      } catch (e) {
        const err = e as ApiError;
        setProxyError(err.message || 'Proxy request failed.');
      } finally {
        setSending(false);
      }
    },
    [
      id,
      repeaterMode,
      rawRequestText,
      method,
      reqPath,
      headerRows,
      reqBody,
      history,
      currentEntry,
      capturePaused,
      pollTraffic,
    ],
  );

  // Flag submission (used both by top toolbar form and 1-click detected-flag banner)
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
        if (examContext.attemptId && examContext.stageIndex !== null) {
          const examRes = await submitExamFlag(examContext.attemptId, {
            stageIndex: examContext.stageIndex,
            flag: cleaned,
          });
          if (examRes.correct) {
            const roomHref = `/exam/${encodeURIComponent(examContext.attemptId)}`;
            if (examRes.passed) {
              setFlagBanner({
                kind: 'ok',
                text: 'Exam Passed! Download Official Certificate',
                linkHref: examRes.attempt.pdfUrl ?? roomHref,
                linkLabel: examRes.attempt.pdfUrl
                  ? 'Download Official Certificate ↗'
                  : 'Return to Exam Room →',
                external: Boolean(examRes.attempt.pdfUrl),
              });
            } else {
              setFlagBanner({
                kind: 'ok',
                text: `Stage ${examContext.stageIndex + 1} Passed ✓ — Return to Exam Room`,
                linkHref: roomHref,
                linkLabel: 'Return to Exam Room →',
              });
            }
            setFlagInput('');
            void lab.reload();
          } else {
            setFlagBanner({
              kind: 'err',
              text: 'Incorrect exam flag for this stage. Verify you captured the unique flag from this target.',
            });
          }
          return;
        }

        const res = await api<{ correct: boolean }>(`/labs/${id}/submit`, {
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
          void lab.reload();
          if (!isCapstone && !isExamMode) void hints.reload();
        } else {
          const wrong = formatWrongFlagMessage();
          setFlagBanner({ kind: 'err', text: wrong.what });
        }
      } catch (e) {
        const err = e as ApiError;
        const actionable = formatActionableError({
          status: err.status,
          code: err.code,
          message: err.message,
          retryAfterSec: err.retryAfterSec,
          traceId: err.traceId,
        });
        setFlagBanner({ kind: 'err', text: actionable.what });
      } finally {
        setSubmittingFlag(false);
      }
    },
    [id, isCapstone, isExamMode, examContext, lab, hints],
  );

  async function handleSubmitFlag(e: React.FormEvent) {
    e.preventDefault();
    await submitFlagToken(flagInput);
  }

  async function handleClearHistory() {
    try {
      const res = await clearLabTraffic(id);
      latestTrafficIdRef.current = res.latestId;
    } catch {
      // Clear locally even if runtime is unreachable
    }
    setHistory([]);
    setSelectedHistoryKey(null);
  }

  async function handleConfirmReset() {
    setResetBusy(true);
    try {
      await resetLab(id);
      setResetOpen(false);
      setActiveCookies([]);
      setHistory([]);
      setSelectedHistoryKey(null);
      latestTrafficIdRef.current = 0;
      setFlagBanner({
        kind: 'ok',
        text: 'Lab state, traffic history, and Repeater cookies reset cleanly.',
      });
      void lab.reload();
      void initializeLabFrame();
    } catch (e) {
      const err = e as ApiError;
      setResetOpen(false);
      setFlagBanner({ kind: 'err', text: err.message || 'Could not reset lab.' });
    } finally {
      setResetBusy(false);
    }
  }

  function loadHistoryIntoRepeater(entry: HistoryEntry) {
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
  }

  function sendToDecoder(text: string) {
    setDecoderInput(text);
    setDecoderOutput('');
    setDecoderError(null);
    if (text.trim().split('.').length === 3) {
      setJwtInput(text.trim());
    }
    setActiveTab('decoder');
  }

  function runDecoderTransform(fn: (v: string) => string) {
    setDecoderError(null);
    try {
      setDecoderOutput(fn(decoderInput));
    } catch (e) {
      setDecoderError(e instanceof Error ? e.message : 'Transform failed.');
    }
  }

  async function unlockHintLevel(level: number) {
    setHintBusyLevel(level);
    setHintFeedback(null);
    try {
      await api(`/labs/${id}/hints/${level}`, { method: 'POST', body: {} });
      setHintFeedback(`Hint L${level} unlocked.`);
      void hints.reload();
    } catch (e) {
      const err = e as ApiError;
      setHintFeedback(err.message || `Could not unlock hint L${level}.`);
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
      await api(`/labs/${id}/notes`, { method: 'POST', body: { text: cleaned } });
      setNoteStatus('Reflection note saved to your lab journal.');
      loadNotes();
      if (!isCapstone) void hints.reload();
    } catch (e) {
      const err = e as ApiError;
      setNoteStatus(err.message || 'Could not save note.');
    } finally {
      setSavingNote(false);
    }
  }

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return history.filter((h) => {
      if (historySourceFilter !== 'all' && h.source !== historySourceFilter) return false;
      if (!q) return true;
      return (
        h.path.toLowerCase().includes(q) ||
        h.method.toLowerCase().includes(q) ||
        String(h.status).includes(q) ||
        h.rawRequest.toLowerCase().includes(q) ||
        h.responseBody.toLowerCase().includes(q)
      );
    });
  }, [history, historySearch, historySourceFilter]);

  const selectedHistoryEntry = useMemo(
    () =>
      history.find((h) => h.key === selectedHistoryKey) ??
      (history.length > 0 ? history[history.length - 1] : null),
    [history, selectedHistoryKey],
  );

  const rawRequestPreviewParse = useMemo(
    () => (repeaterMode === 'raw' ? parseRawHttpRequest(rawRequestText) : null),
    [repeaterMode, rawRequestText],
  );

  const detectedRepeaterFlag = useMemo(
    () => (currentEntry ? detectFlagInText(currentEntry.responseBody) : null),
    [currentEntry],
  );

  const detectedHistoryFlag = useMemo(
    () => (selectedHistoryEntry ? detectFlagInText(selectedHistoryEntry.responseBody) : null),
    [selectedHistoryEntry],
  );

  const activeJwtCandidate = useMemo(() => {
    if (jwtInput.trim()) return jwtInput;
    const trimmed = decoderInput.trim().replace(/^Bearer\s+/i, '');
    return trimmed.split('.').length === 3 ? trimmed : '';
  }, [jwtInput, decoderInput]);

  const jwtInspection = useMemo(
    () => (activeJwtCandidate ? inspectJwt(activeJwtCandidate) : null),
    [activeJwtCandidate],
  );

  const responseDiff = useMemo(() => {
    if (!currentEntry || !diffBaseEntry) return null;
    const prevBody = formatPrettyBody(diffBaseEntry.responseBody, diffBaseEntry.contentType);
    const nextBody = formatPrettyBody(currentEntry.responseBody, currentEntry.contentType);
    return computeLineDiff(prevBody, nextBody);
  }, [currentEntry, diffBaseEntry]);

  if (lab.loading) {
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
  const noteLines = countValidNoteLines(scratchpad);
  const l3Ready = hasEnoughNoteLinesForL3(scratchpad);

  const showLeft = layoutMode !== 'app';
  const showRight = layoutMode !== 'tools';
  const isBottomDock = layoutMode === 'bottom';

  const leftPaneStyle: React.CSSProperties =
    layoutMode === 'tools'
      ? { flex: '1 1 0', width: '100%', height: '100%' }
      : isBottomDock
        ? { flex: '1 1 0', width: '100%' }
        : { flex: `0 0 ${splitPercent}%`, height: '100%' };

  const rightPaneStyle: React.CSSProperties =
    layoutMode === 'app'
      ? { flex: '1 1 0', width: '100%', height: '100%' }
      : isBottomDock
        ? { flex: `0 0 ${bottomSplitPercent}%`, width: '100%' }
        : { flex: '1 1 0', height: '100%' };

  const shellDragClass = isDragging
    ? isBottomDock
      ? styles.shellDraggingRow
      : styles.shellDraggingCol
    : '';

  return (
    <div className={`${styles.shell} ${shellDragClass}`}>
      {/* Single Ultra-Compact 46px Top Workspace Bar */}
      <header className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <Link
            href={
              examContext.attemptId
                ? `/exam/${encodeURIComponent(examContext.attemptId)}`
                : isExamMode
                  ? '/exam'
                  : `/labs/${id}`
            }
            className={styles.backLink}
          >
            {examContext.attemptId ? '← Exam Room' : isExamMode ? '← Exam' : '← Lab'}
          </Link>
          <h1
            className={styles.labTitle}
            title={`${displayTitle} (${DIFFICULTY_LABEL[difficulty]})`}
          >
            {displayTitle}
          </h1>
          <span
            className={`${styles.badge} ${d.solved ? styles.statusSolved : styles.statusUnsolved}`}
            role="status"
            aria-live="polite"
          >
            {d.solved ? 'SOLVED ✓' : 'NOT SOLVED'}
          </span>
        </div>

        <div className={styles.toolbarCenter}>
          <div className={styles.layoutGroup} role="group" aria-label="Workspace layout mode">
            {(
              [
                ['split', '◧ Split', 'Side-by-side Split'],
                ['bottom', '⬓ Bottom', 'Bottom Dock (Chrome DevTools style)'],
                ['tools', '◰ Tools', 'Maximize Security Tools'],
                ['app', '◱ App', 'Maximize Target App'],
              ] as const
            ).map(([mode, label, title]) => (
              <button
                key={mode}
                type="button"
                title={title}
                className={`${styles.layoutBtn} ${layoutMode === mode ? styles.layoutBtnActive : ''}`}
                onClick={() => applyLayoutPreset(mode)}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={styles.toolBtn}
            onClick={() => setResetOpen(true)}
            disabled={resetBusy}
            title="Reset lab state, traffic history, and Repeater cookies"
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
            >
              ↗
            </a>
          )}
        </div>

        <div className={styles.toolbarRight}>
          <form onSubmit={(e) => void handleSubmitFlag(e)} className={styles.flagForm}>
            <label htmlFor="workspace-flag" className="sr-only">
              Submit flag
            </label>
            <input
              id="workspace-flag"
              className={styles.flagInput}
              value={flagInput}
              onChange={(e) => setFlagInput(e.target.value)}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text');
                if (pasted) {
                  e.preventDefault();
                  setFlagInput(pasted.trim());
                }
              }}
              placeholder={d.solved ? 'Lab solved ✓' : 'Paste FLAG{...}'}
              autoComplete="off"
              spellCheck={false}
              maxLength={200}
            />
            <button
              type="submit"
              className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
              disabled={submittingFlag}
            >
              {submittingFlag ? '…' : 'Submit'}
            </button>
          </form>
        </div>
      </header>

      {flagBanner && (
        <div
          className={flagBanner.kind === 'ok' ? styles.bannerOk : styles.bannerErr}
          role="status"
          aria-live="polite"
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span>{flagBanner.text}</span>
            {flagBanner.linkHref &&
              flagBanner.linkLabel &&
              (flagBanner.external ? (
                <a
                  href={flagBanner.linkHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
                >
                  {flagBanner.linkLabel}
                </a>
              ) : (
                <Link
                  href={flagBanner.linkHref}
                  className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
                >
                  {flagBanner.linkLabel}
                </Link>
              ))}
          </span>
          <button
            type="button"
            className={styles.toolBtn}
            onClick={() => setFlagBanner(null)}
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}

      {/* Split / Bottom-Dock Panes */}
      <div
        className={`${styles.splitRoot} ${isBottomDock ? styles.splitRootBottom : ''}`}
        ref={splitRef}
      >
        {/* Burp-Lite Security Workbench (Left in Split, Bottom in Bottom Dock) */}
        {showLeft && (
          <section
            className={styles.leftPane}
            style={leftPaneStyle}
            aria-label="Security workbench"
          >
            <div className={styles.tabBar}>
              <div className={styles.tabs} role="tablist" aria-label="Workbench tools">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'history'}
                  className={`${styles.tab} ${activeTab === 'history' ? styles.tabActive : ''}`}
                  onClick={() => setActiveTab('history')}
                >
                  HTTP History
                  <span className={styles.tabCount}>{history.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'repeater'}
                  className={`${styles.tab} ${activeTab === 'repeater' ? styles.tabActive : ''}`}
                  onClick={() => setActiveTab('repeater')}
                >
                  Repeater
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'decoder'}
                  className={`${styles.tab} ${activeTab === 'decoder' ? styles.tabActive : ''}`}
                  onClick={() => setActiveTab('decoder')}
                >
                  Decoder &amp; JWT
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'brief'}
                  className={`${styles.tab} ${activeTab === 'brief' ? styles.tabActive : ''}`}
                  onClick={() => setActiveTab('brief')}
                >
                  Brief &amp; Hints
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                {capturePaused ? (
                  <span className={styles.pausedPill} title="Live HTTP traffic capture is paused">
                    ⏸ Paused
                  </span>
                ) : (
                  <span className={styles.livePill} title="Capturing live Target App HTTP traffic">
                    <span className={styles.liveDot} />
                    Live
                  </span>
                )}
                <span
                  className="muted"
                  style={{ fontSize: '0.7rem', fontFamily: 'var(--mono)', whiteSpace: 'nowrap' }}
                >
                  Cookies: {activeCookies.length}
                </span>
              </div>
            </div>

            <div className={styles.tabBody}>
              {/* TAB 1: BURP-STYLE LIVE HTTP HISTORY (2-Part Traffic Table + Request/Response Inspector) */}
              {activeTab === 'history' && (
                <>
                  <div className={styles.historyToolbar}>
                    <input
                      aria-label="Filter HTTP history"
                      className={styles.pathInput}
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder="Filter path, method, status, headers, or body…"
                    />
                    <div
                      className={styles.modeSwitch}
                      role="group"
                      aria-label="Filter traffic source"
                    >
                      {(
                        [
                          ['all', 'All'],
                          ['target', 'Target'],
                          ['repeater', 'Repeater'],
                        ] as const
                      ).map(([src, label]) => (
                        <button
                          key={src}
                          type="button"
                          className={`${styles.modeBtn} ${historySourceFilter === src ? styles.modeBtnActive : ''}`}
                          onClick={() => setHistorySourceFilter(src)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => setCapturePaused((p) => !p)}
                    >
                      {capturePaused ? '▶ Resume' : '⏸ Pause'}
                    </button>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => void handleClearHistory()}
                      disabled={history.length === 0}
                    >
                      Clear
                    </button>
                  </div>

                  {/* Top Half: Zero-Clipping Live Traffic Table */}
                  <div className={styles.sectionBox}>
                    <div className={styles.historyTableScroll}>
                      <table className={styles.historyTable}>
                        <colgroup>
                          <col className={styles.colSeq} />
                          <col className={styles.colMethod} />
                          <col className={styles.colPath} />
                          <col className={styles.colStatus} />
                          <col className={styles.colSize} />
                          <col className={styles.colTime} />
                          <col className={styles.colAct} />
                        </colgroup>
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Method</th>
                            <th>Path &amp; Query</th>
                            <th>Status</th>
                            <th>Size</th>
                            <th>Time</th>
                            <th className={styles.actCell} title="Send to Repeater">
                              ↗
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredHistory.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="muted" style={{ padding: 14 }}>
                                {history.length === 0
                                  ? 'Click around the Target App — every page load, login, form POST, and API call streams live here. Double-click any row to send to Repeater.'
                                  : 'No requests match your current filter.'}
                              </td>
                            </tr>
                          ) : (
                            [...filteredHistory].reverse().map((h) => {
                              const isSelected = selectedHistoryEntry?.key === h.key;
                              return (
                                <tr
                                  key={h.key}
                                  className={`${styles.historyRow} ${
                                    isSelected ? styles.historyRowSelected : ''
                                  }`}
                                  onClick={() => setSelectedHistoryKey(h.key)}
                                  onDoubleClick={() => loadHistoryIntoRepeater(h)}
                                  title="Click to inspect · Double-click to send to Repeater"
                                >
                                  <td className="mono">{h.seq}</td>
                                  <td
                                    className={`mono ${methodToneClass(h.method)}`}
                                    style={{ fontWeight: 700 }}
                                  >
                                    {h.method}
                                  </td>
                                  <td
                                    className={styles.pathCell}
                                    title={`${h.source === 'repeater' ? '[Repeater] ' : ''}${h.path}`}
                                  >
                                    {h.path}
                                  </td>
                                  <td className={`mono ${statusToneClass(h.status)}`}>
                                    {h.status}
                                  </td>
                                  <td className="mono">{formatBytes(h.sizeBytes)}</td>
                                  <td className="mono">{h.durationMs}ms</td>
                                  <td
                                    className={styles.actCell}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className={styles.iconActionBtn}
                                      onClick={() => loadHistoryIntoRepeater(h)}
                                      title="Send to Repeater"
                                      aria-label={`Send request #${h.seq} to Repeater`}
                                    >
                                      ↗
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Bottom Half: Full Raw Request & Response Inspector */}
                  {selectedHistoryEntry && (
                    <div className={`${styles.sectionBox} ${styles.inspectorCard}`}>
                      <div className={styles.inspectorTopHead}>
                        <div className={styles.inspectorSummary}>
                          <span
                            className={styles.inspectorPath}
                            title={`#${selectedHistoryEntry.seq} ${selectedHistoryEntry.method} ${selectedHistoryEntry.path}`}
                          >
                            #{selectedHistoryEntry.seq} {selectedHistoryEntry.method}{' '}
                            {selectedHistoryEntry.path}
                          </span>
                          <span className={statusToneClass(selectedHistoryEntry.status)}>
                            {selectedHistoryEntry.status}
                          </span>
                          <span
                            className={
                              selectedHistoryEntry.source === 'repeater'
                                ? styles.sourceBadgeRepeater
                                : styles.sourceBadgeTarget
                            }
                          >
                            {selectedHistoryEntry.source === 'repeater' ? 'Rep' : 'App'}
                          </span>
                        </div>
                        <div className={styles.inspectorActions}>
                          <div
                            className={styles.modeSwitch}
                            role="group"
                            aria-label="Inspector layout"
                          >
                            {(
                              [
                                ['request', 'Request'],
                                ['response', 'Response'],
                                ['split', 'Split'],
                              ] as const
                            ).map(([mode, label]) => (
                              <button
                                key={mode}
                                type="button"
                                className={`${styles.modeBtn} ${inspectorLayout === mode ? styles.modeBtnActive : ''}`}
                                onClick={() => setInspectorLayout(mode)}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            className={`${styles.toolBtn} ${styles.toolBtnCompact} ${styles.toolBtnPrimary}`}
                            onClick={() => loadHistoryIntoRepeater(selectedHistoryEntry)}
                            title="Send full request to Repeater"
                          >
                            ↗ Repeater
                          </button>
                          <button
                            type="button"
                            className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                            onClick={() => {
                              setDiffBaseEntry(selectedHistoryEntry);
                              setResponseView('diff');
                              setActiveTab('repeater');
                            }}
                            title="Use as Repeater Diff baseline"
                          >
                            Diff
                          </button>
                          <button
                            type="button"
                            className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                            onClick={() => sendToDecoder(selectedHistoryEntry.responseBody)}
                            title="Send response body to Decoder"
                          >
                            Decoder
                          </button>
                        </div>
                      </div>

                      {detectedHistoryFlag && (
                        <div style={{ padding: '8px 8px 0' }}>
                          <div className={styles.flagDetectBanner} role="status">
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap',
                              }}
                            >
                              <strong>Flag detected in response:</strong>
                              <code className={styles.flagDetectCode}>{detectedHistoryFlag}</code>
                            </div>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                type="button"
                                className={`${styles.toolBtn} ${styles.toolBtnCompact} ${styles.toolBtnPrimary}`}
                                disabled={submittingFlag}
                                onClick={() => {
                                  setFlagInput(detectedHistoryFlag);
                                  void submitFlagToken(detectedHistoryFlag);
                                }}
                              >
                                {submittingFlag ? 'Submitting…' : 'Submit Flag Now'}
                              </button>
                              <button
                                type="button"
                                className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                                onClick={() =>
                                  void navigator.clipboard?.writeText(detectedHistoryFlag)
                                }
                              >
                                Copy
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      <div
                        className={
                          inspectorLayout === 'split'
                            ? styles.inspectorGrid
                            : styles.inspectorSingle
                        }
                      >
                        {inspectorLayout !== 'response' && (
                          <div className={styles.inspectorPaneBox}>
                            <div className={styles.inspectorSubHead}>
                              <div className={styles.subTabs}>
                                <button
                                  type="button"
                                  className={`${styles.subTab} ${inspectorReqTab === 'raw' ? styles.subTabActive : ''}`}
                                  onClick={() => setInspectorReqTab('raw')}
                                >
                                  Request Raw
                                </button>
                                <button
                                  type="button"
                                  className={`${styles.subTab} ${inspectorReqTab === 'headers' ? styles.subTabActive : ''}`}
                                  onClick={() => setInspectorReqTab('headers')}
                                >
                                  Headers ({Object.keys(selectedHistoryEntry.requestHeaders).length}
                                  )
                                </button>
                              </div>
                              <button
                                type="button"
                                className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                                onClick={() => {
                                  void navigator.clipboard?.writeText(
                                    selectedHistoryEntry.rawRequest,
                                  );
                                  setCopiedInspectorPart('req');
                                  setTimeout(() => setCopiedInspectorPart(null), 1400);
                                }}
                              >
                                {copiedInspectorPart === 'req' ? 'Copied ✓' : 'Copy'}
                              </button>
                            </div>
                            {inspectorReqTab === 'raw' ? (
                              <pre className={styles.codeViewer}>
                                {selectedHistoryEntry.rawRequest}
                              </pre>
                            ) : (
                              <table className={styles.headersTable}>
                                <tbody>
                                  {Object.entries(selectedHistoryEntry.requestHeaders).map(
                                    ([k, v]) => (
                                      <tr key={k}>
                                        <th>{k}</th>
                                        <td>{v}</td>
                                      </tr>
                                    ),
                                  )}
                                </tbody>
                              </table>
                            )}
                          </div>
                        )}

                        {inspectorLayout !== 'request' && (
                          <div className={styles.inspectorPaneBox}>
                            <div className={styles.inspectorSubHead}>
                              <div className={styles.subTabs}>
                                {(
                                  [
                                    ['raw', 'Response Raw'],
                                    ['pretty', 'Pretty'],
                                    ['headers', 'Headers'],
                                  ] as const
                                ).map(([tab, label]) => (
                                  <button
                                    key={tab}
                                    type="button"
                                    className={`${styles.subTab} ${inspectorResTab === tab ? styles.subTabActive : ''}`}
                                    onClick={() => setInspectorResTab(tab)}
                                  >
                                    {label}
                                  </button>
                                ))}
                              </div>
                              <button
                                type="button"
                                className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                                onClick={() => {
                                  const text =
                                    inspectorResTab === 'pretty'
                                      ? formatPrettyBody(
                                          selectedHistoryEntry.responseBody,
                                          selectedHistoryEntry.contentType,
                                        )
                                      : selectedHistoryEntry.rawResponse;
                                  void navigator.clipboard?.writeText(text);
                                  setCopiedInspectorPart('res');
                                  setTimeout(() => setCopiedInspectorPart(null), 1400);
                                }}
                              >
                                {copiedInspectorPart === 'res' ? 'Copied ✓' : 'Copy'}
                              </button>
                            </div>
                            {inspectorResTab === 'raw' ? (
                              <pre className={styles.codeViewer}>
                                {selectedHistoryEntry.rawResponse}
                              </pre>
                            ) : inspectorResTab === 'pretty' ? (
                              <pre className={styles.codeViewer}>
                                {formatPrettyBody(
                                  selectedHistoryEntry.responseBody,
                                  selectedHistoryEntry.contentType,
                                ) || '(empty response body)'}
                              </pre>
                            ) : (
                              <table className={styles.headersTable}>
                                <tbody>
                                  {Object.entries(selectedHistoryEntry.responseHeaders).map(
                                    ([k, v]) => (
                                      <tr key={k}>
                                        <th>{k}</th>
                                        <td>{v}</td>
                                      </tr>
                                    ),
                                  )}
                                </tbody>
                              </table>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* TAB 2: BURP-STYLE PRO HTTP REPEATER */}
              {activeTab === 'repeater' && (
                <>
                  <div className={styles.repeaterBar}>
                    <div
                      className={styles.modeSwitch}
                      role="group"
                      aria-label="Repeater editor mode"
                    >
                      <button
                        type="button"
                        className={`${styles.modeBtn} ${repeaterMode === 'raw' ? styles.modeBtnActive : ''}`}
                        onClick={() => switchRepeaterMode('raw')}
                      >
                        Raw HTTP
                      </button>
                      <button
                        type="button"
                        className={`${styles.modeBtn} ${repeaterMode === 'form' ? styles.modeBtnActive : ''}`}
                        onClick={() => switchRepeaterMode('form')}
                      >
                        Form + Headers
                      </button>
                    </div>

                    {repeaterMode === 'form' && (
                      <>
                        <select
                          aria-label="HTTP method"
                          className={styles.methodSelect}
                          value={method}
                          onChange={(e) => setMethod(e.target.value as LabProxyMethod)}
                        >
                          {HTTP_METHODS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                        <input
                          aria-label="Relative lab request path"
                          className={styles.pathInput}
                          value={reqPath}
                          onChange={(e) => setReqPath(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
                              e.preventDefault();
                              void handleSendProxy();
                            }
                          }}
                          placeholder="/orders/1002 or /api/posts?visibility=published"
                          spellCheck={false}
                        />
                      </>
                    )}

                    {repeaterMode === 'raw' && (
                      <div className={styles.addressChip} style={{ flex: 1 }}>
                        {rawRequestPreviewParse?.error ? (
                          <span style={{ color: 'var(--warn)' }}>
                            {rawRequestPreviewParse.error}
                          </span>
                        ) : (
                          <span>
                            {rawRequestPreviewParse?.method} {rawRequestPreviewParse?.path} ·{' '}
                            {Object.keys(rawRequestPreviewParse?.headers ?? {}).length} headers
                          </span>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
                      onClick={() => void handleSendProxy()}
                      disabled={sending}
                      title="Send request (Ctrl+Enter)"
                    >
                      {sending ? 'Sending…' : 'Send (Ctrl+Enter)'}
                    </button>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      title="Reset Repeater lab cookie jar and re-initialize tenant session"
                      onClick={() => void handleSendProxy({ resetCookies: true })}
                      disabled={sending}
                    >
                      Fresh Session
                    </button>
                  </div>

                  {/* Request Editor Box */}
                  <div className={styles.sectionBox}>
                    <div className={styles.presetRow}>
                      <span className="muted" style={{ fontSize: '0.72rem', fontWeight: 600 }}>
                        Header presets:
                      </span>
                      {HEADER_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          className={styles.quickPill}
                          onClick={() => applyHeaderPreset(preset.key, preset.value)}
                          title={`Add or replace ${preset.key}: ${preset.value}`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    {repeaterMode === 'raw' ? (
                      <textarea
                        aria-label="Raw HTTP request editor"
                        className={styles.rawEditorArea}
                        value={rawRequestText}
                        onChange={(e) => setRawRequestText(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                            e.preventDefault();
                            void handleSendProxy();
                          }
                        }}
                        placeholder={'GET /orders/1002 HTTP/1.1\nAccept: application/json\n\n'}
                        spellCheck={false}
                      />
                    ) : (
                      <>
                        <div className={styles.sectionHead}>
                          <div className={styles.subTabs}>
                            <button
                              type="button"
                              className={`${styles.subTab} ${reqSubTab === 'headers' ? styles.subTabActive : ''}`}
                              onClick={() => setReqSubTab('headers')}
                            >
                              Headers ({headerRows.filter((r) => r.key.trim()).length})
                            </button>
                            <button
                              type="button"
                              className={`${styles.subTab} ${reqSubTab === 'body' ? styles.subTabActive : ''}`}
                              onClick={() => setReqSubTab('body')}
                            >
                              Body {reqBody.length > 0 ? `(${reqBody.length}B)` : ''}
                            </button>
                          </div>

                          {reqSubTab === 'headers' ? (
                            <button
                              type="button"
                              className={styles.toolBtn}
                              onClick={() =>
                                setHeaderRows((prev) => [
                                  ...prev,
                                  { id: `hdr-${Date.now()}`, key: '', value: '' },
                                ])
                              }
                            >
                              + Add Header
                            </button>
                          ) : (
                            <div className={styles.quickPaths}>
                              {QUICK_REPEATER_PATHS.map((p) => (
                                <button
                                  key={p}
                                  type="button"
                                  className={styles.quickPill}
                                  onClick={() => setReqPath(p)}
                                >
                                  {p}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {reqSubTab === 'headers' ? (
                          <div className={styles.kvList}>
                            {headerRows.map((row) => (
                              <div key={row.id} className={styles.kvRow}>
                                <input
                                  aria-label="Header name"
                                  className={styles.kvInput}
                                  value={row.key}
                                  placeholder="Header-Name"
                                  spellCheck={false}
                                  onChange={(e) =>
                                    setHeaderRows((prev) =>
                                      prev.map((r) =>
                                        r.id === row.id ? { ...r, key: e.target.value } : r,
                                      ),
                                    )
                                  }
                                />
                                <input
                                  aria-label="Header value"
                                  className={styles.kvInput}
                                  value={row.value}
                                  placeholder="Header value"
                                  spellCheck={false}
                                  onChange={(e) =>
                                    setHeaderRows((prev) =>
                                      prev.map((r) =>
                                        r.id === row.id ? { ...r, value: e.target.value } : r,
                                      ),
                                    )
                                  }
                                />
                                <button
                                  type="button"
                                  className={styles.toolBtn}
                                  aria-label="Remove header"
                                  onClick={() =>
                                    setHeaderRows((prev) => prev.filter((r) => r.id !== row.id))
                                  }
                                >
                                  ✕
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <textarea
                            aria-label="HTTP request body"
                            className={styles.editorArea}
                            value={reqBody}
                            onChange={(e) => setReqBody(e.target.value)}
                            onKeyDown={(e) => {
                              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                e.preventDefault();
                                void handleSendProxy();
                              }
                            }}
                            placeholder='{"username":"alice","password":"alice123"}'
                            spellCheck={false}
                          />
                        )}
                      </>
                    )}
                  </div>

                  {proxyError && (
                    <div className={styles.bannerErr} style={{ borderRadius: 8 }} role="alert">
                      <span>{proxyError}</span>
                    </div>
                  )}

                  {detectedRepeaterFlag && (
                    <div className={styles.flagDetectBanner} role="status">
                      <div
                        style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
                      >
                        <strong>Flag detected in response:</strong>
                        <code className={styles.flagDetectCode}>{detectedRepeaterFlag}</code>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
                          disabled={submittingFlag}
                          onClick={() => {
                            setFlagInput(detectedRepeaterFlag);
                            void submitFlagToken(detectedRepeaterFlag);
                          }}
                        >
                          {submittingFlag ? 'Submitting…' : 'Submit Flag Now'}
                        </button>
                        <button
                          type="button"
                          className={styles.toolBtn}
                          onClick={() => void navigator.clipboard?.writeText(detectedRepeaterFlag)}
                        >
                          Copy
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Response Viewer */}
                  <div className={styles.sectionBox}>
                    <div className={styles.sectionHead}>
                      <div className={styles.statusMeta}>
                        <span>Response</span>
                        {currentEntry ? (
                          <>
                            <span className={statusToneClass(currentEntry.status)}>
                              {currentEntry.status} {currentEntry.statusText}
                            </span>
                            <span className="muted">{currentEntry.durationMs} ms</span>
                            <span className="muted">{currentEntry.sizeBytes} B</span>
                            {currentEntry.truncated && (
                              <span style={{ color: 'var(--warn)' }}>(64 KB cap)</span>
                            )}
                          </>
                        ) : (
                          <span className="muted">Send a request to inspect live output</span>
                        )}
                      </div>

                      {currentEntry && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div className={styles.subTabs}>
                            {(
                              [
                                ['raw', 'Raw HTTP'],
                                ['pretty', 'Pretty JSON/HTML'],
                                ['headers', 'Headers'],
                                ['html', 'HTML'],
                                ['diff', 'Diff vs Prev'],
                              ] as const
                            ).map(([mode, label]) => (
                              <button
                                key={mode}
                                type="button"
                                className={`${styles.subTab} ${responseView === mode ? styles.subTabActive : ''}`}
                                onClick={() => setResponseView(mode)}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            className={styles.toolBtn}
                            onClick={() => {
                              const text =
                                responseView === 'raw'
                                  ? currentEntry.rawResponse
                                  : formatPrettyBody(
                                      currentEntry.responseBody,
                                      currentEntry.contentType,
                                    );
                              void navigator.clipboard?.writeText(text);
                              setCopiedRepeater(true);
                              setTimeout(() => setCopiedRepeater(false), 1400);
                            }}
                          >
                            {copiedRepeater ? 'Copied ✓' : 'Copy'}
                          </button>
                          <button
                            type="button"
                            className={styles.toolBtn}
                            onClick={() => sendToDecoder(currentEntry.responseBody)}
                          >
                            → Decoder
                          </button>
                        </div>
                      )}
                    </div>

                    {!currentEntry ? (
                      <div style={{ padding: 18, fontSize: '0.84rem' }} className="muted">
                        Tip: Click <strong>→ Repeater</strong> on any captured Target App row in{' '}
                        <strong>HTTP History</strong> to load its exact live Cookie, headers, and
                        payload here — then mutate paths, headers, or JSON/form bodies and press{' '}
                        <code>Ctrl+Enter</code>.
                      </div>
                    ) : responseView === 'raw' ? (
                      <pre className={styles.codeViewer}>
                        {currentEntry.rawResponse ||
                          formatRawHttpResponse(
                            currentEntry.status,
                            currentEntry.statusText,
                            currentEntry.responseHeaders,
                            currentEntry.responseBody,
                          )}
                      </pre>
                    ) : responseView === 'pretty' ? (
                      <pre className={styles.codeViewer}>
                        {formatPrettyBody(currentEntry.responseBody, currentEntry.contentType) ||
                          '(empty response body)'}
                      </pre>
                    ) : responseView === 'headers' ? (
                      <table className={styles.headersTable}>
                        <tbody>
                          {Object.entries(currentEntry.responseHeaders).map(([k, v]) => (
                            <tr key={k}>
                              <th>{k}</th>
                              <td>{v}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : responseView === 'html' ? (
                      <iframe
                        title="Sandboxed HTML response preview"
                        className={styles.htmlPreviewFrame}
                        sandbox=""
                        srcDoc={buildSandboxedHtmlPreview(currentEntry.responseBody, launchUrl)}
                      />
                    ) : responseDiff ? (
                      <div>
                        <div
                          style={{
                            padding: '6px 10px',
                            borderBottom: '1px solid var(--line)',
                            fontSize: '0.75rem',
                            fontFamily: 'var(--mono)',
                            display: 'flex',
                            gap: 12,
                          }}
                        >
                          <span className="muted">
                            Baseline #{diffBaseEntry?.seq} ({diffBaseEntry?.method}{' '}
                            {diffBaseEntry?.path}) → #{currentEntry.seq}
                          </span>
                          <span style={{ color: 'var(--success)' }}>
                            +{responseDiff.addedCount}
                          </span>
                          <span style={{ color: 'var(--danger)' }}>
                            -{responseDiff.removedCount}
                          </span>
                        </div>
                        <div className={styles.diffBox}>
                          {responseDiff.lines.map((line, idx) => (
                            <div
                              key={idx}
                              className={`${styles.diffLine} ${
                                line.type === 'added'
                                  ? styles.diffAdded
                                  : line.type === 'removed'
                                    ? styles.diffRemoved
                                    : styles.diffSame
                              }`}
                            >
                              <span className={styles.diffNum}>{line.oldLine ?? ''}</span>
                              <span className={styles.diffNum}>{line.newLine ?? ''}</span>
                              <span>
                                {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                              </span>
                              <span>{line.text}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div style={{ padding: 16, fontSize: '0.84rem' }} className="muted">
                        Send at least two requests (or choose a baseline from HTTP History) to view
                        a line-by-line diff.
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* TAB 3: DECODER & JWT */}
              {activeTab === 'decoder' && (
                <>
                  <div className={styles.decoderGrid}>
                    <div className={styles.sectionBox}>
                      <div className={styles.sectionHead}>
                        <span>Input</span>
                        <div style={{ display: 'flex', gap: 5 }}>
                          <button
                            type="button"
                            className={styles.toolBtn}
                            onClick={() => {
                              setDecoderInput(decoderOutput);
                              setDecoderOutput('');
                            }}
                            disabled={!decoderOutput}
                          >
                            Use Output
                          </button>
                          <button
                            type="button"
                            className={styles.toolBtn}
                            onClick={() => {
                              setDecoderInput('');
                              setDecoderOutput('');
                              setDecoderError(null);
                            }}
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                      <textarea
                        aria-label="Decoder input"
                        className={styles.editorArea}
                        style={{ minHeight: 130 }}
                        value={decoderInput}
                        onChange={(e) => setDecoderInput(e.target.value)}
                        placeholder="Paste Base64, Base64URL, URL-encoded payload, Hex, HTML entities, or a JWT token…"
                        spellCheck={false}
                      />
                    </div>

                    <div className={styles.sectionBox}>
                      <div className={styles.sectionHead}>
                        <span>Output</span>
                        <button
                          type="button"
                          className={styles.toolBtn}
                          disabled={!decoderOutput}
                          onClick={() => {
                            void navigator.clipboard.writeText(decoderOutput).then(() => {
                              setCopiedDecoder(true);
                              setTimeout(() => setCopiedDecoder(false), 1800);
                            });
                          }}
                        >
                          {copiedDecoder ? 'Copied ✓' : 'Copy'}
                        </button>
                      </div>
                      <textarea
                        aria-label="Decoder output"
                        className={styles.editorArea}
                        style={{ minHeight: 130 }}
                        value={decoderOutput}
                        readOnly
                        placeholder="Decoded or encoded result appears here…"
                        spellCheck={false}
                      />
                    </div>
                  </div>

                  <div className={styles.decoderActions}>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => runDecoderTransform(encodeBase64)}
                    >
                      Base64 Encode
                    </button>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => runDecoderTransform(decodeBase64)}
                    >
                      Base64 Decode
                    </button>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => runDecoderTransform(encodeBase64Url)}
                    >
                      Base64URL Encode
                    </button>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => runDecoderTransform(decodeBase64Url)}
                    >
                      Base64URL Decode
                    </button>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => runDecoderTransform(encodeUrl)}
                    >
                      URL Encode
                    </button>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => runDecoderTransform(decodeUrl)}
                    >
                      URL Decode
                    </button>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => runDecoderTransform(encodeHex)}
                    >
                      Hex Encode
                    </button>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => runDecoderTransform(decodeHex)}
                    >
                      Hex Decode
                    </button>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => runDecoderTransform(encodeHtmlEntities)}
                    >
                      HTML Encode
                    </button>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => runDecoderTransform(decodeHtmlEntities)}
                    >
                      HTML Decode
                    </button>
                  </div>

                  {decoderError && (
                    <div className={styles.bannerErr} style={{ borderRadius: 8 }} role="alert">
                      <span>{decoderError}</span>
                    </div>
                  )}

                  {/* JWT Visual Inspector */}
                  <div className={styles.sectionBox}>
                    <div className={styles.sectionHead}>
                      <span>JWT Visual Inspector</span>
                      <button
                        type="button"
                        className={styles.toolBtn}
                        onClick={() => setJwtInput(decoderInput.trim())}
                        disabled={!decoderInput.trim()}
                      >
                        Load from Decoder Input
                      </button>
                    </div>
                    <div style={{ padding: 10, borderBottom: '1px solid var(--line)' }}>
                      <input
                        aria-label="JWT token to inspect"
                        className={styles.pathInput}
                        style={{ width: '100%' }}
                        value={jwtInput}
                        onChange={(e) => setJwtInput(e.target.value)}
                        placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSJ9.signature"
                        spellCheck={false}
                      />
                    </div>

                    {!jwtInspection ? (
                      <div style={{ padding: 14, fontSize: '0.82rem' }} className="muted">
                        Paste any JWT above (or into the Decoder input) to inspect Header JSON,
                        Payload claims, expiration timestamps, and security warnings.
                      </div>
                    ) : !jwtInspection.valid ? (
                      <div style={{ padding: 14, fontSize: '0.82rem', color: 'var(--danger)' }}>
                        {jwtInspection.error}
                      </div>
                    ) : (
                      <div>
                        <div className={styles.jwtMetaRow}>
                          <span
                            className={`${styles.badge} ${jwtInspection.isAlgNone ? styles.diffExpert : styles.diffApprentice}`}
                          >
                            alg: {jwtInspection.alg ?? 'missing'}
                          </span>
                          <span
                            className={`${styles.badge} ${
                              jwtInspection.isExpired
                                ? styles.diffExpert
                                : jwtInspection.isNotYetValid
                                  ? styles.diffPractitioner
                                  : styles.diffApprentice
                            }`}
                          >
                            {jwtInspection.isExpired
                              ? 'Expired'
                              : jwtInspection.isNotYetValid
                                ? 'Not Yet Valid'
                                : jwtInspection.exp !== null
                                  ? 'Active'
                                  : 'No Exp'}
                          </span>
                          {jwtInspection.iatIso && (
                            <span className="muted mono">iat: {jwtInspection.iatIso}</span>
                          )}
                          {jwtInspection.expIso && (
                            <span className="muted mono">exp: {jwtInspection.expIso}</span>
                          )}
                        </div>

                        {jwtInspection.warnings.length > 0 && (
                          <div
                            style={{
                              padding: '8px 12px',
                              background: 'rgba(251, 191, 36, 0.08)',
                              borderBottom: '1px solid var(--line)',
                            }}
                          >
                            <ul className={styles.warningList}>
                              {jwtInspection.warnings.map((w, i) => (
                                <li key={i}>{w}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className={styles.jwtGrid} style={{ padding: 10 }}>
                          <div className={styles.sectionBox}>
                            <div className={styles.sectionHead}>
                              <span>Header</span>
                            </div>
                            <pre className={styles.codeViewer}>
                              {JSON.stringify(jwtInspection.header, null, 2)}
                            </pre>
                          </div>
                          <div className={styles.sectionBox}>
                            <div className={styles.sectionHead}>
                              <span>Payload</span>
                            </div>
                            <pre className={styles.codeViewer}>
                              {JSON.stringify(jwtInspection.payload, null, 2)}
                            </pre>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* TAB 4: BRIEF, HINTS & NOTES */}
              {activeTab === 'brief' && (
                <>
                  <div className={styles.sectionBox}>
                    <div className={styles.sectionHead}>
                      <span>Lab Objective Brief</span>
                      <span className="muted mono">{d.id}</span>
                    </div>
                    <div style={{ padding: 12, fontSize: '0.88rem' }}>
                      {d.brief ? (
                        <Markdown text={d.brief} />
                      ) : (
                        <p className="muted">
                          Explore the target application, identify the vulnerability, and capture
                          your personal <code>FLAG&#123;...&#125;</code>.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Strictly omit hints for Capstone labs */}
                  {!isCapstone && (
                    <div className={styles.sectionBox}>
                      <div className={styles.sectionHead}>
                        <span>Progressive Hint Ladder</span>
                        {hints.data && (
                          <span className="muted mono">Unlocked: L{hints.data.level}</span>
                        )}
                      </div>
                      <div
                        style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}
                      >
                        {hintFeedback && (
                          <p className="small muted" style={{ margin: 0 }}>
                            {hintFeedback}
                          </p>
                        )}
                        {(hints.data?.levels ?? []).map((lv) => (
                          <div key={lv.level} className={styles.hintCard}>
                            <div className={styles.hintCardHead}>
                              <span>
                                L{lv.level} · {lv.title}
                              </span>
                              {lv.unlocked ? (
                                <span className={`${styles.badge} ${styles.diffApprentice}`}>
                                  Unlocked
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className={styles.toolBtn}
                                  disabled={hintBusyLevel === lv.level}
                                  onClick={() => void unlockHintLevel(lv.level)}
                                >
                                  {hintBusyLevel === lv.level
                                    ? 'Unlocking…'
                                    : `Unlock L${lv.level}`}
                                </button>
                              )}
                            </div>
                            {lv.unlocked && lv.text ? (
                              <div style={{ fontSize: '0.85rem' }}>
                                <Markdown text={lv.text} />
                              </div>
                            ) : lv.condition ? (
                              <p className="muted small" style={{ margin: 0 }}>
                                Requirement: {lv.condition.need} (Current: {lv.condition.have})
                              </p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Auto-saved Scratchpad Notes */}
                  <div className={styles.sectionBox}>
                    <div className={styles.sectionHead}>
                      <span>Scratchpad &amp; Investigation Notes (auto-saved)</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="muted" style={{ fontSize: '0.73rem' }}>
                          {noteLines} lines {l3Ready ? '✓ L3 ready' : ''}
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
                      style={{ minHeight: 150, fontFamily: 'var(--sans)' }}
                      value={scratchpad}
                      onChange={(e) => setScratchpad(e.target.value)}
                      placeholder="Record endpoints, payloads, credentials, and hypotheses here. Drafts auto-save in your browser; save 3+ lines to unlock L3 hints."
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
              )}
            </div>
          </section>
        )}

        {/* Draggable Divider (vertical in Split, horizontal in Bottom Dock) */}
        {showLeft && showRight && (
          <div
            role="separator"
            aria-orientation={isBottomDock ? 'horizontal' : 'vertical'}
            aria-label="Resize workspace panes"
            className={`${styles.divider} ${isBottomDock ? styles.dividerHorizontal : ''} ${
              isDragging ? styles.dividerActive : ''
            }`}
            onPointerDown={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
          />
        )}

        {/* Live Target App Browser (Right in Split, Full-Width Top in Bottom Dock) */}
        {showRight && (
          <section
            className={styles.rightPane}
            style={rightPaneStyle}
            aria-label="Live target application browser"
          >
            <div className={styles.browserBar}>
              <div
                className={styles.browserSwitch}
                role="group"
                aria-label="Target companion views"
              >
                {COMPANION_TARGETS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    title={t.title}
                    className={`${styles.browserSwitchBtn} ${
                      companionTarget === t.key ? styles.browserSwitchBtnActive : ''
                    }`}
                    onClick={() => navigateIframe(t.key)}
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
                  onClick={() => {
                    const matched = [...history]
                      .reverse()
                      .find((h) => h.path === iframePathLabel && h.source === 'target');
                    if (matched) {
                      loadHistoryIntoRepeater(matched);
                    } else {
                      setMethod('GET');
                      setReqPath(iframePathLabel);
                      setRawRequestText(
                        formatRawHttpRequest(
                          'GET',
                          iframePathLabel,
                          rowsToHeaderMap(headerRows),
                          '',
                        ),
                      );
                      setActiveTab('repeater');
                    }
                  }}
                  title="Load current target page request into Repeater"
                >
                  → Repeater
                </button>
                <button
                  type="button"
                  className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                  onClick={reloadIframe}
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
                    onClick={() => void initializeLabFrame()}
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
        )}
      </div>

      <ConfirmDialog
        open={resetOpen}
        title="Reset this lab?"
        description="Restores a clean starting state and clears your Repeater cookie jar for this lab."
        bullets={[
          'Resets your current session state and attempt counters for this lab only.',
          'Keeps your account, solved labs, and browser scratchpad draft intact.',
        ]}
        confirmLabel="Reset lab"
        cancelLabel="Cancel"
        tone="danger"
        busy={resetBusy}
        onConfirm={() => void handleConfirmReset()}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
}
