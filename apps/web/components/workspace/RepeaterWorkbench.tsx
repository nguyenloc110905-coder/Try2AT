'use client';
import Link from 'next/link';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import { ApiError, sendLabProxyRequest } from '@/lib/api';
import {
  computeLineDiff,
  detectFlagInText,
  formatRawHttpRequest,
  formatRawHttpResponse,
  parseRawHttpRequest,
} from '@/lib/decoder';
import type { LabProxyMethod, LabProxyResponse } from '@/lib/types';
import {
  HEADER_PRESETS,
  HTTP_METHODS,
  MAX_RANGE_REQUESTS,
  QUICK_REPEATER_PATHS,
  RANGE_PACING_MS,
  buildSandboxedHtmlPreview,
  extractCookieHeaderFromMap,
  formatPrettyBody,
  headerMapToRows,
  parseRangePlaceholder,
  rowsToHeaderMap,
  type HeaderRow,
  type HistoryEntry,
  type RangeSweepResult,
  type RepeaterEditorMode,
  type RequestSubTab,
  type ResponseViewMode,
} from './types';

function statusToneClass(status: number): string {
  if (status >= 200 && status < 300) return styles.status2xx;
  if (status >= 300 && status < 400) return styles.status3xx;
  if (status >= 400 && status < 500) return styles.status4xx;
  return styles.status5xx;
}

export interface RepeaterWorkbenchProps {
  labId: string;
  launchUrl: string | null;
  solved?: boolean;
  isExamMode?: boolean;
  isFreePlan?: boolean;
  repeaterMode: RepeaterEditorMode;
  onSwitchRepeaterMode: (mode: RepeaterEditorMode) => void;
  method: LabProxyMethod;
  onChangeMethod: (m: LabProxyMethod) => void;
  reqPath: string;
  onChangeReqPath: (p: string) => void;
  headerRows: HeaderRow[];
  onChangeHeaderRows: React.Dispatch<React.SetStateAction<HeaderRow[]>>;
  reqBody: string;
  onChangeReqBody: (b: string) => void;
  rawRequestText: string;
  onChangeRawRequestText: (raw: string) => void;
  sending: boolean;
  proxyError: string | null;
  onClearProxyError?: () => void;
  onSendProxy: (opts?: { resetCookies?: boolean }) => void;
  effectiveCookieNames: string[];
  onGetSyncedCallerCookies?: (explicitCookieHeader?: string) => Record<string, string>;
  onSyncTargetCookies?: () => { count: number; names: string[] };
  currentEntry: HistoryEntry | null;
  diffBaseEntry: HistoryEntry | null;
  onSelectEntry: (entry: HistoryEntry) => void;
  onUpdateActiveCookies: (cookies: Array<{ name: string; value: string }>) => void;
  responseView: ResponseViewMode;
  onChangeResponseView: (mode: ResponseViewMode) => void;
  onSendToDecoder: (body: string) => void;
  submittingFlag: boolean;
  onSubmitDetectedFlag: (flag: string) => void;
}

const RepeaterWorkbench = memo(function RepeaterWorkbench({
  labId,
  launchUrl,
  solved = false,
  isExamMode = false,
  isFreePlan = false,
  repeaterMode,
  onSwitchRepeaterMode,
  method,
  onChangeMethod,
  reqPath,
  onChangeReqPath,
  headerRows,
  onChangeHeaderRows,
  reqBody,
  onChangeReqBody,
  rawRequestText,
  onChangeRawRequestText,
  sending,
  proxyError,
  onClearProxyError,
  onSendProxy,
  effectiveCookieNames,
  onGetSyncedCallerCookies,
  onSyncTargetCookies,
  currentEntry,
  diffBaseEntry,
  onSelectEntry,
  onUpdateActiveCookies,
  responseView,
  onChangeResponseView,
  onSendToDecoder,
  submittingFlag,
  onSubmitDetectedFlag,
}: RepeaterWorkbenchProps) {
  const [reqSubTab, setReqSubTab] = useState<RequestSubTab>('headers');
  const [copiedRepeater, setCopiedRepeater] = useState(false);
  const [sendPulseId, setSendPulseId] = useState(0);
  const [cookieSyncNotice, setCookieSyncNotice] = useState<string | null>(null);
  const cookieSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function triggerSendProxy(opts?: { resetCookies?: boolean }) {
    setSendPulseId((n) => n + 1);
    onSendProxy(opts);
  }

  useEffect(() => {
    return () => {
      if (cookieSyncTimerRef.current) clearTimeout(cookieSyncTimerRef.current);
    };
  }, []);

  function handleSyncTargetCookies() {
    if (!onSyncTargetCookies) return;
    const res = onSyncTargetCookies();
    if (cookieSyncTimerRef.current) clearTimeout(cookieSyncTimerRef.current);
    setCookieSyncNotice(
      res.count > 0
        ? `Synced ${res.count} cookie${res.count === 1 ? '' : 's'}`
        : 'No Target cookies yet',
    );
    cookieSyncTimerRef.current = setTimeout(() => {
      setCookieSyncNotice(null);
    }, 2400);
  }

  // Intruder-Lite Range Runner state (strictly capped at 20 requests, 100ms pacing)
  const [rangeOpen, setRangeOpen] = useState(false);
  const [rangeRunning, setRangeRunning] = useState(false);
  const [rangeProgress, setRangeProgress] = useState({ done: 0, total: 0 });
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [rangeProRequired, setRangeProRequired] = useState(false);
  const [rangeResults, setRangeResults] = useState<RangeSweepResult[]>([]);
  const rangeAbortRef = useRef(false);

  const effectiveRawTemplate = useMemo(
    () =>
      repeaterMode === 'raw'
        ? rawRequestText
        : formatRawHttpRequest(method, reqPath.trim() || '/', rowsToHeaderMap(headerRows), reqBody),
    [repeaterMode, rawRequestText, method, reqPath, headerRows, reqBody],
  );

  const parsedRange = useMemo(
    () => parseRangePlaceholder(effectiveRawTemplate),
    [effectiveRawTemplate],
  );

  const rawRequestPreviewParse = useMemo(
    () => (repeaterMode === 'raw' ? parseRawHttpRequest(rawRequestText) : null),
    [repeaterMode, rawRequestText],
  );

  const detectedRepeaterFlag = useMemo(
    () => (isExamMode || !currentEntry ? null : detectFlagInText(currentEntry.responseBody)),
    [isExamMode, currentEntry],
  );

  // Auto-clear Range Runner error banner when lab becomes solved or request template changes
  useEffect(() => {
    if (solved) {
      setRangeError(null);
      setRangeProRequired(false);
    }
  }, [solved]);

  useEffect(() => {
    setRangeError(null);
    setRangeProRequired(false);
  }, [effectiveRawTemplate, repeaterMode]);

  const responseDiff = useMemo(() => {
    if (!currentEntry || !diffBaseEntry) return null;
    const prevBody = formatPrettyBody(diffBaseEntry.responseBody, diffBaseEntry.contentType);
    const nextBody = formatPrettyBody(currentEntry.responseBody, currentEntry.contentType);
    return computeLineDiff(prevBody, nextBody);
  }, [currentEntry, diffBaseEntry]);

  function applyHeaderPreset(key: string, value: string) {
    if (repeaterMode === 'raw') {
      const parsed = parseRawHttpRequest(rawRequestText);
      if (parsed.error) {
        const nextHeaders = { ...rowsToHeaderMap(headerRows), [key]: value };
        onChangeHeaderRows(headerMapToRows(nextHeaders));
        onChangeRawRequestText(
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
      onChangeHeaderRows(headerMapToRows(nextHeaders));
      onChangeRawRequestText(
        formatRawHttpRequest(parsed.method, parsed.path, nextHeaders, parsed.body),
      );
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
      onChangeHeaderRows(headerMapToRows(nextHeaders));
      onChangeRawRequestText(
        formatRawHttpRequest(method, reqPath.trim() || '/', nextHeaders, reqBody),
      );
    }
  }

  function insertSampleRangeMarker() {
    if (repeaterMode === 'raw') {
      if (rawRequestText.includes('§')) return;
      const lines = rawRequestText.split(/\r?\n/);
      const first = lines[0] ?? 'GET / HTTP/1.1';
      const replacedFirst = first.replace(/\/\d+(\b|$)/, '/§1001-1010§');
      if (replacedFirst !== first) {
        lines[0] = replacedFirst;
        onChangeRawRequestText(lines.join('\n'));
      } else {
        const parts = first.split(' ');
        if (parts.length >= 2) {
          parts[1] = `${parts[1].replace(/\/+$/, '')}/§1001-1010§`;
          lines[0] = parts.join(' ');
          onChangeRawRequestText(lines.join('\n'));
        }
      }
    } else {
      if (reqPath.includes('§')) return;
      const replaced = reqPath.replace(/\/\d+(\b|$)/, '/§1001-1010§');
      onChangeReqPath(
        replaced !== reqPath ? replaced : `${reqPath.replace(/\/+$/, '')}/§1001-1010§`,
      );
    }
  }

  async function runRangeSweep() {
    setRangeError(null);
    setRangeProRequired(false);
    onClearProxyError?.();
    if (!parsedRange) {
      setRangeError(
        'Insert a numeric range placeholder like §1001-1010§ inside the path, header, or body first.',
      );
      return;
    }
    if (parsedRange.error) {
      setRangeError(parsedRange.error);
      return;
    }

    const values = parsedRange.values.slice(0, MAX_RANGE_REQUESTS);
    rangeAbortRef.current = false;
    setRangeRunning(true);
    setRangeResults([]);
    setRangeProgress({ done: 0, total: values.length });

    try {
      for (let i = 0; i < values.length; i++) {
        if (rangeAbortRef.current) break;
        const val = values[i];
        const expandedRaw = effectiveRawTemplate.replace(parsedRange.token, val);
        const expandedParsed = parseRawHttpRequest(expandedRaw);
        const explicitCookieHeader = expandedParsed.error
          ? undefined
          : extractCookieHeaderFromMap(expandedParsed.headers);
        const callerCookies = onGetSyncedCallerCookies?.(explicitCookieHeader);
        const res: LabProxyResponse = await sendLabProxyRequest(labId, {
          rawRequest: expandedRaw,
          ...(callerCookies && Object.keys(callerCookies).length > 0 ? { callerCookies } : {}),
          intruderLite: true,
        });
        onUpdateActiveCookies(res.cookies);
        const entry: HistoryEntry = {
          key: `rng-${Date.now()}-${i}`,
          seq: i + 1,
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
        const detected = isExamMode ? null : detectFlagInText(res.response.body);
        setRangeResults((prev) => [
          ...prev,
          {
            payload: val,
            status: res.response.status,
            statusText: res.response.statusText,
            length: res.response.responseLength ?? res.response.sizeBytes,
            durationMs: res.response.durationMs,
            detectedFlag: detected,
            entry,
          },
        ]);
        setRangeProgress({ done: i + 1, total: values.length });
        if (i === 0 || detected) {
          onSelectEntry(entry);
        }
        if (i < values.length - 1 && !rangeAbortRef.current) {
          await new Promise((r) => setTimeout(r, RANGE_PACING_MS));
        }
      }
    } catch (e) {
      const err = e as ApiError;
      const isProErr =
        err.code === 'pro_required' ||
        (err.status === 403 && /pro plan required|pro_required/i.test(err.message ?? ''));
      setRangeProRequired(isProErr);
      setRangeError(
        err.message ||
          (isProErr
            ? 'Pro plan required to run Intruder-Lite Range Runner sweeps.'
            : 'Range Runner sweep stopped due to a proxy error.'),
      );
    } finally {
      setRangeRunning(false);
    }
  }

  return (
    <div className={styles.repeaterPanel}>
      {sendPulseId > 0 && (
        <div key={sendPulseId} className={styles.repeaterSweepBar} aria-hidden="true" />
      )}
      <div className={styles.repeaterBar}>
        <div className={styles.modeSwitch} role="group" aria-label="Repeater editor mode">
          <button
            type="button"
            className={`${styles.modeBtn} ${repeaterMode === 'raw' ? styles.modeBtnActive : ''}`}
            onClick={() => onSwitchRepeaterMode('raw')}
          >
            Raw HTTP
          </button>
          <button
            type="button"
            className={`${styles.modeBtn} ${repeaterMode === 'form' ? styles.modeBtnActive : ''}`}
            onClick={() => onSwitchRepeaterMode('form')}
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
              onChange={(e) => onChangeMethod(e.target.value as LabProxyMethod)}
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
              onChange={(e) => onChangeReqPath(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
                  e.preventDefault();
                  triggerSendProxy();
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
              <span style={{ color: 'var(--warn)' }}>{rawRequestPreviewParse.error}</span>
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
          className={`${styles.toolBtn} ${rangeOpen ? styles.toolBtnActive : ''}`}
          onClick={() => setRangeOpen((v) => !v)}
          title={
            isFreePlan
              ? 'Pro feature: Intruder-Lite numeric range sweep (§1001-1010§, max 20 requests)'
              : 'Educational Intruder-Lite numeric range sweep (§1001-1010§, max 20 requests)'
          }
        >
          <span>⚡ Range Runner</span>
          {isFreePlan && <span className={styles.proTagInline}>PRO</span>}
        </button>

        <button
          type="button"
          className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
          onClick={() => {
            setRangeError(null);
            triggerSendProxy();
          }}
          disabled={sending || rangeRunning}
          title="Send request (Ctrl+Enter)"
        >
          {sending ? 'Sending…' : 'Send (Ctrl+Enter)'}
        </button>
        <button
          type="button"
          className={styles.toolBtn}
          title="Reset Repeater lab cookie jar and re-initialize tenant session"
          onClick={() => {
            setRangeError(null);
            triggerSendProxy({ resetCookies: true });
          }}
          disabled={sending || rangeRunning}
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
          <span
            className="muted mono"
            style={{ marginLeft: 'auto', fontSize: '0.71rem', whiteSpace: 'nowrap' }}
            title={
              effectiveCookieNames.length > 0
                ? `Active cookies: ${effectiveCookieNames.join(', ')}`
                : 'No cookies in request header or Repeater jar'
            }
          >
            Cookies: {effectiveCookieNames.length}
          </span>
          {onSyncTargetCookies && (
            <button
              type="button"
              className={styles.quickPill}
              onClick={handleSyncTargetCookies}
              title="Refresh Cookie header in Repeater from the latest captured Target App traffic"
            >
              Sync Cookies
            </button>
          )}
          {cookieSyncNotice && (
            <span
              role="status"
              aria-live="polite"
              className="mono"
              style={{ fontSize: '0.7rem', color: 'var(--success)', whiteSpace: 'nowrap' }}
            >
              {cookieSyncNotice}
            </span>
          )}
        </div>

        {repeaterMode === 'raw' ? (
          <textarea
            aria-label="Raw HTTP request editor"
            className={styles.rawEditorArea}
            value={rawRequestText}
            onChange={(e) => onChangeRawRequestText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                triggerSendProxy();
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
                    onChangeHeaderRows((prev) => [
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
                      onClick={() => onChangeReqPath(p)}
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
                        onChangeHeaderRows((prev) =>
                          prev.map((r) => (r.id === row.id ? { ...r, key: e.target.value } : r)),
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
                        onChangeHeaderRows((prev) =>
                          prev.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r)),
                        )
                      }
                    />
                    <button
                      type="button"
                      className={styles.toolBtn}
                      aria-label="Remove header"
                      onClick={() =>
                        onChangeHeaderRows((prev) => prev.filter((r) => r.id !== row.id))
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
                onChange={(e) => onChangeReqBody(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    triggerSendProxy();
                  }
                }}
                placeholder='{"username":"alice","password":"alice123"}'
                spellCheck={false}
              />
            )}
          </>
        )}
      </div>

      {/* Safe Educational Intruder-Lite Range Runner */}
      {rangeOpen && (
        <div className={styles.rangePanel} aria-label="Range Runner Intruder-Lite">
          <div className={styles.rangeControls}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>⚡ Range Runner (Intruder-Lite)</strong>
              {isFreePlan && <span className={styles.proTagInline}>PRO</span>}
              <span className="muted mono">
                {parsedRange
                  ? parsedRange.error
                    ? `Invalid: ${parsedRange.token}`
                    : `${parsedRange.token} (${parsedRange.values.length} reqs · ${RANGE_PACING_MS}ms pacing)`
                  : 'Place §1001-1010§ in your request (max 20 reqs)'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {!parsedRange && (
                <button
                  type="button"
                  className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                  onClick={insertSampleRangeMarker}
                >
                  Insert §1001-1010§
                </button>
              )}
              {rangeRunning ? (
                <button
                  type="button"
                  className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                  onClick={() => {
                    rangeAbortRef.current = true;
                  }}
                >
                  Stop ({rangeProgress.done}/{rangeProgress.total})
                </button>
              ) : (
                <button
                  type="button"
                  className={`${styles.toolBtn} ${styles.toolBtnCompact} ${styles.toolBtnPrimary}`}
                  disabled={sending || !parsedRange || Boolean(parsedRange.error)}
                  onClick={() => void runRangeSweep()}
                >
                  Run Sweep
                </button>
              )}
            </div>
          </div>

          {(rangeError || parsedRange?.error) && (
            <div
              className={styles.bannerErr}
              style={{ borderBottom: '1px solid var(--line)' }}
              role="alert"
            >
              <span>{rangeError ?? parsedRange?.error}</span>
              {(rangeProRequired || /pro_required|pro plan required/i.test(rangeError ?? '')) && (
                <Link href="/billing" className={styles.upgradeInlineLink}>
                  Upgrade to Pro →
                </Link>
              )}
            </div>
          )}

          {rangeResults.length > 0 && (
            <div className={styles.rangeTableWrap}>
              <table className={styles.rangeTable}>
                <thead>
                  <tr>
                    <th>Payload</th>
                    <th>Status</th>
                    <th>Length</th>
                    <th>Time</th>
                    <th>Signal</th>
                  </tr>
                </thead>
                <tbody>
                  {rangeResults.map((row) => (
                    <tr
                      key={row.entry.key}
                      className={`${styles.historyRow} ${
                        currentEntry?.key === row.entry.key ? styles.historyRowSelected : ''
                      }`}
                      onClick={() => onSelectEntry(row.entry)}
                      title="Click to inspect full response below"
                    >
                      <td>{row.payload}</td>
                      <td className={statusToneClass(row.status)}>
                        {row.status} {row.statusText}
                      </td>
                      <td>{row.length} B</td>
                      <td>{row.durationMs}ms</td>
                      <td>
                        {row.detectedFlag ? (
                          <span style={{ color: 'var(--success)', fontWeight: 700 }}>
                            FLAG detected ✓
                          </span>
                        ) : (
                          <span className="muted">Inspect</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {proxyError && (
        <div className={styles.bannerErr} style={{ borderRadius: 8 }} role="alert">
          <span>{proxyError}</span>
        </div>
      )}

      {!isExamMode && detectedRepeaterFlag && (
        <div className={styles.flagDetectBanner} role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong>Flag detected in response:</strong>
            <code className={styles.flagDetectCode}>{detectedRepeaterFlag}</code>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
              disabled={submittingFlag}
              onClick={() => onSubmitDetectedFlag(detectedRepeaterFlag)}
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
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
                    onClick={() => onChangeResponseView(mode)}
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
                      : formatPrettyBody(currentEntry.responseBody, currentEntry.contentType);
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
                onClick={() => onSendToDecoder(currentEntry.responseBody)}
              >
                → Decoder
              </button>
            </div>
          )}
        </div>

        {!currentEntry ? (
          <div style={{ padding: 18, fontSize: '0.84rem' }} className="muted">
            Tip: Click <strong>→ Repeater</strong> on any captured Target App row in{' '}
            <strong>HTTP History</strong> to load its exact live Cookie, headers, and payload here —
            then mutate paths, headers, or JSON/form bodies and press <code>Ctrl+Enter</code>.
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
                Baseline #{diffBaseEntry?.seq} ({diffBaseEntry?.method} {diffBaseEntry?.path}) → #
                {currentEntry.seq}
              </span>
              <span style={{ color: 'var(--success)' }}>+{responseDiff.addedCount}</span>
              <span style={{ color: 'var(--danger)' }}>-{responseDiff.removedCount}</span>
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
                  <span>{line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}</span>
                  <span>{line.text}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div style={{ padding: 16, fontSize: '0.84rem' }} className="muted">
            Send at least two requests (or choose a baseline from HTTP History) to view a
            line-by-line diff.
          </div>
        )}
      </div>
    </div>
  );
});

export default RepeaterWorkbench;
