'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import { ApiError, sendLabProxyRequest } from '@/lib/api';
import css from './VolleyPanel.module.css';

interface Ping {
  kind: 'dns' | 'http';
  host: string;
  detail: string;
  at: number;
}

const POLL_MS = 8000;

export default function EchoPanel({ labId }: { labId: string }) {
  const [address, setAddress] = useState<string | null>(null);
  const [pings, setPings] = useState<Ping[]>([]);
  const [selected, setSelected] = useState<Ping | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [hasResult, setHasResult] = useState(false);
  const requestVersion = useRef(0);

  const poll = useCallback(async () => {
    const request = ++requestVersion.current;
    try {
      const res = await sendLabProxyRequest(labId, { method: 'GET', path: '/__echo' });
      if (request !== requestVersion.current) return;
      if (res.response.status === 404) return setMissing(true);
      if (res.response.status !== 200)
        return setError(`The lab answered ${res.response.status}. Try again in a moment.`);
      const data = JSON.parse(res.response.body) as { address: string; pings: Ping[] };
      if (
        typeof data?.address !== 'string' ||
        !Array.isArray(data.pings) ||
        !data.pings.every(
          (p) =>
            p &&
            (p.kind === 'dns' || p.kind === 'http') &&
            typeof p.host === 'string' &&
            typeof p.detail === 'string' &&
            typeof p.at === 'number',
        )
      ) {
        throw new Error('The listener returned an invalid response. Try again.');
      }
      setMissing(false);
      setAddress(data.address);
      setPings(data.pings);
      setHasResult(true);
      setError(null);
    } catch (e) {
      if (request !== requestVersion.current) return;
      setError((e as ApiError).message || 'Could not reach the listener.');
    }
  }, [labId]);

  useEffect(() => {
    setAddress(null);
    setPings([]);
    setHasResult(false);
    setSelected(null);
    setMissing(false);
    setError(null);
    void poll();
    return () => {
      requestVersion.current++;
    };
  }, [poll]);

  useEffect(() => {
    if (missing) return;
    const timer = setInterval(() => {
      if (!document.hidden) void poll();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [poll, missing]);

  if (missing) {
    return (
      <div className={css.panel}>
        <strong>Echo</strong>
        <p className={css.hint}>
          Nothing in this lab calls out to other servers, so there is nothing to listen for. Echo is
          used by the blind labs.
        </p>
        <button type="button" className={styles.toolBtn} onClick={() => void poll()}>
          Check again
        </button>
        {error && (
          <div className={styles.bannerErr} role="alert">
            {error}
          </div>
        )}
      </div>
    );
  }

  const chosen = selected;
  return (
    <div className={css.panel}>
      <div className={css.row}>
        <span className={css.hint}>Your address</span>
        <code>{address ?? 'loading…'}</code>
        <button
          type="button"
          className={styles.toolBtn}
          disabled={!address}
          data-tour="echo-actions"
          onClick={async () => {
            try {
              if (!navigator.clipboard) throw new Error('Clipboard unavailable');
              await navigator.clipboard.writeText(address ?? '');
              setError(null);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            } catch {
              setCopied(false);
              setError('Could not copy the address. Select and copy it manually.');
            }
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button
          type="button"
          className={styles.toolBtn}
          onClick={() => void poll()}
          data-tour="echo-actions"
        >
          Listen now
        </button>
      </div>
      <p className={css.hint}>
        Make the lab look up or request this address, including any name in front of it. It exists
        only inside the lab: nothing goes to the internet.
      </p>
      {error && (
        <div className={styles.bannerErr} role="alert">
          <span>{error}</span>
        </div>
      )}
      {error && hasResult && <p className={css.hint}>The last results may be out of date.</p>}
      {!hasResult ? (
        !error && (
          <p className={css.hint} role="status">
            Checking for arrivals…
          </p>
        )
      ) : pings.length === 0 ? (
        <p className={css.hint}>Silence so far. New arrivals show up here on their own.</p>
      ) : (
        <div className={css.tableWrap}>
          <table className={css.table}>
            <thead>
              <tr>
                <th>Time</th>
                <th>Type</th>
                <th>Host</th>
                <th>First line</th>
              </tr>
            </thead>
            <tbody>
              {pings.map((p, i) => (
                <tr
                  key={`${p.at}-${i}`}
                  className={
                    selected &&
                    selected.at === p.at &&
                    selected.kind === p.kind &&
                    selected.host === p.host &&
                    selected.detail === p.detail
                      ? css.selected
                      : undefined
                  }
                  onClick={() => setSelected(p)}
                >
                  <td>{new Date(p.at).toLocaleTimeString()}</td>
                  <td>{p.kind.toUpperCase()}</td>
                  <td title={p.host}>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      onClick={() => setSelected(p)}
                      aria-label={`View ${p.kind} arrival for ${p.host}`}
                    >
                      {p.host}
                    </button>
                  </td>
                  <td title={p.detail}>{p.detail.split('\n')[0]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {chosen && <pre className={css.viewer}>{chosen.detail || `Name lookup: ${chosen.host}`}</pre>}
    </div>
  );
}
