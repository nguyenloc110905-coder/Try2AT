'use client';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import {
  computeLineDiff,
  detectFlagInText,
  formatRawHttpRequest,
  formatRawHttpResponse,
  parseRawHttpRequest,
} from '@/lib/decoder';
import type { LabProxyMethod } from '@/lib/types';
import {
  retryWorkspaceSessionStorage,
  useWorkspaceSessionState,
} from '@/lib/use-workspace-session-state';
import {
  HEADER_PRESETS,
  HTTP_METHODS,
  QUICK_REPEATER_PATHS,
  buildSandboxedHtmlPreview,
  formatPrettyBody,
  headerMapToRows,
  rowsToHeaderMap,
  type HeaderRow,
  type HistoryEntry,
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
  sessionScope: string | null;
  launchUrl: string | null;
  isExamMode?: boolean;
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
  forgeStorageError: boolean;
  forgeReadError: boolean;
  onChangeRawRequestText: (raw: string) => void;
  sending: boolean;
  proxyError: string | null;
  onSendProxy: (opts?: { resetCookies?: boolean }) => void;
  effectiveCookieNames: string[];
  onSyncTargetCookies?: () => { count: number; names: string[] };
  currentEntry: HistoryEntry | null;
  diffBaseEntry: HistoryEntry | null;
  responseView: ResponseViewMode;
  onChangeResponseView: (mode: ResponseViewMode) => void;
  onSendToDecoder: (body: string) => void;
  submittingFlag: boolean;
  onSubmitDetectedFlag: (flag: string) => void;
  onOpenVolley: () => void;
  onFlipMethod: () => void;
}

const RepeaterWorkbench = memo(function RepeaterWorkbench({
  sessionScope,
  launchUrl,
  isExamMode = false,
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
  forgeStorageError,
  forgeReadError,
  onChangeRawRequestText,
  sending,
  proxyError,
  onSendProxy,
  effectiveCookieNames,
  onSyncTargetCookies,
  currentEntry,
  diffBaseEntry,
  responseView,
  onChangeResponseView,
  onSendToDecoder,
  submittingFlag,
  onSubmitDetectedFlag,
  onOpenVolley,
  onFlipMethod,
}: RepeaterWorkbenchProps) {
  const [reqSubTab, setReqSubTab] = useWorkspaceSessionState<RequestSubTab>(
    sessionScope,
    'forge-form-tab',
    'headers',
  );
  const [copiedRepeater, setCopiedRepeater] = useState(false);
  const [temporaryEditor, setTemporaryEditor] = useState(false);
  const [sendPulseId, setSendPulseId] = useState(0);
  const [cookieSyncNotice, setCookieSyncNotice] = useState<string | null>(null);
  const cookieSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function triggerSendProxy(opts?: { resetCookies?: boolean }) {
    setSendPulseId((n) => n + 1);
    onSendProxy(opts);
  }

  useEffect(() => {
    setTemporaryEditor(false);
  }, [sessionScope]);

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

  const rawRequestPreviewParse = useMemo(
    () => (repeaterMode === 'raw' ? parseRawHttpRequest(rawRequestText) : null),
    [repeaterMode, rawRequestText],
  );

  const detectedRepeaterFlag = useMemo(
    () => (isExamMode || !currentEntry ? null : detectFlagInText(currentEntry.responseBody)),
    [isExamMode, currentEntry],
  );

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

  if (forgeReadError && !temporaryEditor) {
    return (
      <div className={styles.repeaterPanel} role="alert">
        <p>
          Saved Forge data could not be read. Your saved data has not been overwritten. Check
          browser storage and try again.
        </p>
        <button type="button" className="btn btn-secondary" onClick={retryWorkspaceSessionStorage}>
          Retry loading
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setTemporaryEditor(true)}>
          Use temporary editor
        </button>
      </div>
    );
  }

  return (
    <div className={styles.repeaterPanel}>
      {forgeReadError && temporaryEditor && (
        <p role="alert" className="form-err">
          Some Forge changes cannot be saved while the stored data is unreadable. Copy your work
          before leaving this page.
        </p>
      )}
      {!forgeReadError && forgeStorageError && (
        <div role="alert" className="form-err">
          Forge changes could not be saved in this browser session. Keep this tab open and allow
          site storage or free space before retrying.{' '}
          <button type="button" className="btn btn-ghost" onClick={retryWorkspaceSessionStorage}>
            Retry saving
          </button>
        </div>
      )}
      {sendPulseId > 0 && (
        <div key={sendPulseId} className={styles.repeaterSweepBar} aria-hidden="true" />
      )}
      <div className={styles.repeaterBar}>
        <div
          className={styles.modeSwitch}
          role="group"
          aria-label="Forge editor mode"
          data-tour="forge-mode"
        >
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
          className={styles.toolBtn}
          onClick={onOpenVolley}
          title="Vary this request many times in Volley"
          data-tour="forge-volley"
        >
          → Volley
        </button>
        <button
          type="button"
          className={styles.toolBtn}
          onClick={onFlipMethod}
          title="Turn a GET into a form POST, or the other way round"
          data-tour="forge-flip"
        >
          GET ⇄ POST
        </button>

        <button
          type="button"
          className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
          onClick={() => {
            triggerSendProxy();
          }}
          disabled={sending}
          title="Send request (Ctrl+Enter)"
          data-tour="forge-send"
        >
          {sending ? 'Sending…' : 'Send (Ctrl+Enter)'}
        </button>
        <button
          type="button"
          className={styles.toolBtn}
          title="Reset Forge lab cookie jar and re-initialize tenant session"
          data-tour="forge-fresh"
          onClick={() => {
            triggerSendProxy({ resetCookies: true });
          }}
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
              data-tour="forge-presets"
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
                : 'No cookies in request header or Forge jar'
            }
          >
            Cookies: {effectiveCookieNames.length}
          </span>
          {onSyncTargetCookies && (
            <button
              type="button"
              className={styles.quickPill}
              onClick={handleSyncTargetCookies}
              title="Refresh Cookie header in Forge from the latest captured Target App traffic"
              data-tour="forge-cookies"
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
                → Cipher
              </button>
            </div>
          )}
        </div>

        {!currentEntry ? (
          <div style={{ padding: 18, fontSize: '0.84rem' }} className="muted">
            Tip: Click <strong>→ Forge</strong> on any captured Target App row in{' '}
            <strong>Traffic</strong> to load its exact live Cookie, headers, and payload here — then
            mutate paths, headers, or JSON/form bodies and press <code>Ctrl+Enter</code>.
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
            Send at least two requests (or choose a baseline from Traffic) to view a line-by-line
            diff.
          </div>
        )}
      </div>
    </div>
  );
});

export default RepeaterWorkbench;
