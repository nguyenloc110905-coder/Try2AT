'use client';
import { useMemo, useRef, useState } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import {
  crackJwt,
  csrfPoc,
  newRsaKey,
  escapeUnicode,
  gunzipFromBase64,
  gzipToBase64,
  hash,
  rollDice,
  signJwt,
  unescapeUnicode,
} from '@/lib/bench';
import { ApiError, sendLabProxyRequest } from '@/lib/api';
import { computeLineDiff } from '@/lib/decoder';
import { PRESETS, extract } from '@/lib/volley';
import type { HistoryEntry } from './types';
import css from './VolleyPanel.module.css';

export interface BenchExtrasProps {
  labId: string;
  history: HistoryEntry[];
  input: string;
  onOutput: (value: string) => void;
  onError: (message: string | null) => void;
  getForgeRequest: () => string;
  /** Base URL of the running lab, for the cross-site PoC. */
  labBase: string;
}

const VERDICTS = {
  'too-few': 'Collect at least 8 samples to judge.',
  duplicates: 'The same value came out more than once.',
  predictable: 'These are counters: the next one can be guessed.',
  weak: 'Large parts barely change, so guessing is much cheaper than the length suggests.',
  'no-pattern-found': 'No obvious pattern in this sample. That does not prove it is random.',
};

export default function BenchExtras({
  labId,
  history,
  input,
  onOutput,
  onError,
  getForgeRequest,
  labBase,
}: BenchExtrasProps) {
  const [rsa, setRsa] = useState<CryptoKey | null>(null);
  const [publicPem, setPublicPem] = useState('');
  const [base64Secret, setBase64Secret] = useState(false);
  const [poc, setPoc] = useState('');
  const [pocNote, setPocNote] = useState('');
  const [header, setHeader] = useState('{"alg":"HS256","typ":"JWT"}');
  const [payload, setPayload] = useState('{"sub":"alice"}');
  const [secret, setSecret] = useState('');
  const [signed, setSigned] = useState('');
  const [jwtNote, setJwtNote] = useState('');
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [tokens, setTokens] = useState('');
  const [rounds, setRounds] = useState(20);
  const [pattern, setPattern] = useState('set-cookie: [^=]+=([^;]+)');
  const [collecting, setCollecting] = useState(0);
  const stopRef = useRef(false);

  const transform = (fn: (v: string) => string | Promise<string>) => async () => {
    onError(null);
    try {
      onOutput(await fn(input));
    } catch (e) {
      onError(e instanceof Error && e.message ? e.message : 'Transform failed.');
    }
  };

  const diff = useMemo(() => (left || right ? computeLineDiff(left, right) : null), [left, right]);
  const report = useMemo(() => rollDice(tokens.split('\n')), [tokens]);

  async function collect() {
    stopRef.current = false;
    setTokens('');
    const got: string[] = [];
    try {
      for (let i = 0; i < Math.min(60, rounds) && !stopRef.current; i++) {
        setCollecting(i + 1);
        const res = await sendLabProxyRequest(labId, { rawRequest: getForgeRequest() });
        const headers = Object.entries(res.response.headers ?? {})
          .map(([k, v]) => `${k}: ${v}`)
          .join('\n');
        const value = extract(`${headers}\n\n${res.response.body}`, pattern);
        if (!value) {
          onError('The pattern found nothing in the answer. Adjust it and try again.');
          break;
        }
        got.push(value);
        setTokens(got.join('\n'));
        await new Promise((r) => setTimeout(r, 600));
      }
    } catch (e) {
      onError((e as ApiError).message || 'Collecting stopped because of a proxy error.');
    } finally {
      setCollecting(0);
    }
  }

  const pick = (set: (v: string) => void, label: string) => (
    <select
      className={css.input}
      aria-label={label}
      value=""
      onChange={(e) => {
        const [key, part] = e.target.value.split('|');
        const h = history.find((x) => x.key === key);
        if (h) set(part === 'req' ? h.rawRequest : h.rawResponse || h.responseBody);
      }}
    >
      <option value="">{label}</option>
      {history
        .slice(-25)
        .reverse()
        .flatMap((h) => [
          <option key={h.key + 'res'} value={`${h.key}|res`}>
            Answer to {h.method} {h.path.slice(0, 40)} ({h.status})
          </option>,
          <option key={h.key + 'req'} value={`${h.key}|req`}>
            Request {h.method} {h.path.slice(0, 40)}
          </option>,
        ])}
    </select>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '8px 0' }}>
      <div className={css.row}>
        {(
          [
            ['SHA-1', (v: string) => hash('SHA-1', v)],
            ['SHA-256', (v: string) => hash('SHA-256', v)],
            ['SHA-512', (v: string) => hash('SHA-512', v)],
            ['Gzip to Base64', gzipToBase64],
            ['Gunzip from Base64', gunzipFromBase64],
            ['Unicode escape', escapeUnicode],
            ['Unicode unescape', unescapeUnicode],
          ] as const
        ).map(([label, fn]) => (
          <button
            key={label}
            type="button"
            className={styles.toolBtn}
            onClick={() => void transform(fn)()}
          >
            {label}
          </button>
        ))}
      </div>

      <details className={css.box}>
        <summary>Sign or break a JWT</summary>
        <textarea
          className={css.area}
          rows={2}
          aria-label="Token header JSON"
          value={header}
          onChange={(e) => setHeader(e.target.value)}
        />
        <textarea
          className={css.area}
          rows={3}
          aria-label="Token payload JSON"
          value={payload}
          onChange={(e) => setPayload(e.target.value)}
        />
        <div className={css.row}>
          <textarea
            className={css.area}
            rows={2}
            placeholder="Secret (a whole public key works too)"
            aria-label="Signing secret"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
          />
          <label className={css.field}>
            <input
              type="checkbox"
              checked={base64Secret}
              onChange={(e) => setBase64Secret(e.target.checked)}
            />
            Secret is Base64
          </label>
          <button
            type="button"
            className={styles.toolBtn}
            onClick={() =>
              void signJwt(header, payload, rsa ?? secret, base64Secret).then(
                (t) => {
                  setSigned(t);
                  setJwtNote('');
                },
                (e: Error) => setJwtNote(e.message),
              )
            }
          >
            Sign
          </button>
          <button
            type="button"
            className={styles.toolBtn}
            title="Make a key pair, put the public half in the header and sign with RS256"
            onClick={() =>
              void newRsaKey().then(
                (k) => {
                  setRsa(k.privateKey);
                  setPublicPem(k.pem + JSON.stringify(k.jwk));
                  setHeader(JSON.stringify({ alg: 'RS256', typ: 'JWT', jwk: k.jwk }));
                  setJwtNote('New key ready. Edit the header as you like, then Sign.');
                },
                (e: Error) => setJwtNote(e.message),
              )
            }
          >
            New RSA key
          </button>
          {rsa && (
            <button type="button" className={styles.toolBtn} onClick={() => setRsa(null)}>
              Back to secret
            </button>
          )}
          <button
            type="button"
            className={styles.toolBtn}
            title="Try common words as the secret of the token in the input box above"
            onClick={() =>
              void crackJwt(input, [...PRESETS.passwords.values, 'secret', 'changeit', 'key']).then(
                (word) => {
                  if (word) setSecret(word);
                  setJwtNote(word ? `Secret found: ${word}` : 'No common word signed this token.');
                },
                (e: Error) => setJwtNote(e.message),
              )
            }
          >
            Try common secrets on input
          </button>
        </div>
        {jwtNote && <span className={css.hint}>{jwtNote}</span>}
        {signed && <pre className={css.viewer}>{signed}</pre>}
        {publicPem && <pre className={css.viewer}>{publicPem}</pre>}
      </details>

      <details className={css.box}>
        <summary>Cross-site PoC from the Forge request</summary>
        <span className={css.hint}>
          Builds a page that sends the request from a visitor&apos;s browser. Paste it into the
          lab&apos;s Lure server.
        </span>
        <div className={css.row}>
          <button
            type="button"
            className={styles.toolBtn}
            onClick={() => {
              try {
                setPoc(csrfPoc(getForgeRequest(), labBase));
                setPocNote('');
              } catch (e) {
                setPoc('');
                setPocNote((e as Error).message);
              }
            }}
          >
            Build page
          </button>
          {poc && (
            <button
              type="button"
              className={styles.toolBtn}
              onClick={() => void navigator.clipboard.writeText(poc)}
            >
              Copy
            </button>
          )}
        </div>
        {pocNote && <span className={css.hint}>{pocNote}</span>}
        {poc && <pre className={css.viewer}>{poc}</pre>}
      </details>

      <details className={css.box}>
        <summary>Mirror: compare two messages</summary>
        <div className={css.row}>
          {pick(setLeft, 'Left from traffic…')}
          {pick(setRight, 'Right from traffic…')}
        </div>
        <textarea
          className={css.area}
          rows={3}
          aria-label="Left text"
          placeholder="Left"
          value={left}
          onChange={(e) => setLeft(e.target.value)}
        />
        <textarea
          className={css.area}
          rows={3}
          aria-label="Right text"
          placeholder="Right"
          value={right}
          onChange={(e) => setRight(e.target.value)}
        />
        {diff && (
          <>
            <span className={css.hint}>
              {diff.addedCount} added, {diff.removedCount} removed, {diff.sameCount} unchanged
            </span>
            <pre className={css.viewer}>
              {diff.lines.map((l, i) => (
                <div
                  key={i}
                  style={{
                    color:
                      l.type === 'added'
                        ? 'var(--success)'
                        : l.type === 'removed'
                          ? 'var(--warn)'
                          : undefined,
                  }}
                >
                  {l.type === 'added' ? '+ ' : l.type === 'removed' ? '- ' : '  '}
                  {l.text}
                </div>
              ))}
            </pre>
          </>
        )}
      </details>

      <details className={css.box}>
        <summary>Dice: how random are these tokens?</summary>
        <span className={css.hint}>
          Paste one per line, or collect them by repeating the request open in Forge.
        </span>
        <div className={css.row}>
          <input
            className={css.input}
            style={{ flex: 1 }}
            aria-label="Token pattern"
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
          />
          <input
            type="number"
            min={8}
            max={60}
            className={`${css.input} ${css.num}`}
            aria-label="How many to collect"
            value={rounds}
            onChange={(e) => setRounds(Number(e.target.value))}
          />
          {collecting ? (
            <button
              type="button"
              className={styles.toolBtn}
              onClick={() => {
                stopRef.current = true;
              }}
            >
              Stop ({collecting})
            </button>
          ) : (
            <button type="button" className={styles.toolBtn} onClick={() => void collect()}>
              Collect
            </button>
          )}
        </div>
        <textarea
          className={css.area}
          rows={5}
          aria-label="Token samples"
          value={tokens}
          onChange={(e) => setTokens(e.target.value)}
        />
        {report.samples > 0 && (
          <span className={css.hint}>
            {report.samples} samples, {report.unique} different, length {report.shortest}
            {report.longest !== report.shortest ? `–${report.longest}` : ''}, {report.bitsPerChar}{' '}
            bits per character, {report.frozen} positions never change
            {report.sharedPrefix ? `, all start with "${report.sharedPrefix}"` : ''}
            {report.steps ? `, step ${report.steps}` : ''}. {VERDICTS[report.verdict]}
          </span>
        )}
      </details>
    </div>
  );
}
