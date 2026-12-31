/**
 * Server side of the Gate: holds the learner's own browser requests to a lab — the first page load
 * and files included — until the workbench forwards or drops them.
 */
import { randomUUID } from 'node:crypto';
import { parse as parseQuery } from 'node:querystring';
import type express from 'express';
import { sanitizeTrafficHeaders, type TrafficAugmentedReq } from './traffic.ts';

/** The Gate opens by itself when the workbench stops asking for what is waiting. */
export const GATE_IDLE_MS = 10_000;
export const GATE_HOLD_MS = 60_000;
const MAX_HELD = 30;

/** Headers an edit may not touch: transport framing and the platform's own identity headers. */
const FIXED =
  /^(host|connection|keep-alive|content-length|transfer-encoding|upgrade|te|trailer|proxy-.*|x-internal-.*|x-lab-auth|x-tenant-id|x-try2at-source)$/;
/** Requests that start a session or keep the lab running are never held. */
const EXEMPT = /^\/(enter|healthz|__|api\/(internal|status|traffic))/;

interface Edit {
  method?: string;
  path?: string;
  headers?: Record<string, string>;
  body?: string;
  /** A whole edited answer: status line, headers, blank line, body. */
  response?: string;
}

interface Held {
  id: string;
  method: string;
  path: string;
  headers: Record<string, string>;
  body: string;
  /** Set when this is an answer on its way back, not a request. */
  response?: string;
  decide: (drop: boolean, edit?: Edit) => void;
}

function applyEdit(req: express.Request, shown: Held, edit: Edit): void {
  if (edit.method && /^[A-Z]{3,10}$/.test(edit.method)) req.method = edit.method;
  if (
    edit.path &&
    edit.path !== shown.path &&
    /^\/(?!\/)/.test(edit.path) &&
    !EXEMPT.test(edit.path)
  ) {
    req.url = edit.path;
    const q = edit.path.indexOf('?');
    (req as { query: unknown }).query = q < 0 ? {} : { ...parseQuery(edit.path.slice(q + 1)) };
  }
  if (edit.headers) {
    const next = Object.fromEntries(
      Object.entries(edit.headers).map(([k, v]) => [k.toLowerCase(), String(v)]),
    );
    // Only what the learner changed is applied, so redacted values survive an untouched forward.
    for (const name of Object.keys(shown.headers))
      if (!(name in next) && !FIXED.test(name)) delete req.headers[name];
    for (const [name, value] of Object.entries(next))
      if (value !== shown.headers[name] && !FIXED.test(name) && !/[\r\n]/.test(value))
        req.headers[name] = value;
  }
  if (typeof edit.body === 'string' && edit.body !== shown.body) {
    const type = String(req.headers['content-type'] ?? '');
    let body: unknown = edit.body;
    try {
      if (type.includes('json')) body = JSON.parse(edit.body);
      else if (type.includes('x-www-form-urlencoded')) body = { ...parseQuery(edit.body) };
    } catch {
      body = {};
    }
    req.body = body;
    (req as TrafficAugmentedReq)._rawTrafficBody = edit.body;
  }
}

/** Only text is worth editing; images and fonts go straight through. */
const TEXT =
  /^(text\/|application\/(json|javascript|xml|x-www-form-urlencoded))|\+(json|xml)|^image\/svg/;

const headerLines = (res: express.Response) =>
  Object.entries(res.getHeaders()).flatMap(([name, value]) =>
    (Array.isArray(value) ? value : [value]).map((v) => `${name}: ${v}`),
  );

function applyAnswer(res: express.Response, shown: string, edited: string): Buffer {
  const split = (raw: string) => {
    const text = raw.replace(/\r\n/g, '\n');
    const gap = text.indexOf('\n\n');
    const [status = '', ...lines] = (gap < 0 ? text : text.slice(0, gap)).split('\n');
    const headers = new Map<string, string[]>();
    for (const line of lines) {
      const colon = line.indexOf(':');
      if (colon < 1) continue;
      const name = line.slice(0, colon).trim().toLowerCase();
      headers.set(name, [...(headers.get(name) ?? []), line.slice(colon + 1).trim()]);
    }
    return { status, headers, body: gap < 0 ? '' : text.slice(gap + 2) };
  };
  const before = split(shown);
  const after = split(edited);
  if (!res.headersSent) {
    const code = Number(/^HTTP\/\S+\s+(\d{3})/.exec(after.status)?.[1]);
    if (code >= 200) res.statusCode = code;
    for (const name of before.headers.keys()) if (!after.headers.has(name)) res.removeHeader(name);
    for (const [name, values] of after.headers) {
      if (FIXED.test(name) || values.join() === before.headers.get(name)?.join()) continue;
      try {
        res.setHeader(name, values.length > 1 ? values : values[0]!);
      } catch {
        // A header Node refuses is left as it was.
      }
    }
    res.removeHeader('content-length');
  }
  return Buffer.from(after.body);
}

export function createGateHold(resolveTenant: (req: express.Request) => string | null) {
  const armed = new Map<string, number>();
  const answering = new Set<string>();
  const queues = new Map<string, Map<string, Held>>();
  const queueOf = (tenant: string) => queues.get(tenant) ?? new Map<string, Held>();
  const isArmed = (tenant: string) => Date.now() - (armed.get(tenant) ?? 0) < GATE_IDLE_MS;
  const releaseAll = (tenant: string) => {
    // Disarm first, so a request released here cannot have its answer held.
    armed.delete(tenant);
    answering.delete(tenant);
    for (const held of [...queueOf(tenant).values()]) held.decide(false);
    queues.delete(tenant);
  };

  /** `POST /__gate` from the workbench: arm, read what is waiting, or give a verdict. */
  const control: express.RequestHandler = (req, res) => {
    const tenant = resolveTenant(req);
    // Only the portal's proxy sets this header, so no other page can drive the Gate.
    if (!tenant || req.headers['x-try2at-source'] !== 'repeater')
      return void res.status(403).json({ error: 'Drive the Gate from the workbench.' });
    const body = (req.body ?? {}) as {
      on?: boolean;
      answers?: boolean;
      id?: string;
      drop?: boolean;
      edit?: Edit;
    };
    res.setHeader('Cache-Control', 'no-store');
    if (body.on === false) {
      releaseAll(tenant);
      return void res.json({ held: [] });
    }
    armed.set(tenant, Date.now());
    if (body.answers === true) answering.add(tenant);
    else if (body.answers === false) answering.delete(tenant);
    if (body.id) queueOf(tenant).get(body.id)?.decide(Boolean(body.drop), body.edit);
    res.json({ held: [...queueOf(tenant).values()].map(({ decide: _decide, ...shown }) => shown) });
  };

  /** Buffers what the lab writes and offers it for editing before it leaves. */
  function holdAnswer(tenant: string, req: express.Request, res: express.Response): void {
    const write = res.write;
    const end = res.end;
    const chunks: Buffer[] = [];
    const keep = (chunk: unknown, encoding: unknown) => {
      if (chunk === undefined || chunk === null || typeof chunk === 'function') return;
      const enc = typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8';
      chunks.push(
        typeof chunk === 'string' ? Buffer.from(chunk, enc) : Buffer.from(chunk as Buffer),
      );
    };
    res.write = ((chunk: unknown, encoding?: unknown, cb?: unknown) => {
      keep(chunk, encoding);
      const done = typeof encoding === 'function' ? encoding : cb;
      if (typeof done === 'function') done();
      return true;
    }) as typeof res.write;
    res.end = ((chunk?: unknown, encoding?: unknown, cb?: unknown) => {
      keep(chunk, encoding);
      res.write = write;
      res.end = end;
      const callback = [chunk, encoding, cb].find((x) => typeof x === 'function') as
        (() => void) | undefined;
      const body = Buffer.concat(chunks);
      const send = (out: Buffer) => void res.end(out, callback);
      const queue = queueOf(tenant);
      const type = String(res.getHeader('content-type') ?? '');
      if (!body.length || !TEXT.test(type) || !isArmed(tenant) || queue.size >= MAX_HELD) {
        send(body);
        return res;
      }
      queues.set(tenant, queue);
      const shown = [
        `HTTP/1.1 ${res.statusCode}`,
        ...headerLines(res),
        '',
        body.toString('utf8'),
      ].join('\n');
      park(
        queue,
        res,
        {
          method: req.method,
          path: req.url,
          headers: {},
          body: '',
          response: shown,
        },
        (drop, edit) => {
          if (drop) {
            if (!res.headersSent) res.statusCode = 403;
            res.removeHeader('content-length');
            return send(Buffer.from('Dropped at the Gate.'));
          }
          send(edit?.response === undefined ? body : applyAnswer(res, shown, edit.response));
        },
      );
      return res;
    }) as typeof res.end;
  }

  /** Queue something until a verdict, the time limit, or the browser giving up. */
  function park(
    queue: Map<string, Held>,
    res: express.Response,
    item: Omit<Held, 'id' | 'decide'>,
    act: (drop: boolean, edit: Edit | undefined, held: Held) => void,
  ): void {
    const held: Held = { ...item, id: randomUUID(), decide: () => {} };
    let done = false;
    const finish = () => {
      done = true;
      clearTimeout(timer);
      res.off('close', finish);
      queue.delete(held.id);
    };
    held.decide = (drop, edit) => {
      if (done) return;
      finish();
      act(drop, edit, held);
    };
    const timer = setTimeout(() => held.decide(false), GATE_HOLD_MS);
    res.once('close', finish);
    queue.set(held.id, held);
  }

  const hold: express.RequestHandler = (req, res, next) => {
    if (req.headers['x-try2at-source'] === 'repeater' || EXEMPT.test(req.url)) return next();
    const tenant = resolveTenant(req);
    if (!tenant || !isArmed(tenant)) return next();
    const queue = queueOf(tenant);
    if (queue.size >= MAX_HELD) return next();
    queues.set(tenant, queue);

    const item = {
      method: req.method,
      path: req.url,
      headers: sanitizeTrafficHeaders(
        Object.fromEntries(
          Object.entries(req.headers).map(([k, v]) => [
            k,
            Array.isArray(v) ? v.join(', ') : (v ?? ''),
          ]),
        ),
        { stripInternal: true },
      ),
      body: (req as TrafficAugmentedReq)._rawTrafficBody ?? '',
    };
    park(queue, res, item, (drop, edit, held) => {
      if (drop) return void res.status(403).type('text/plain').send('Dropped at the Gate.');
      if (edit) applyEdit(req, held, edit);
      if (answering.has(tenant) && isArmed(tenant)) holdAnswer(tenant, req, res);
      next();
    });
  };

  return { control, hold, releaseAll };
}
