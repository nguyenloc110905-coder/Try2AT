'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import { ApiError, sendLabProxyRequest } from '@/lib/api';
import { formatRawHttpRequest, parseRawHttpRequest } from '@/lib/decoder';
import { targetFrame, tellTarget } from './target-frame';
import css from './VolleyPanel.module.css';

interface Held {
  id: string;
  raw: string;
  answer: boolean;
  /** Held by the lab server, not by the script in the page. */
  server?: boolean;
}

interface Rule {
  find: string;
  replace: string;
}

const POLL_MS = 1500;

export interface GatePanelProps {
  labId: string;
  /** A request has just been held: bring this panel forward. */
  onHeld: () => void;
  onCountChange: (count: number) => void;
  onSendToForge: (raw: string) => void;
}

export default function GatePanel({ labId, onHeld, onCountChange, onSendToForge }: GatePanelProps) {
  const [holding, setHolding] = useState(false);
  const [answers, setAnswers] = useState(false);
  const [queue, setQueue] = useState<Held[]>([]);
  const [draft, setDraft] = useState('');
  const [rules, setRules] = useState<Rule[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [atServer, setAtServer] = useState(false);
  const [serverNote, setServerNote] = useState('');
  const server = holding && atServer;
  const state = useRef({ holding, answers, rules, onHeld, server });
  state.current = { holding, answers, rules, onHeld, server };

  const announce = useCallback(() => {
    const { holding: h, answers: a, rules: r, server: s } = state.current;
    // While the server holds, the page script must not hold the same request a second time.
    tellTarget({ type: 'try2at:gate', holding: h && !s, answers: a && !s, rules: r });
  }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      // Only the lab frame may talk to the Gate.
      if (!e.source || e.source !== targetFrame()?.contentWindow) return;
      const data = e.data as {
        type?: string;
        id?: string;
        request?: Record<string, unknown>;
        response?: string;
      };
      if (data?.type === 'try2at:gate-hello') {
        // A new page replaces the old one, so whatever it was holding is gone.
        setQueue([]);
        announce();
      } else if (data?.type === 'try2at:gate-held' && data.id && data.response !== undefined) {
        setQueue((q) => [
          ...q,
          { id: data.id as string, raw: String(data.response), answer: true },
        ]);
        state.current.onHeld();
      } else if (data?.type === 'try2at:gate-held' && data.id && data.request) {
        const r = data.request as {
          method: string;
          path: string;
          headers: Record<string, string>;
          body: string;
        };
        const raw = formatRawHttpRequest(
          r.method as Parameters<typeof formatRawHttpRequest>[0],
          r.path,
          r.headers,
          r.body,
        );
        setQueue((q) => [...q, { id: data.id as string, raw, answer: false }]);
        state.current.onHeld();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [announce]);

  useEffect(() => {
    announce();
    if (!holding) setQueue([]);
  }, [holding, atServer, answers, rules, announce]);

  const gate = useCallback(
    async (command: object) => {
      const raw = `POST /__gate HTTP/1.1\nContent-Type: application/json\n\n${JSON.stringify(command)}`;
      try {
        const res = await sendLabProxyRequest(labId, { rawRequest: raw });
        if (res.response.status !== 200)
          return setServerNote(`The lab answered ${res.response.status}.`);
        const data = JSON.parse(res.response.body) as {
          held: {
            id: string;
            method: string;
            path: string;
            headers: Record<string, string>;
            body: string;
            response?: string;
          }[];
        };
        setServerNote('');
        if (!state.current.server) return;
        const waiting = data.held.map((r) => ({
          id: r.id,
          answer: r.response !== undefined,
          server: true,
          raw: r.response ?? formatRawHttpRequest(r.method, r.path, r.headers, r.body),
        }));
        setQueue((q) => {
          if (waiting.some((w) => !q.some((x) => x.id === w.id))) state.current.onHeld();
          return waiting;
        });
      } catch (e) {
        setServerNote((e as ApiError).message || 'Could not reach the lab.');
      }
    },
    [labId],
  );

  useEffect(() => {
    if (!server) return;
    setQueue([]);
    void gate({ on: true, answers: state.current.answers });
    const timer = setInterval(() => void gate({}), POLL_MS);
    return () => {
      clearInterval(timer);
      setQueue([]);
      void gate({ on: false });
    };
  }, [server, gate]);

  useEffect(() => {
    if (server) void gate({ answers });
  }, [server, answers, gate]);

  const head = queue[0];
  useEffect(() => {
    setDraft(head?.raw ?? '');
    setError(null);
  }, [head?.id, head?.raw]);
  useEffect(() => onCountChange(queue.length), [queue.length, onCountChange]);

  function verdict(drop: boolean) {
    if (!head) return;
    let request;
    let response;
    setError(null);
    if (!drop && head.answer) response = draft;
    else if (!drop) {
      const parsed = parseRawHttpRequest(draft);
      if (parsed.error) return setError(parsed.error);
      request = {
        method: parsed.method,
        path: parsed.path,
        headers: parsed.headers,
        body: parsed.body,
      };
    }
    if (head.server)
      void gate({ id: head.id, drop, edit: response === undefined ? request : { response } });
    else tellTarget({ type: 'try2at:gate-verdict', id: head.id, drop, request, response });
    setQueue((q) => q.slice(1));
  }

  return (
    <div className={css.panel}>
      <div className={css.row}>
        <button
          type="button"
          aria-pressed={holding}
          className={`${styles.toolBtn} ${holding ? styles.toolBtnPrimary : ''}`}
          onClick={() => setHolding((h) => !h)}
        >
          {holding ? 'Gate closed: holding requests' : 'Gate open: letting requests through'}
        </button>
        <label className={css.field}>
          <input type="checkbox" checked={answers} onChange={(e) => setAnswers(e.target.checked)} />
          Hold answers too
        </label>
        <label className={css.field}>
          <input
            type="checkbox"
            checked={atServer}
            onChange={(e) => setAtServer(e.target.checked)}
          />
          Hold at the lab server
        </label>
        {queue.length > 0 && <span className={css.hint}>{queue.length} waiting</span>}
      </div>
      <p className={css.hint}>
        With the Gate closed, forms, links and calls made by the target page wait here until you
        forward them. Cookies are added by the browser: to change one, send the request to Forge.
      </p>

      {atServer && (
        <p className={css.hint}>
          Holds everything your browser sends this lab, including the first page load and files, and
          lets you edit cookies. A request left waiting goes through after 60 seconds. {serverNote}
        </p>
      )}

      {head ? (
        <>
          <textarea
            className={css.area}
            rows={12}
            aria-label={head.answer ? 'Held answer' : 'Held request'}
            spellCheck={false}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          {error && (
            <div className={styles.bannerErr} role="alert">
              <span>{error}</span>
            </div>
          )}
          <div className={css.row}>
            <button
              type="button"
              className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
              onClick={() => verdict(false)}
            >
              Forward
            </button>
            <button type="button" className={styles.toolBtn} onClick={() => verdict(true)}>
              Drop
            </button>
            {!head.answer && (
              <button type="button" className={styles.toolBtn} onClick={() => onSendToForge(draft)}>
                Copy to Forge
              </button>
            )}
          </div>
        </>
      ) : (
        <p className={css.hint}>
          {holding ? 'Nothing waiting. Use the target app.' : 'Close the Gate to start holding.'}
        </p>
      )}

      <details className={css.box}>
        <summary>Rewrite rules ({rules.length})</summary>
        <span className={css.hint}>
          Applied to the path, header values and body of every request, held or not.
        </span>
        {rules.map((r, i) => (
          <div key={i} className={css.row}>
            {(['find', 'replace'] as const).map((key) => (
              <input
                key={key}
                className={css.input}
                aria-label={`Rule ${i + 1} ${key}`}
                placeholder={key}
                value={r[key]}
                onChange={(e) =>
                  setRules(rules.map((x, j) => (j === i ? { ...x, [key]: e.target.value } : x)))
                }
              />
            ))}
            <button
              type="button"
              className={styles.toolBtn}
              onClick={() => setRules(rules.filter((_, j) => j !== i))}
            >
              Remove
            </button>
          </div>
        ))}
        <div className={css.row}>
          <button
            type="button"
            className={styles.toolBtn}
            onClick={() => setRules([...rules, { find: '', replace: '' }])}
          >
            Add rule
          </button>
        </div>
      </details>
    </div>
  );
}
