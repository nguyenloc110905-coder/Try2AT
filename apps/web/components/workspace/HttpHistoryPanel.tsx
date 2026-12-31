'use client';
import { memo, useMemo, useState } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import { detectFlagInText } from '@/lib/decoder';
import {
  formatBytes,
  formatPrettyBody,
  type HistoryEntry,
  type HistorySourceFilter,
  type InspectorLayout,
  type InspectorReqTab,
  type InspectorResTab,
  type TrafficStreamMode,
} from './types';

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

export interface HttpHistoryPanelProps {
  history: HistoryEntry[];
  isExamMode?: boolean;
  selectedHistoryKey: string | null;
  onSelectHistoryKey: (key: string) => void;
  capturePaused: boolean;
  streamMode: TrafficStreamMode;
  onToggleCapturePaused: () => void;
  onClearHistory: () => void;
  clearError: string | null;
  clearing: boolean;
  inspectorLayout: InspectorLayout;
  onChangeInspectorLayout: (layout: InspectorLayout) => void;
  onSendToRepeater: (entry: HistoryEntry) => void;
  onUseAsDiffBaseline: (entry: HistoryEntry) => void;
  onSendToDecoder: (body: string) => void;
  submittingFlag: boolean;
  onSubmitDetectedFlag: (flag: string) => void;
}

const HttpHistoryPanel = memo(function HttpHistoryPanel({
  history,
  isExamMode = false,
  selectedHistoryKey,
  onSelectHistoryKey,
  capturePaused,
  streamMode,
  onToggleCapturePaused,
  onClearHistory,
  clearError,
  clearing,
  inspectorLayout,
  onChangeInspectorLayout,
  onSendToRepeater,
  onUseAsDiffBaseline,
  onSendToDecoder,
  submittingFlag,
  onSubmitDetectedFlag,
}: HttpHistoryPanelProps) {
  const [historySearch, setHistorySearch] = useState('');
  const [historySourceFilter, setHistorySourceFilter] = useState<HistorySourceFilter>('all');
  const [inspectorReqTab, setInspectorReqTab] = useState<InspectorReqTab>('raw');
  const [inspectorResTab, setInspectorResTab] = useState<InspectorResTab>('raw');
  const [copiedInspectorPart, setCopiedInspectorPart] = useState<'req' | 'res' | 'flag' | null>(
    null,
  );
  const [copyError, setCopyError] = useState(false);
  const copyText = async (text: string, part: 'req' | 'res' | 'flag') => {
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      setCopyError(false);
      setCopiedInspectorPart(part);
      setTimeout(() => setCopiedInspectorPart(null), 1400);
    } catch {
      setCopiedInspectorPart(null);
      setCopyError(true);
    }
  };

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
      selectedHistoryKey === null
        ? history.length > 0
          ? history[history.length - 1]
          : null
        : (history.find((h) => h.key === selectedHistoryKey) ?? null),
    [history, selectedHistoryKey],
  );

  const detectedHistoryFlag = useMemo(
    () =>
      isExamMode || !selectedHistoryEntry
        ? null
        : detectFlagInText(selectedHistoryEntry.responseBody),
    [isExamMode, selectedHistoryEntry],
  );

  return (
    <>
      {copyError && (
        <div className={styles.bannerErr} role="alert">
          Could not copy. Select and copy the text manually.
        </div>
      )}
      <div className={styles.historyToolbar}>
        <input
          aria-label="Filter traffic"
          className={styles.pathInput}
          value={historySearch}
          onChange={(e) => setHistorySearch(e.target.value)}
          placeholder="Filter requests…"
          data-tour="traffic-filter"
        />
        <div
          className={styles.modeSwitch}
          role="group"
          aria-label="Filter traffic source"
          data-tour="traffic-filter"
        >
          {(
            [
              ['all', 'All'],
              ['target', 'Target'],
              ['repeater', 'Forge'],
            ] as const
          ).map(([src, label]) => (
            <button
              key={src}
              type="button"
              aria-pressed={historySourceFilter === src}
              className={`${styles.modeBtn} ${historySourceFilter === src ? styles.modeBtnActive : ''}`}
              onClick={() => setHistorySourceFilter(src)}
            >
              {label}
            </button>
          ))}
        </div>
        {capturePaused ? (
          <span className={styles.pausedPill} title="Live HTTP traffic capture is paused">
            ⏸ Paused
          </span>
        ) : (
          <span
            className={
              streamMode === 'sse' || streamMode === 'polling' ? styles.livePill : styles.pausedPill
            }
            title={
              streamMode === 'sse'
                ? 'Real-time Server-Sent Events stream connected'
                : streamMode === 'unavailable'
                  ? 'Traffic is unavailable for this lab'
                  : streamMode === 'error'
                    ? 'Traffic updates failed; retrying automatically'
                    : streamMode === 'connecting'
                      ? 'Connecting to traffic updates'
                      : 'Live traffic polling fallback active'
            }
          >
            {(streamMode === 'sse' || streamMode === 'polling') && (
              <span className={styles.liveDot} />
            )}
            {streamMode === 'sse'
              ? 'SSE Live'
              : streamMode === 'unavailable'
                ? 'Traffic unavailable'
                : streamMode === 'error'
                  ? 'Updates unavailable'
                  : streamMode === 'connecting'
                    ? 'Connecting…'
                    : 'Live'}
          </span>
        )}
        {streamMode === 'error' && (
          <span role="alert">Traffic may be out of date. Retrying automatically.</span>
        )}
        <button
          type="button"
          className={styles.toolBtn}
          onClick={onToggleCapturePaused}
          data-tour="traffic-control"
        >
          {capturePaused ? '▶ Resume' : '⏸ Pause'}
        </button>
        <button
          type="button"
          className={styles.toolBtn}
          onClick={onClearHistory}
          data-tour="traffic-control"
          disabled={history.length === 0 || clearing}
        >
          {clearing ? 'Clearing…' : 'Clear'}
        </button>
      </div>
      {clearError && (
        <p className="form-err" role="alert">
          {clearError}
        </p>
      )}

      {/* Top Half: Zero-Clipping Live Traffic Table */}
      <div className={styles.sectionBox}>
        <div className={styles.historyTableScroll} data-tour="traffic-list">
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
                <th>Path</th>
                <th>Status</th>
                <th>Size</th>
                <th>Time</th>
                <th className={styles.actCell} title="Send to Forge">
                  ↗
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="muted" style={{ padding: 14, whiteSpace: 'normal' }}>
                    {history.length === 0
                      ? 'Click around the Target App — every page load, login, form POST, and API call streams live here. Double-click any row to send to Forge.'
                      : 'No requests match your current filter.'}
                  </td>
                </tr>
              ) : (
                [...filteredHistory].reverse().map((h) => {
                  const isSelected = selectedHistoryEntry?.key === h.key;
                  return (
                    <tr
                      key={h.key}
                      className={`${styles.historyRow} ${styles.historyRowEnter} ${
                        isSelected ? styles.historyRowSelected : ''
                      }`}
                      onClick={() => onSelectHistoryKey(h.key)}
                      onDoubleClick={() => onSendToRepeater(h)}
                      title="Click to inspect · Double-click to send to Forge"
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
                        title={`${h.source === 'repeater' ? '[Forge] ' : ''}${h.path}`}
                      >
                        <button
                          type="button"
                          className={styles.toolBtn}
                          onClick={() => onSelectHistoryKey(h.key)}
                          aria-label={`Inspect request #${h.seq}: ${h.method} ${h.path}`}
                        >
                          {h.path}
                        </button>
                      </td>
                      <td className={`mono ${statusToneClass(h.status)}`}>{h.status}</td>
                      <td className="mono">{formatBytes(h.sizeBytes)}</td>
                      <td className="mono">{h.durationMs}ms</td>
                      <td className={styles.actCell} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className={styles.iconActionBtn}
                          onClick={() => onSendToRepeater(h)}
                          title="Send to Forge"
                          aria-label={`Send request #${h.seq} to Forge`}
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
      {selectedHistoryKey !== null && !selectedHistoryEntry && history.length > 0 && (
        <p role="status">
          The selected request is no longer in the recent traffic list. Select another request to
          inspect it.
        </p>
      )}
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
                {selectedHistoryEntry.source === 'repeater' ? 'Forge' : 'App'}
              </span>
            </div>
            <div className={styles.inspectorActions}>
              <div className={styles.modeSwitch} role="group" aria-label="Inspector layout">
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
                    onClick={() => onChangeInspectorLayout(mode)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`${styles.toolBtn} ${styles.toolBtnCompact} ${styles.toolBtnPrimary}`}
                onClick={() => onSendToRepeater(selectedHistoryEntry)}
                title="Send full request to Forge"
              >
                ↗ Forge
              </button>
              <button
                type="button"
                className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                onClick={() => onUseAsDiffBaseline(selectedHistoryEntry)}
                title="Use as Forge Diff baseline"
              >
                Diff
              </button>
              <button
                type="button"
                className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                onClick={() => onSendToDecoder(selectedHistoryEntry.responseBody)}
                title="Send response body to Cipher"
              >
                Cipher
              </button>
            </div>
          </div>

          {!isExamMode && detectedHistoryFlag && (
            <div style={{ padding: '8px 8px 0' }}>
              <div className={styles.flagDetectBanner} role="status">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong>Flag detected in response:</strong>
                  <code className={styles.flagDetectCode}>{detectedHistoryFlag}</code>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={`${styles.toolBtn} ${styles.toolBtnCompact} ${styles.toolBtnPrimary}`}
                    disabled={submittingFlag}
                    onClick={() => onSubmitDetectedFlag(detectedHistoryFlag)}
                  >
                    {submittingFlag ? 'Submitting…' : 'Submit Flag Now'}
                  </button>
                  <button
                    type="button"
                    className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                    onClick={() => void copyText(detectedHistoryFlag, 'flag')}
                  >
                    {copiedInspectorPart === 'flag' ? 'Copied ✓' : 'Copy'}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div
            className={inspectorLayout === 'split' ? styles.inspectorGrid : styles.inspectorSingle}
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
                      Headers ({Object.keys(selectedHistoryEntry.requestHeaders).length})
                    </button>
                  </div>
                  <button
                    type="button"
                    className={`${styles.toolBtn} ${styles.toolBtnCompact}`}
                    onClick={() => void copyText(selectedHistoryEntry.rawRequest, 'req')}
                  >
                    {copiedInspectorPart === 'req' ? 'Copied ✓' : 'Copy'}
                  </button>
                </div>
                {inspectorReqTab === 'raw' ? (
                  <pre className={styles.codeViewer}>{selectedHistoryEntry.rawRequest}</pre>
                ) : (
                  <table className={styles.headersTable}>
                    <tbody>
                      {Object.entries(selectedHistoryEntry.requestHeaders).map(([k, v]) => (
                        <tr key={k}>
                          <th>{k}</th>
                          <td>{v}</td>
                        </tr>
                      ))}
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
                      void copyText(text, 'res');
                    }}
                  >
                    {copiedInspectorPart === 'res' ? 'Copied ✓' : 'Copy'}
                  </button>
                </div>
                {inspectorResTab === 'raw' ? (
                  <pre className={styles.codeViewer}>{selectedHistoryEntry.rawResponse}</pre>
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
                      {Object.entries(selectedHistoryEntry.responseHeaders).map(([k, v]) => (
                        <tr key={k}>
                          <th>{k}</th>
                          <td>{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
});

export default HttpHistoryPanel;
