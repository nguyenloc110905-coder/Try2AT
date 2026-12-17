'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import InlineError from '@/components/InlineError';
import Markdown from '@/components/Markdown';
import Skeleton from '@/components/Skeleton';
import { countValidNoteLines, hasEnoughNoteLinesForL3 } from '@/components/hint-confirm';
import { ApiError, api, fetchLabNotes, resetLab, sendLabProxyRequest } from '@/lib/api';
import {
  computeLineDiff,
  decodeBase64,
  decodeBase64Url,
  decodeHex,
  decodeHtmlEntities,
  decodeUrl,
  encodeBase64,
  encodeBase64Url,
  encodeHex,
  encodeHtmlEntities,
  encodeUrl,
  inspectJwt,
} from '@/lib/decoder';
import { formatActionableError, formatWrongFlagMessage } from '@/lib/error-messages';
import { DIFFICULTY_LABEL, type Difficulty, getTopicForLab } from '@/lib/topics';
import type { Hints, LabDetail, LabNoteItem, LabProxyMethod, LabProxyResponse } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import styles from './workspace.module.css';

type LeftTab = 'repeater' | 'history' | 'decoder' | 'brief';
type LayoutMode = '50/50' | '40/60' | 'tools' | 'app';
type RequestSubTab = 'headers' | 'body';
type ResponseViewMode = 'pretty' | 'raw' | 'headers' | 'html' | 'diff';
type CompanionTarget = 'app' | 'mail' | 'sandbox' | 'webhooks';

interface HeaderRow {
  id: string;
  key: string;
  value: string;
}

interface HistoryEntry {
  seq: number;
  ts: number;
  method: LabProxyMethod;
  path: string;
  requestHeaders: Record<string, string>;
  requestBody: string;
  status: number;
  statusText: string;
  durationMs: number;
  sizeBytes: number;
  truncated: boolean;
  contentType: string;
  responseHeaders: Record<string, string>;
  setCookies: string[];
  responseBody: string;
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

const COMPANION_TARGETS: ReadonlyArray<{
  key: CompanionTarget;
  label: string;
  relPath: string;
}> = [
  { key: 'app', label: 'Target App', relPath: '/' },
  { key: 'mail', label: 'Email Client', relPath: '/mail' },
  { key: 'sandbox', label: 'Response Sandbox', relPath: '/sandbox' },
  { key: 'webhooks', label: 'Webhook Inspector', relPath: '/webhooks' },
];

const QUICK_REPEATER_PATHS = ['/', '/api/products', '/account', '/orders', '/api/status'];

const DIFF_BADGE_CLASS: Record<Difficulty, string> = {
  apprentice: styles.diffApprentice,
  practitioner: styles.diffPractitioner,
  expert: styles.diffExpert,
};

function statusToneClass(status: number): string {
  if (status >= 200 && status < 300) return styles.status2xx;
  if (status >= 300 && status < 400) return styles.status3xx;
  if (status >= 400 && status < 500) return styles.status4xx;
  return styles.status5xx;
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

function parseRawHeaders(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.replace(/\r\n/g, '\n').split('\n')) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (key && /^[A-Za-z0-9-]+$/.test(key)) {
      out[key] = val;
    }
  }
  return out;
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

function headerMapToRaw(map: Record<string, string>): string {
  return Object.entries(map)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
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

  const lab = useApi<LabDetail>(`/labs/${id}`);
  const isCapstone = lab.data?.mode === 'capstone';
  const isExamMode = Boolean(lab.data?.examMode);
  const hints = useApi<Hints>(lab.data && !isCapstone && !isExamMode ? `/labs/${id}/hints` : null);

  // Split layout & drag state
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('50/50');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [isDragging, setIsDragging] = useState(false);
  const splitRef = useRef<HTMLDivElement | null>(null);

  // Active left workbench tab
  const [activeTab, setActiveTab] = useState<LeftTab>('repeater');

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
  const [flagBanner, setFlagBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Reset confirmation
  const [resetOpen, setResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  // Repeater state
  const [method, setMethod] = useState<LabProxyMethod>('GET');
  const [reqPath, setReqPath] = useState<string>('/');
  const [reqSubTab, setReqSubTab] = useState<RequestSubTab>('headers');
  const [rawHeadersMode, setRawHeadersMode] = useState(false);
  const [headerRows, setHeaderRows] = useState<HeaderRow[]>([
    { id: 'hdr-accept', key: 'Accept', value: 'application/json, text/html' },
  ]);
  const [rawHeadersText, setRawHeadersText] = useState('Accept: application/json, text/html');
  const [reqBody, setReqBody] = useState('');
  const [sending, setSending] = useState(false);
  const [proxyError, setProxyError] = useState<string | null>(null);
  const [activeCookies, setActiveCookies] = useState<Array<{ name: string; value: string }>>([]);

  // Current & previous response for Diff
  const [currentEntry, setCurrentEntry] = useState<HistoryEntry | null>(null);
  const [diffBaseEntry, setDiffBaseEntry] = useState<HistoryEntry | null>(null);
  const [responseView, setResponseView] = useState<ResponseViewMode>('pretty');

  // HTTP History state
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [selectedHistorySeq, setSelectedHistorySeq] = useState<number | null>(null);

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

  // Smooth pointer drag for split divider
  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: PointerEvent) => {
      const rect = splitRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.max(22, Math.min(78, Math.round(pct * 10) / 10));
      setSplitPercent(clamped);
      setLayoutMode('50/50');
    };
    const onUp = () => setIsDragging(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isDragging]);

  function applyLayoutPreset(mode: LayoutMode) {
    setLayoutMode(mode);
    if (mode === '50/50') setSplitPercent(50);
    else if (mode === '40/60') setSplitPercent(40);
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

  // Repeater send handler
  const handleSendProxy = useCallback(
    async (opts?: { resetCookies?: boolean }) => {
      const cleanPath = reqPath.trim() || '/';
      setSending(true);
      setProxyError(null);
      const headersMap = rawHeadersMode
        ? parseRawHeaders(rawHeadersText)
        : rowsToHeaderMap(headerRows);
      try {
        const res: LabProxyResponse = await sendLabProxyRequest(id, {
          method,
          path: cleanPath,
          headers: headersMap,
          body: method === 'GET' || method === 'HEAD' ? undefined : reqBody,
          ...(opts?.resetCookies ? { resetCookies: true } : {}),
        });
        setActiveCookies(res.cookies);
        const seq = (history[history.length - 1]?.seq ?? 0) + 1;
        const entry: HistoryEntry = {
          seq,
          ts: Date.now(),
          method: res.request.method,
          path: res.request.path,
          requestHeaders: headersMap,
          requestBody: method === 'GET' || method === 'HEAD' ? '' : reqBody,
          status: res.response.status,
          statusText: res.response.statusText,
          durationMs: res.response.durationMs,
          sizeBytes: res.response.sizeBytes,
          truncated: res.response.truncated,
          contentType: res.response.contentType,
          responseHeaders: res.response.headers,
          setCookies: res.response.setCookies,
          responseBody: res.response.body,
        };
        if (currentEntry) {
          setDiffBaseEntry(currentEntry);
        }
        setCurrentEntry(entry);
        setHistory((prev) => [...prev, entry]);
        setSelectedHistorySeq(seq);
      } catch (e) {
        const err = e as ApiError;
        setProxyError(err.message || 'Proxy request failed.');
      } finally {
        setSending(false);
      }
    },
    [
      id,
      method,
      reqPath,
      rawHeadersMode,
      rawHeadersText,
      headerRows,
      reqBody,
      history,
      currentEntry,
    ],
  );

  // Flag submission
  async function handleSubmitFlag(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = flagInput.trim();
    if (!cleaned) {
      setFlagBanner({ kind: 'err', text: 'Paste a FLAG{...} token before submitting.' });
      return;
    }
    setSubmittingFlag(true);
    setFlagBanner(null);
    try {
      const res = await api<{ correct: boolean }>(`/labs/${id}/submit`, {
        method: 'POST',
        body: { flag: cleaned },
      });
      if (res.correct) {
        setFlagBanner({
          kind: 'ok',
          text: isCapstone
            ? 'Correct! Capstone assessment solved.'
            : 'Correct! Lab solved — official Solution (L4) writeup is now unlocked.',
        });
        setFlagInput('');
        void lab.reload();
        if (!isCapstone) void hints.reload();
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
  }

  async function handleConfirmReset() {
    setResetBusy(true);
    try {
      await resetLab(id);
      setResetOpen(false);
      setActiveCookies([]);
      setFlagBanner({ kind: 'ok', text: 'Lab state and Repeater cookies reset cleanly.' });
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
    setRawHeadersText(headerMapToRaw(entry.requestHeaders));
    setReqBody(entry.requestBody);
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
    if (!q) return history;
    return history.filter(
      (h) =>
        h.path.toLowerCase().includes(q) ||
        h.method.toLowerCase().includes(q) ||
        String(h.status).includes(q) ||
        h.responseBody.toLowerCase().includes(q),
    );
  }, [history, historySearch]);

  const selectedHistoryEntry = useMemo(
    () => history.find((h) => h.seq === selectedHistorySeq) ?? null,
    [history, selectedHistorySeq],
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
  const leftWidth = layoutMode === 'tools' ? '100%' : `${splitPercent}%`;
  const rightWidth = layoutMode === 'app' ? '100%' : `${100 - splitPercent}%`;

  return (
    <div className={styles.shell}>
      {/* Top Workspace Toolbar */}
      <header className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <Link href={isExamMode ? '/exam' : `/labs/${id}`} className={styles.backLink}>
            {isExamMode ? '← Exam Room' : '← Back to Lab'}
          </Link>
          <h1 className={styles.labTitle} title={displayTitle}>
            {displayTitle}
          </h1>
          {isExamMode ? (
            <span className={`${styles.badge} ${styles.diffExpert}`}>Exam Mode · Zero Hints</span>
          ) : isCapstone ? (
            <span className={`${styles.badge} ${styles.diffExpert}`}>Capstone</span>
          ) : (
            <span className={`${styles.badge} ${DIFF_BADGE_CLASS[difficulty]}`}>
              {DIFFICULTY_LABEL[difficulty]}
            </span>
          )}
          <span
            className={`${styles.badge} ${d.solved ? styles.statusSolved : styles.statusUnsolved}`}
            role="status"
            aria-live="polite"
          >
            {d.solved ? 'SOLVED ✓' : 'NOT SOLVED'}
          </span>
        </div>

        <div className={styles.toolbarCenter}>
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
              placeholder={d.solved ? 'Lab already solved ✓' : 'Paste FLAG{...}'}
              autoComplete="off"
              spellCheck={false}
              maxLength={200}
            />
            <button
              type="submit"
              className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
              disabled={submittingFlag}
            >
              {submittingFlag ? 'Checking…' : 'Submit'}
            </button>
          </form>
        </div>

        <div className={styles.toolbarRight}>
          <div className={styles.layoutGroup} role="group" aria-label="Workspace split layout">
            {(
              [
                ['50/50', '50/50'],
                ['40/60', '40/60'],
                ['tools', 'Maximize Tools'],
                ['app', 'Maximize App'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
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
          >
            Reset Lab
          </button>

          {launchUrl && (
            <a
              href={launchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.toolBtn}
            >
              Open in New Tab ↗
            </a>
          )}
        </div>
      </header>

      {flagBanner && (
        <div
          className={flagBanner.kind === 'ok' ? styles.bannerOk : styles.bannerErr}
          role="status"
          aria-live="polite"
        >
          <span>{flagBanner.text}</span>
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

      {/* Split Panes */}
      <div className={styles.splitRoot} ref={splitRef}>
        {/* Left Pane — Burp-Lite Security Workbench */}
        {showLeft && (
          <section
            className={styles.leftPane}
            style={{ width: leftWidth }}
            aria-label="Security workbench"
          >
            <div className={styles.tabBar}>
              <div className={styles.tabs} role="tablist" aria-label="Workbench tools">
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
                  Brief, Hints &amp; Notes
                </button>
              </div>
              <span className="muted" style={{ fontSize: '0.72rem', fontFamily: 'var(--mono)' }}>
                Cookies: {activeCookies.length}
              </span>
            </div>

            <div className={styles.tabBody}>
              {/* TAB 1: REPEATER */}
              {activeTab === 'repeater' && (
                <>
                  <div className={styles.repeaterBar}>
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
                      placeholder="/orders or /api/posts?visibility=published"
                      spellCheck={false}
                    />
                    <button
                      type="button"
                      className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
                      onClick={() => void handleSendProxy()}
                      disabled={sending}
                    >
                      {sending ? 'Sending…' : 'Send'}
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

                  <div className={styles.quickPaths}>
                    <span className="muted" style={{ fontSize: '0.72rem' }}>
                      Quick paths:
                    </span>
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

                  {/* Request Editor */}
                  <div className={styles.sectionBox}>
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
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className={styles.toolBtn}
                            onClick={() => {
                              if (!rawHeadersMode) {
                                setRawHeadersText(headerMapToRaw(rowsToHeaderMap(headerRows)));
                                setRawHeadersMode(true);
                              } else {
                                setHeaderRows(headerMapToRows(parseRawHeaders(rawHeadersText)));
                                setRawHeadersMode(false);
                              }
                            }}
                          >
                            {rawHeadersMode ? 'Key-Value View' : 'Raw Headers'}
                          </button>
                          {!rawHeadersMode && (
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
                              + Header
                            </button>
                          )}
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className={styles.toolBtn}
                            onClick={() => {
                              const nextMap = {
                                ...(rawHeadersMode
                                  ? parseRawHeaders(rawHeadersText)
                                  : rowsToHeaderMap(headerRows)),
                                'Content-Type': 'application/json',
                              };
                              setHeaderRows(headerMapToRows(nextMap));
                              setRawHeadersText(headerMapToRaw(nextMap));
                            }}
                          >
                            JSON Header
                          </button>
                          <button
                            type="button"
                            className={styles.toolBtn}
                            onClick={() => {
                              const nextMap = {
                                ...(rawHeadersMode
                                  ? parseRawHeaders(rawHeadersText)
                                  : rowsToHeaderMap(headerRows)),
                                'Content-Type': 'application/x-www-form-urlencoded',
                              };
                              setHeaderRows(headerMapToRows(nextMap));
                              setRawHeadersText(headerMapToRaw(nextMap));
                            }}
                          >
                            Form Header
                          </button>
                        </div>
                      )}
                    </div>

                    {reqSubTab === 'headers' ? (
                      rawHeadersMode ? (
                        <textarea
                          aria-label="Raw HTTP request headers"
                          className={styles.editorArea}
                          value={rawHeadersText}
                          onChange={(e) => setRawHeadersText(e.target.value)}
                          placeholder={'Content-Type: application/json\nX-Custom-Header: value'}
                          spellCheck={false}
                        />
                      ) : (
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
                      )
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
                  </div>

                  {proxyError && (
                    <div className={styles.bannerErr} style={{ borderRadius: 8 }} role="alert">
                      <span>{proxyError}</span>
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
                                ['pretty', 'Pretty'],
                                ['raw', 'Raw'],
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
                            onClick={() => sendToDecoder(currentEntry.responseBody)}
                          >
                            → Decoder
                          </button>
                        </div>
                      )}
                    </div>

                    {!currentEntry ? (
                      <div style={{ padding: 18, fontSize: '0.84rem' }} className="muted">
                        Tip: Use Repeater to craft custom <code>GET</code> / <code>POST</code> /{' '}
                        <code>PATCH</code> / <code>DELETE</code> requests directly against your
                        isolated lab instance. Session cookies are tracked automatically per lab
                        tenant.
                      </div>
                    ) : responseView === 'pretty' ? (
                      <pre className={styles.codeViewer}>
                        {formatPrettyBody(currentEntry.responseBody, currentEntry.contentType) ||
                          '(empty response body)'}
                      </pre>
                    ) : responseView === 'raw' ? (
                      <pre className={styles.codeViewer}>
                        {currentEntry.responseBody || '(empty response body)'}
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
                        srcDoc={currentEntry.responseBody}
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

              {/* TAB 2: HTTP HISTORY */}
              {activeTab === 'history' && (
                <>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input
                      aria-label="Filter HTTP history"
                      className={styles.pathInput}
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder="Filter by method, path, status, or response text…"
                    />
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => {
                        setHistory([]);
                        setSelectedHistorySeq(null);
                      }}
                      disabled={history.length === 0}
                    >
                      Clear
                    </button>
                  </div>

                  <div className={styles.sectionBox}>
                    <div style={{ overflowX: 'auto' }}>
                      <table className={styles.historyTable}>
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Method</th>
                            <th>Path</th>
                            <th>Status</th>
                            <th>Length</th>
                            <th>Time</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredHistory.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="muted" style={{ padding: 16 }}>
                                {history.length === 0
                                  ? 'No Repeater requests captured yet.'
                                  : 'No requests match your filter.'}
                              </td>
                            </tr>
                          ) : (
                            [...filteredHistory].reverse().map((h) => (
                              <tr
                                key={h.seq}
                                className={`${styles.historyRow} ${
                                  selectedHistorySeq === h.seq ? styles.historyRowSelected : ''
                                }`}
                                onClick={() => setSelectedHistorySeq(h.seq)}
                              >
                                <td className="mono">{h.seq}</td>
                                <td className="mono" style={{ fontWeight: 700 }}>
                                  {h.method}
                                </td>
                                <td className={styles.pathCell} title={h.path}>
                                  {h.path}
                                </td>
                                <td className={`mono ${statusToneClass(h.status)}`}>{h.status}</td>
                                <td className="mono">{h.sizeBytes} B</td>
                                <td className="mono">{h.durationMs} ms</td>
                                <td
                                  onClick={(e) => e.stopPropagation()}
                                  style={{ display: 'flex', gap: 5 }}
                                >
                                  <button
                                    type="button"
                                    className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
                                    onClick={() => loadHistoryIntoRepeater(h)}
                                  >
                                    Send to Repeater
                                  </button>
                                  <button
                                    type="button"
                                    className={styles.toolBtn}
                                    onClick={() => {
                                      setDiffBaseEntry(h);
                                      setResponseView('diff');
                                      setActiveTab('repeater');
                                    }}
                                  >
                                    Diff Base
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {selectedHistoryEntry && (
                    <div className={styles.sectionBox}>
                      <div className={styles.sectionHead}>
                        <span className="mono">
                          #{selectedHistoryEntry.seq} {selectedHistoryEntry.method}{' '}
                          {selectedHistoryEntry.path} → {selectedHistoryEntry.status}
                        </span>
                        <button
                          type="button"
                          className={styles.toolBtn}
                          onClick={() => sendToDecoder(selectedHistoryEntry.responseBody)}
                        >
                          Send Body to Decoder
                        </button>
                      </div>
                      <pre className={styles.codeViewer}>
                        {formatPrettyBody(
                          selectedHistoryEntry.responseBody,
                          selectedHistoryEntry.contentType,
                        ) || '(empty body)'}
                      </pre>
                    </div>
                  )}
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

        {/* Draggable Split Divider */}
        {showLeft && showRight && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize workspace panes"
            className={`${styles.divider} ${isDragging ? styles.dividerActive : ''}`}
            onPointerDown={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
          />
        )}

        {/* Right Pane — Live Target App Browser */}
        {showRight && (
          <section
            className={styles.rightPane}
            style={{ width: rightWidth }}
            aria-label="Live target application browser"
          >
            <div className={styles.browserBar}>
              <div className={styles.browserTools}>
                {COMPANION_TARGETS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className={`${styles.toolBtn} ${
                      companionTarget === t.key ? styles.toolBtnActive : ''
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

              <div className={styles.browserTools}>
                <button
                  type="button"
                  className={styles.toolBtn}
                  onClick={() => {
                    setReqPath(iframePathLabel);
                    setActiveTab('repeater');
                  }}
                  title="Copy current path to Repeater"
                >
                  → Repeater
                </button>
                <button
                  type="button"
                  className={styles.toolBtn}
                  onClick={reloadIframe}
                  disabled={!iframeSrc}
                >
                  Reload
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
