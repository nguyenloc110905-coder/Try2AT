'use client';
import { useMemo, useRef, useState } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import { ApiError, sendLabProxyRequest } from '@/lib/api';
import { lookOver, planSweep, type Finding } from '@/lib/radar';
import type { HistoryEntry } from './types';
import css from './VolleyPanel.module.css';

export interface RadarPanelProps {
  labId: string;
  history: HistoryEntry[];
  getForgeRequest: () => string;
  onSendToForge: (raw: string) => void;
}

interface Flow {
  sink: string;
  value: string;
}

const MARKER = 't2trace';

export default function RadarPanel({
  labId,
  history,
  getForgeRequest,
  onSendToForge,
}: RadarPanelProps) {
  const [hits, setHits] = useState<(Finding & { raw: string })[]>([]);
  const [progress, setProgress] = useState('');
  const [tracePath, setTracePath] = useState(`/site/?q=${MARKER}`);
  const [message, setMessage] = useState('');
  const [traceNote, setTraceNote] = useState('');
  const [flows, setFlows] = useState<Flow[]>([]);
  const stop = useRef(false);

  const notes = useMemo(
    () =>
      lookOver(
        history.map((h) => ({
          path: h.path,
          rawRequest: h.rawRequest,
          headers: h.responseHeaders,
          body: h.responseBody,
        })),
      ),
    [history],
  );

  async function sweep() {
    const shots = planSweep(getForgeRequest());
    if (!shots.length)
      return setProgress('The Forge request has no query, form or JSON field to probe.');
    stop.current = false;
    setHits([]);
    let done = 0;
    try {
      for (const shot of shots) {
        if (stop.current) break;
        setProgress(`Probe ${done + 1} of ${shots.length}`);
        const res = await sendLabProxyRequest(labId, { rawRequest: shot.raw });
        const match = shot.probe.hit(res.response.body);
        if (match)
          setHits((all) => [
            ...all,
            { title: shot.probe.title, where: shot.where, evidence: match[0], raw: shot.raw },
          ]);
        done++;
        await new Promise((r) => setTimeout(r, 550));
      }
      setProgress(`${done} probes sent. A quiet result does not prove the request is safe.`);
    } catch (e) {
      setProgress((e as ApiError).message || 'The sweep stopped because of a proxy error.');
    }
  }

  async function trace() {
    setFlows([]);
    setTraceNote('Running the page…');
    const raw = `POST /__trace HTTP/1.1\nContent-Type: application/json\n\n${JSON.stringify({ path: tracePath, message })}`;
    try {
      const res = await sendLabProxyRequest(labId, { rawRequest: raw });
      if (res.response.status === 404)
        return setTraceNote('This lab has no pages for the simulated browser to run.');
      const data = JSON.parse(res.response.body) as { flows?: Flow[]; error?: string };
      setFlows(data.flows ?? []);
      setTraceNote(
        data.error ??
          (data.flows?.length ? '' : `${MARKER} did not reach a risky spot on this run.`),
      );
    } catch (e) {
      setTraceNote((e as ApiError).message || 'The trace failed.');
    }
  }

  return (
    <div className={css.panel}>
      <details className={css.box} open>
        <summary>Sweep the Forge request</summary>
        <span className={css.hint}>
          Sends a few probes into each field of the request in Forge.
        </span>
        <div className={css.row} data-tour="radar-sweep">
          <button
            type="button"
            className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
            onClick={() => void sweep()}
          >
            Sweep
          </button>
          <button type="button" className={styles.toolBtn} onClick={() => (stop.current = true)}>
            Stop
          </button>
          <span className={css.hint}>{progress}</span>
        </div>
        {hits.map((h, i) => (
          <div key={i} className={css.row}>
            <span>
              <strong>{h.title}</strong> in {h.where}: <code>{h.evidence}</code>
            </span>
            <button type="button" className={styles.toolBtn} onClick={() => onSendToForge(h.raw)}>
              Open in Forge
            </button>
          </div>
        ))}
      </details>

      <details className={css.box} data-tour="radar-notes">
        <summary>Noticed in traffic ({notes.length})</summary>
        {notes.map((n) => (
          <div key={n.title + n.where}>
            <strong>{n.title}</strong> at {n.where}: <code>{n.evidence}</code>
          </div>
        ))}
        {!notes.length && <span className={css.hint}>Nothing yet. Browse the target app.</span>}
      </details>

      <details className={css.box} data-tour="radar-trace">
        <summary>Trace the DOM ({flows.length})</summary>
        <span className={css.hint}>
          Put <code>{MARKER}</code> where a visitor controls input. The page runs in the lab&apos;s
          simulated browser and each risky spot it reaches is listed.
        </span>
        <input
          className={css.input}
          aria-label="Page to trace"
          value={tracePath}
          onChange={(e) => setTracePath(e.target.value)}
        />
        <textarea
          className={css.area}
          rows={2}
          aria-label="Message to post to the page"
          placeholder={`Optional message another site posts to the page, e.g. {"type":"x","html":"${MARKER}"}`}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <div className={css.row}>
          <button type="button" className={styles.toolBtn} onClick={() => void trace()}>
            Run trace
          </button>
          <span className={css.hint}>{traceNote}</span>
        </div>
        {flows.map((f, i) => (
          <div key={i}>
            <strong>{f.sink}</strong>: <code>{f.value}</code>
          </div>
        ))}
      </details>
    </div>
  );
}
