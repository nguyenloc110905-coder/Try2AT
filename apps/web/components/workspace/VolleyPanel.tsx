'use client';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import styles from '@/app/(app)/labs/[id]/workspace/workspace.module.css';
import { ApiError, sendLabProxyRequest } from '@/lib/api';
import { detectFlagInText, parseRawHttpRequest } from '@/lib/decoder';
import type { LabProxyResponse } from '@/lib/types';
import {
  CLOSE,
  MAX_CONCURRENCY,
  MAX_VOLLEY,
  OPEN,
  PRESETS,
  PROCESSOR_LABELS,
  VOLLEY_MODES,
  buildPayloads,
  countMatches,
  countShots,
  extract,
  fillVariables,
  parseTemplate,
  planShots,
  processPayload,
  render,
  setsNeeded,
  stripMarkers,
  type PayloadSource,
  type Processor,
  type ProcessorKind,
  type Shot,
  type VolleyMode,
} from '@/lib/volley';
import { extractCookieHeaderFromMap, type HistoryEntry } from './types';
import css from './VolleyPanel.module.css';

interface SetConfig {
  kind: PayloadSource['kind'] | 'chain';
  text: string;
  from: number;
  to: number;
  step: number;
  pad: number;
  alphabet: string;
  min: number;
  max: number;
  word: string;
  count: number;
  preset: string;
}

const NEW_SET: SetConfig = {
  kind: 'list',
  text: '',
  from: 1,
  to: 20,
  step: 1,
  pad: 0,
  alphabet: 'abcdefghijklmnopqrstuvwxyz0123456789',
  min: 1,
  max: 2,
  word: 'password',
  count: 20,
  preset: 'passwords',
};

const SOURCE_LABELS: Record<SetConfig['kind'], string> = {
  list: 'My list',
  numbers: 'Number range',
  letters: 'Every combination of characters',
  variants: 'Variations of a word',
  preset: 'Built-in list',
  blank: 'Repeat unchanged',
  chain: 'Feed from the last response',
};

interface Row {
  n: number;
  payload: string;
  status: number;
  length: number;
  time: number;
  hits: number[];
  got: string;
  flag: string | null;
  entry: HistoryEntry;
}

type SortKey = 'n' | 'payload' | 'status' | 'length' | 'time' | 'got';

export interface VolleyPanelProps {
  labId: string;
  isExamMode: boolean;
  isFreePlan: boolean;
  /** The request currently open in Forge, used to seed this panel. */
  getForgeRequest: () => string;
  onGetSyncedCallerCookies: (explicitCookieHeader?: string) => Record<string, string>;
  onUpdateActiveCookies: (cookies: Array<{ name: string; value: string }>) => void;
  onOpenInForge: (entry: HistoryEntry) => void;
  onSubmitDetectedFlag: (flag: string) => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function sourceOf(c: SetConfig): PayloadSource | null {
  switch (c.kind) {
    case 'list':
      return { kind: 'list', text: c.text };
    case 'numbers':
      return { kind: 'numbers', from: c.from, to: c.to, step: c.step, pad: c.pad };
    case 'letters':
      return { kind: 'letters', alphabet: c.alphabet, min: c.min, max: c.max };
    case 'variants':
      return { kind: 'variants', word: c.word };
    case 'preset':
      return { kind: 'preset', name: c.preset };
    case 'blank':
      return { kind: 'blank', count: c.count };
    case 'chain':
      return null;
  }
}

function toEntry(res: LabProxyResponse, n: number): HistoryEntry {
  return {
    key: `vly-${Date.now()}-${n}`,
    seq: n,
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
}

const MAX_BURST = 30;

export default function VolleyPanel({
  labId,
  isExamMode,
  isFreePlan,
  getForgeRequest,
  onGetSyncedCallerCookies,
  onUpdateActiveCookies,
  onOpenInForge,
  onSubmitDetectedFlag,
}: VolleyPanelProps) {
  const [text, setText] = useState('');
  const [mode, setMode] = useState<VolleyMode>('sweep');
  const [sets, setSets] = useState<SetConfig[]>([NEW_SET]);
  const [activeSet, setActiveSet] = useState(0);
  const [steps, setSteps] = useState<Processor[]>([]);
  const [encodeLine, setEncodeLine] = useState(true);
  const [concurrency, setConcurrency] = useState(1);
  const [burst, setBurst] = useState(false);
  const [delay, setDelay] = useState(100);
  const [baseline, setBaseline] = useState(true);
  const [follow, setFollow] = useState(false);
  const [matchText, setMatchText] = useState('');
  const [pattern, setPattern] = useState('');
  const [stopOn, setStopOn] = useState<'never' | 'match' | 'flag'>('never');
  const [prepare, setPrepare] = useState('');
  const [captures, setCaptures] = useState('csrf = name="csrf" value="([^"]+)"');
  const [rows, setRows] = useState<Row[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'n', dir: 1 });
  const [filter, setFilter] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<{ message: string; pro: boolean } | null>(null);
  const [needles, setNeedles] = useState<string[]>([]);
  const stopRef = useRef(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  const template = useMemo(() => parseTemplate(text), [text]);
  const positions = 'error' in template ? 0 : template.bases.length;
  const needed = setsNeeded(mode, positions);
  const config = (i: number) => sets[i] ?? NEW_SET;
  const current = config(Math.min(activeSet, needed - 1));
  const chain = config(0).kind === 'chain';

  const sizes = useMemo(
    () =>
      Array.from({ length: needed }, (_, i) => {
        const source = sourceOf(sets[i] ?? NEW_SET);
        return source ? buildPayloads(source).length : (sets[i] ?? NEW_SET).count;
      }),
    [sets, needed],
  );
  const total = chain ? config(0).count : countShots(mode, positions, sizes);

  function patchSet(patch: Partial<SetConfig>) {
    const index = Math.min(activeSet, needed - 1);
    setSets((prev) => {
      const next = [...prev];
      while (next.length <= index) next.push(NEW_SET);
      next[index] = { ...next[index], ...patch };
      return next;
    });
  }

  function loadFromForge() {
    setText(stripMarkers(getForgeRequest()));
    setRows([]);
    setError(null);
  }

  function markSelection() {
    const area = areaRef.current;
    if (!area || area.selectionStart === area.selectionEnd) {
      setError({ message: 'Select the part of the request you want to vary first.', pro: false });
      return;
    }
    const { selectionStart: a, selectionEnd: b } = area;
    setText(text.slice(0, a) + OPEN + text.slice(a, b) + CLOSE + text.slice(b));
    setError(null);
  }

  /** One request, waiting out the rate limit and optionally following redirects. */
  async function shoot(raw: string): Promise<LabProxyResponse> {
    const send = async (rawRequest: string) => {
      const parsed = parseRawHttpRequest(rawRequest);
      const cookie = parsed.error ? undefined : extractCookieHeaderFromMap(parsed.headers);
      const callerCookies = onGetSyncedCallerCookies(cookie);
      for (let attempt = 0; ; attempt++) {
        try {
          const res = await sendLabProxyRequest(labId, {
            rawRequest,
            ...(Object.keys(callerCookies).length > 0 ? { callerCookies } : {}),
            intruderLite: true,
          });
          onUpdateActiveCookies(res.cookies);
          return res;
        } catch (e) {
          if ((e as ApiError).status !== 429 || attempt >= 6 || stopRef.current) throw e;
          await sleep(5000);
        }
      }
    };
    let res = await send(raw);
    for (let hop = 0; follow && hop < 3; hop++) {
      const location = res.response.headers?.location;
      if (res.response.status < 300 || res.response.status >= 400 || !location?.startsWith('/'))
        break;
      res = await send(`GET ${location} HTTP/1.1\n\n`);
    }
    return res;
  }

  /** Run the prepare request and return the values captured from it. */
  async function prepareVariables(): Promise<Record<string, string>> {
    const vars: Record<string, string> = {};
    if (!prepare.trim()) return vars;
    const res = await shoot(prepare);
    const headers = Object.entries(res.response.headers ?? {})
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n');
    const seen = `${headers}\n\n${res.response.body}`;
    for (const line of captures.split('\n')) {
      const eq = line.indexOf('=');
      if (eq > 0) vars[line.slice(0, eq).trim()] = extract(seen, line.slice(eq + 1).trim());
    }
    return vars;
  }

  async function launch() {
    setError(null);
    if ('error' in template) return setError({ message: template.error, pro: false });
    if (parseRawHttpRequest(stripMarkers(text)).error) {
      return setError({ message: 'Load or type a request first.', pro: false });
    }
    if (total < 1)
      return setError({ message: 'Every list needs at least one payload.', pro: false });

    const words = matchText
      .split('\n')
      .map((w) => w.trim())
      .filter(Boolean);
    let shots: Shot[];
    try {
      if (chain) {
        shots = Array.from({ length: Math.min(total, MAX_VOLLEY) }, () => ({
          values: template.bases,
          label: '',
        }));
      } else {
        const lists: string[][] = [];
        for (let i = 0; i < needed; i++) {
          const source = sourceOf(config(i));
          const list: string[] = [];
          for (const raw of source ? buildPayloads(source) : []) {
            const done = await processPayload(raw, steps);
            if (done !== null) list.push(done);
          }
          lists.push(list);
        }
        shots = planShots(mode, template.bases, lists);
      }
    } catch (e) {
      return setError({ message: `Processing step failed: ${(e as Error).message}`, pro: false });
    }
    if (shots.length === 0) return setError({ message: 'No payloads left to send.', pro: false });

    stopRef.current = false;
    setRunning(true);
    setRows([]);
    setSelected(null);
    setNeedles(words);
    const racing = burst && !chain && !prepare.trim();
    // In a race the original request would use up what the shots compete for.
    const first: Shot | null =
      baseline && !racing ? { values: template.bases, label: '(original)' } : null;
    const queue = first ? [first, ...shots] : shots;
    setProgress({ done: 0, total: queue.length });
    let next = 0;
    let done = 0;
    let carried = config(0).text;
    // Chained and prepared runs depend on the previous answer, so they go one at a time.
    const lanes =
      chain || prepare.trim()
        ? 1
        : racing
          ? Math.min(MAX_BURST, queue.length)
          : Math.min(MAX_CONCURRENCY, Math.max(1, concurrency));

    const lane = async () => {
      while (!stopRef.current && next < queue.length) {
        const i = next++;
        const shot = queue[i];
        const isBaseline = first !== null && i === 0;
        let values = shot.values;
        let label = shot.label;
        if (chain && !isBaseline) {
          label = (await processPayload(carried, steps)) ?? '';
          values = template.bases.map(() => label);
        }
        const vars = await prepareVariables();
        const raw = fillVariables(render(template, values, encodeLine && !isBaseline), vars);
        const res = await shoot(raw);
        const headers = Object.entries(res.response.headers ?? {})
          .map(([k, v]) => `${k}: ${v}`)
          .join('\n');
        const seen = `${headers}\n\n${res.response.body}`;
        const entry = toEntry(res, i);
        const row: Row = {
          n: first ? i : i + 1,
          payload: label,
          status: res.response.status,
          length: entry.sizeBytes,
          time: res.response.durationMs,
          hits: words.map((w) => countMatches(seen, w)),
          got: extract(seen, pattern),
          flag: isExamMode ? null : detectFlagInText(res.response.body),
          entry,
        };
        if (chain && !isBaseline) carried = row.got;
        setRows((prev) => [...prev, row]);
        setProgress({ done: ++done, total: queue.length });
        if (
          !isBaseline &&
          ((stopOn === 'flag' && row.flag) || (stopOn === 'match' && row.hits.some((h) => h > 0)))
        ) {
          stopRef.current = true;
        }
        if (!racing && delay > 0 && next < queue.length) await sleep(delay);
      }
    };

    try {
      await Promise.all(Array.from({ length: lanes }, () => lane()));
    } catch (e) {
      stopRef.current = true;
      const err = e as ApiError;
      setError({
        message: err.message || 'The run stopped because of a proxy error.',
        pro: err.code === 'pro_required',
      });
    } finally {
      setRunning(false);
    }
  }

  // Rows that differ from the usual answer are what the learner is looking for.
  const usual = useMemo(() => {
    const top = (key: 'status' | 'length') => {
      const counts = new Map<number, number>();
      for (const r of rows) counts.set(r[key], (counts.get(r[key]) ?? 0) + 1);
      return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    };
    return { status: top('status'), length: top('length') };
  }, [rows]);

  const shown = useMemo(() => {
    const q = filter.toLowerCase();
    return rows
      .filter(
        (r) => !q || `${r.payload} ${r.status} ${r.length} ${r.got}`.toLowerCase().includes(q),
      )
      .sort((a, b) => {
        const x = a[sort.key];
        const y = b[sort.key];
        const order =
          typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x).localeCompare(String(y), undefined, { numeric: true });
        return order * sort.dir || a.n - b.n;
      });
  }, [rows, filter, sort]);

  const chosen = rows.find((r) => r.n === selected) ?? null;
  const flagRow = rows.find((r) => r.flag);

  function exportCsv() {
    const cell = (v: unknown) => {
      const s = String(v);
      // A leading "=" would be run as a formula by spreadsheet apps.
      return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
    };
    const head = ['#', 'payload', 'status', 'length', 'ms', ...needles, 'extracted'];
    const lines = [
      head,
      ...shown.map((r) => [r.n, r.payload, r.status, r.length, r.time, ...r.hits, r.got]),
    ];
    const url = URL.createObjectURL(
      new Blob([lines.map((l) => l.map(cell).join(',')).join('\n')], { type: 'text/csv' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = `volley-${labId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const header = (key: SortKey, label: string) => (
    <th onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : 1 }))}>
      {label}
      {sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
    </th>
  );

  const number = (label: string, key: 'from' | 'to' | 'step' | 'pad' | 'min' | 'max' | 'count') => (
    <label className={css.field}>
      {label}
      <input
        type="number"
        className={`${css.input} ${css.num}`}
        value={current[key]}
        onChange={(e) => patchSet({ [key]: Number(e.target.value) })}
      />
    </label>
  );

  return (
    <div className={css.panel}>
      {isFreePlan && (
        <div className={css.row}>
          <span className={styles.proTagInline}>PRO</span>
          <span className={css.hint}>Launching a volley needs the Pro plan.</span>
          <Link href="/billing" className={styles.upgradeInlineLink}>
            Upgrade to Pro →
          </Link>
        </div>
      )}
      <div className={css.row} data-tour="volley-marks">
        <button type="button" className={styles.toolBtn} onClick={loadFromForge}>
          Load from Forge
        </button>
        <button type="button" className={styles.toolBtn} onClick={markSelection}>
          Mark selection
        </button>
        <button
          type="button"
          className={styles.toolBtn}
          onClick={() => setText(stripMarkers(text))}
        >
          Clear marks
        </button>
        <span className={css.hint}>
          {positions} marked {positions === 1 ? 'spot' : 'spots'}
        </span>
      </div>
      <textarea
        ref={areaRef}
        className={css.area}
        rows={7}
        aria-label="Volley request template"
        spellCheck={false}
        value={text}
        placeholder={`POST /login HTTP/1.1\nContent-Type: application/json\n\n{"username":"${OPEN}alice${CLOSE}","password":"${OPEN}x${CLOSE}"}`}
        onChange={(e) => setText(e.target.value)}
      />

      <div className={styles.modeSwitch} role="group" aria-label="Attack mode">
        {VOLLEY_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            title={m.help}
            className={`${styles.modeBtn} ${mode === m.id ? styles.modeBtnActive : ''}`}
            onClick={() => {
              setMode(m.id);
              setActiveSet(0);
            }}
          >
            {m.name}
          </button>
        ))}
      </div>
      <span className={css.hint}>{VOLLEY_MODES.find((m) => m.id === mode)?.help}</span>

      <div className={css.box}>
        {needed > 1 && (
          <div className={css.row}>
            {Array.from({ length: needed }, (_, i) => (
              <button
                key={i}
                type="button"
                className={`${styles.modeBtn} ${activeSet === i ? styles.modeBtnActive : ''}`}
                onClick={() => setActiveSet(i)}
              >
                Spot {i + 1}
              </button>
            ))}
          </div>
        )}
        <label className={css.field}>
          Payloads
          <select
            className={css.input}
            value={current.kind}
            onChange={(e) => patchSet({ kind: e.target.value as SetConfig['kind'] })}
          >
            {(Object.keys(SOURCE_LABELS) as SetConfig['kind'][])
              .filter((k) => k !== 'chain' || needed === 1)
              .map((k) => (
                <option key={k} value={k}>
                  {SOURCE_LABELS[k]}
                </option>
              ))}
          </select>
        </label>
        {current.kind === 'list' && (
          <textarea
            className={css.area}
            rows={4}
            aria-label="Payload list, one per line"
            placeholder="One payload per line"
            value={current.text}
            onChange={(e) => patchSet({ text: e.target.value })}
          />
        )}
        {current.kind === 'preset' && (
          <select
            className={css.input}
            aria-label="Built-in list"
            value={current.preset}
            onChange={(e) => patchSet({ preset: e.target.value })}
          >
            {Object.entries(PRESETS).map(([key, p]) => (
              <option key={key} value={key}>
                {p.label} ({p.values.length})
              </option>
            ))}
          </select>
        )}
        {current.kind === 'numbers' && (
          <div className={css.row}>
            {number('From', 'from')}
            {number('To', 'to')}
            {number('Step', 'step')}
            {number('Pad zeros', 'pad')}
          </div>
        )}
        {current.kind === 'letters' && (
          <div className={css.row}>
            <input
              className={css.input}
              aria-label="Characters to combine"
              value={current.alphabet}
              onChange={(e) => patchSet({ alphabet: e.target.value })}
            />
            {number('Shortest', 'min')}
            {number('Longest', 'max')}
          </div>
        )}
        {current.kind === 'variants' && (
          <input
            className={css.input}
            aria-label="Word to vary"
            value={current.word}
            onChange={(e) => patchSet({ word: e.target.value })}
          />
        )}
        {current.kind === 'blank' && <div className={css.row}>{number('Times', 'count')}</div>}
        {current.kind === 'chain' && (
          <div className={css.row}>
            <label className={css.field}>
              First value
              <input
                className={css.input}
                value={current.text}
                onChange={(e) => patchSet({ text: e.target.value })}
              />
            </label>
            {number('Rounds', 'count')}
            <span className={css.hint}>Each later value is what &quot;Pull out&quot; found.</span>
          </div>
        )}
      </div>

      <details className={css.box}>
        <summary>Shape each payload ({steps.length})</summary>
        {steps.map((s, i) => (
          <div key={i} className={css.row}>
            <select
              className={css.input}
              aria-label={`Step ${i + 1}`}
              value={s.kind}
              onChange={(e) =>
                setSteps(
                  steps.map((x, j) =>
                    j === i ? { ...x, kind: e.target.value as ProcessorKind } : x,
                  ),
                )
              }
            >
              {Object.entries(PROCESSOR_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            {['prefix', 'suffix', 'replace', 'slice', 'skip'].includes(s.kind) && (
              <input
                className={css.input}
                aria-label={`Step ${i + 1} value`}
                value={s.a}
                onChange={(e) =>
                  setSteps(steps.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))
                }
              />
            )}
            {s.kind === 'replace' && (
              <input
                className={css.input}
                aria-label={`Step ${i + 1} replacement`}
                placeholder="replacement"
                value={s.b}
                onChange={(e) =>
                  setSteps(steps.map((x, j) => (j === i ? { ...x, b: e.target.value } : x)))
                }
              />
            )}
            <button
              type="button"
              className={styles.toolBtn}
              onClick={() => setSteps(steps.filter((_, j) => j !== i))}
            >
              Remove
            </button>
          </div>
        ))}
        <div className={css.row}>
          <button
            type="button"
            className={styles.toolBtn}
            onClick={() => setSteps([...steps, { kind: 'prefix', a: '', b: '' }])}
          >
            Add step
          </button>
        </div>
      </details>

      <details className={css.box}>
        <summary>Read the answers</summary>
        <label className={css.hint}>
          Count these words (one per line)
          <textarea
            className={css.area}
            rows={2}
            value={matchText}
            onChange={(e) => setMatchText(e.target.value)}
          />
        </label>
        <label className={css.field}>
          Pull out (regex)
          <input
            className={css.input}
            style={{ flex: 1 }}
            placeholder='"token":"([^"]+)"'
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
          />
        </label>
      </details>

      <details className={css.box}>
        <summary>Prepare before each shot (fresh tokens, fresh sessions)</summary>
        <span className={css.hint}>
          This request is sent first. Values captured from its answer replace {'{{name}}'} in the
          request above.
        </span>
        <textarea
          className={css.area}
          rows={3}
          aria-label="Prepare request"
          placeholder={'GET /account HTTP/1.1'}
          value={prepare}
          onChange={(e) => setPrepare(e.target.value)}
        />
        <textarea
          className={css.area}
          rows={2}
          aria-label="Captures, one name = regex per line"
          value={captures}
          onChange={(e) => setCaptures(e.target.value)}
        />
      </details>

      <div className={css.row}>
        <label className={css.field}>
          At once
          <input
            type="number"
            min={1}
            max={MAX_CONCURRENCY}
            className={`${css.input} ${css.num}`}
            value={concurrency}
            onChange={(e) => setConcurrency(Number(e.target.value))}
          />
        </label>
        <label className={css.field}>
          Pause ms
          <input
            type="number"
            min={0}
            className={`${css.input} ${css.num}`}
            value={delay}
            onChange={(e) => setDelay(Number(e.target.value))}
          />
        </label>
        <label className={css.field}>
          Stop on
          <select
            className={css.input}
            value={stopOn}
            onChange={(e) => setStopOn(e.target.value as typeof stopOn)}
          >
            <option value="never">nothing</option>
            <option value="match">first counted word</option>
            {!isExamMode && <option value="flag">first flag</option>}
          </select>
        </label>
        <label className={css.field}>
          <input
            type="checkbox"
            checked={baseline}
            onChange={(e) => setBaseline(e.target.checked)}
          />
          Send original first
        </label>
        <label
          className={css.field}
          title={`Fire up to ${MAX_BURST} shots together, to race the server`}
        >
          <input type="checkbox" checked={burst} onChange={(e) => setBurst(e.target.checked)} />
          All at once (race)
        </label>
        <label className={css.field}>
          <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
          Follow redirects
        </label>
        <label className={css.field}>
          <input
            type="checkbox"
            checked={encodeLine}
            onChange={(e) => setEncodeLine(e.target.checked)}
          />
          Encode in URL
        </label>
        {running ? (
          <button
            type="button"
            className={styles.toolBtn}
            onClick={() => {
              stopRef.current = true;
            }}
          >
            Stop ({progress.done}/{progress.total})
          </button>
        ) : (
          <button
            type="button"
            className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
            onClick={() => void launch()}
            data-tour="volley-launch"
          >
            Launch {total > 0 ? Math.min(total, MAX_VOLLEY) : ''} shots
          </button>
        )}
      </div>
      {total > MAX_VOLLEY && (
        <span className={css.hint}>Only the first {MAX_VOLLEY} shots are sent.</span>
      )}

      {error && (
        <div className={styles.bannerErr} role="alert">
          <span>{error.message}</span>
          {error.pro && (
            <Link href="/billing" className={styles.upgradeInlineLink}>
              Upgrade to Pro →
            </Link>
          )}
        </div>
      )}

      {flagRow?.flag && (
        <div className={styles.flagDetectBanner} role="status">
          <span>
            Flag found at shot {flagRow.n}: <code>{flagRow.flag}</code>
          </span>
          <button
            type="button"
            className={`${styles.toolBtn} ${styles.toolBtnPrimary}`}
            onClick={() => onSubmitDetectedFlag(flagRow.flag as string)}
          >
            Submit Flag Now
          </button>
        </div>
      )}

      {rows.length > 0 && (
        <>
          <div className={css.row}>
            <input
              className={css.input}
              aria-label="Filter results"
              placeholder="Filter results"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <span className={css.hint}>
              {shown.length} rows. Highlighted values differ from the usual answer.
            </span>
            <button type="button" className={styles.toolBtn} onClick={exportCsv}>
              Export CSV
            </button>
          </div>
          <div className={css.tableWrap}>
            <table className={css.table}>
              <thead>
                <tr>
                  {header('n', '#')}
                  {header('payload', 'Payload')}
                  {header('status', 'Status')}
                  {header('length', 'Length')}
                  {header('time', 'ms')}
                  {needles.map((w, i) => (
                    <th key={i}>{w}</th>
                  ))}
                  {pattern && header('got', 'Pulled out')}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr
                    key={r.n}
                    className={selected === r.n ? css.selected : undefined}
                    onClick={() => setSelected(r.n)}
                  >
                    <td>{r.n}</td>
                    <td className={r.flag ? css.flag : undefined} title={r.payload}>
                      {r.payload}
                    </td>
                    <td className={r.status !== usual.status ? css.odd : undefined}>{r.status}</td>
                    <td className={r.length !== usual.length ? css.odd : undefined}>{r.length}</td>
                    <td>{r.time}</td>
                    {r.hits.map((h, i) => (
                      <td key={i}>{h || ''}</td>
                    ))}
                    {pattern && <td title={r.got}>{r.got}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {chosen && (
        <>
          <div className={css.row}>
            <strong className={css.hint}>Shot {chosen.n}</strong>
            <button
              type="button"
              className={styles.toolBtn}
              onClick={() => onOpenInForge(chosen.entry)}
            >
              Open in Forge
            </button>
          </div>
          <pre className={css.viewer}>{chosen.entry.rawRequest}</pre>
          <pre className={css.viewer}>{chosen.entry.rawResponse || chosen.entry.responseBody}</pre>
        </>
      )}
    </div>
  );
}
