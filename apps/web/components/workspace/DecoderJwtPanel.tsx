'use client';
import { memo, useMemo, useState } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import {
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

export interface DecoderJwtPanelProps {
  decoderInput: string;
  onChangeDecoderInput: (v: string) => void;
  decoderOutput: string;
  onChangeDecoderOutput: (v: string) => void;
  decoderError: string | null;
  onChangeDecoderError: (v: string | null) => void;
  jwtInput: string;
  onChangeJwtInput: (v: string) => void;
  /** Further bench tools shown under the transforms. */
  extras?: React.ReactNode;
}

const DecoderJwtPanel = memo(function DecoderJwtPanel({
  decoderInput,
  onChangeDecoderInput,
  decoderOutput,
  onChangeDecoderOutput,
  decoderError,
  onChangeDecoderError,
  jwtInput,
  onChangeJwtInput,
  extras,
}: DecoderJwtPanelProps) {
  const [copiedDecoder, setCopiedDecoder] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [resultInput, setResultInput] = useState<string | null>(null);
  const [resultOutput, setResultOutput] = useState<string | null>(null);

  const runTransform = (fn: (v: string) => string) => {
    onChangeDecoderError(null);
    try {
      const result = fn(decoderInput);
      onChangeDecoderOutput(result);
      setResultInput(decoderInput);
      setResultOutput(result);
    } catch (e) {
      onChangeDecoderError(e instanceof Error ? e.message : 'Transform failed.');
    }
  };

  const activeJwtCandidate = useMemo(() => {
    if (jwtInput.trim()) return jwtInput;
    const trimmed = decoderInput.trim().replace(/^Bearer\s+/i, '');
    return trimmed.split('.').length === 3 ? trimmed : '';
  }, [jwtInput, decoderInput]);

  const jwtInspection = useMemo(
    () => (activeJwtCandidate ? inspectJwt(activeJwtCandidate) : null),
    [activeJwtCandidate],
  );

  return (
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
                  onChangeDecoderInput(decoderOutput);
                  onChangeDecoderOutput('');
                  onChangeDecoderError(null);
                }}
                disabled={!decoderOutput}
              >
                Use Output
              </button>
              <button
                type="button"
                className={styles.toolBtn}
                onClick={() => {
                  onChangeDecoderInput('');
                  onChangeDecoderOutput('');
                  onChangeDecoderError(null);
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
            onChange={(e) => onChangeDecoderInput(e.target.value)}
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
              onClick={async () => {
                try {
                  if (!navigator.clipboard) throw new Error('Clipboard unavailable');
                  await navigator.clipboard.writeText(decoderOutput);
                  setCopyError(false);
                  setCopiedDecoder(true);
                  setTimeout(() => setCopiedDecoder(false), 1800);
                } catch {
                  setCopiedDecoder(false);
                  setCopyError(true);
                }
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

      {copyError && (
        <div className={styles.bannerErr} role="alert">
          Could not copy the output. Select and copy it manually.
        </div>
      )}
      {!decoderError &&
        decoderOutput &&
        decoderOutput === resultOutput &&
        resultInput !== null &&
        resultInput !== decoderInput && (
          <p role="status">Input changed. The output shown is from an earlier operation.</p>
        )}

      <div className={styles.decoderActions} data-tour="cipher-actions">
        <button type="button" className={styles.toolBtn} onClick={() => runTransform(encodeBase64)}>
          Base64 Encode
        </button>
        <button type="button" className={styles.toolBtn} onClick={() => runTransform(decodeBase64)}>
          Base64 Decode
        </button>
        <button
          type="button"
          className={styles.toolBtn}
          onClick={() => runTransform(encodeBase64Url)}
        >
          Base64URL Encode
        </button>
        <button
          type="button"
          className={styles.toolBtn}
          onClick={() => runTransform(decodeBase64Url)}
        >
          Base64URL Decode
        </button>
        <button type="button" className={styles.toolBtn} onClick={() => runTransform(encodeUrl)}>
          URL Encode
        </button>
        <button type="button" className={styles.toolBtn} onClick={() => runTransform(decodeUrl)}>
          URL Decode
        </button>
        <button type="button" className={styles.toolBtn} onClick={() => runTransform(encodeHex)}>
          Hex Encode
        </button>
        <button type="button" className={styles.toolBtn} onClick={() => runTransform(decodeHex)}>
          Hex Decode
        </button>
        <button
          type="button"
          className={styles.toolBtn}
          onClick={() => runTransform(encodeHtmlEntities)}
        >
          HTML Encode
        </button>
        <button
          type="button"
          className={styles.toolBtn}
          onClick={() => runTransform(decodeHtmlEntities)}
        >
          HTML Decode
        </button>
      </div>

      {decoderError && (
        <div className={styles.bannerErr} style={{ borderRadius: 8 }} role="alert">
          <span>
            {decoderError}
            {decoderOutput ? ' The output shown is from an earlier operation.' : ''}
          </span>
        </div>
      )}

      {extras}

      {/* JWT Visual Inspector */}
      <div className={styles.sectionBox} data-tour="cipher-jwt">
        <div className={styles.sectionHead}>
          <span>JWT Visual Inspector</span>
          <button
            type="button"
            className={styles.toolBtn}
            onClick={() => onChangeJwtInput(decoderInput.trim())}
            disabled={!decoderInput.trim()}
          >
            Load from input box
          </button>
        </div>
        <div style={{ padding: 10, borderBottom: '1px solid var(--line)' }}>
          <input
            aria-label="JWT token to inspect"
            className={styles.pathInput}
            style={{ width: '100%' }}
            value={jwtInput}
            onChange={(e) => onChangeJwtInput(e.target.value)}
            placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSJ9.signature"
            spellCheck={false}
          />
        </div>

        {!jwtInspection ? (
          <div style={{ padding: 14, fontSize: '0.82rem' }} className="muted">
            Paste any JWT above (or into the input box above) to inspect Header JSON, Payload
            claims, expiration timestamps, and security warnings.
          </div>
        ) : !jwtInspection.valid ? (
          <div style={{ padding: 14, fontSize: '0.82rem', color: 'var(--danger)' }}>
            {jwtInspection.error}
          </div>
        ) : (
          <div>
            <div className={styles.jwtMetaRow}>
              <span
                className={`${styles.badge} ${
                  jwtInspection.isAlgNone ? styles.diffExpert : styles.diffApprentice
                }`}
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
  );
});

export default DecoderJwtPanel;
