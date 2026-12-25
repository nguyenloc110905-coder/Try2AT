import express, { type Request, type Response, type Router } from 'express';
import { derive, flagFor } from '../../../core/crypto.ts';
import type { LabContext, LabReq } from '../context.ts';
import type { Db } from '../tenant.ts';
import { Echo } from './echo.ts';
import { registerWorkbench, type WorkbenchExample } from '../workbench.ts';

export type Body = Record<string, unknown>;

export interface Call {
  req: Request;
  res: Response;
  tenant: string;
  db: Db;
  /** The flag for this learner. Only hand it out once the objective is met. */
  flag: string;
  /** Stable per-learner secret for passwords, keys and identifiers. */
  secret: (label: string, length?: number) => string;
  body: Body;
  query: Record<string, string>;
  header: (name: string) => string;
}

export const str = (v: unknown, max = 4000): string =>
  typeof v === 'string' ? v.slice(0, max) : '';
export const isObject = (v: unknown): v is Body =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

/** Small helper layer shared by API-centric labs. */
export function labKit(router: Router, ctx: LabContext) {
  const call = (req: Request, res: Response): Call => {
    const { s, db } = req as LabReq;
    return {
      req,
      res,
      db,
      tenant: s.tenant,
      flag: flagFor(ctx.secret, s.tenant),
      secret: (label, length = 24) => derive(ctx.secret, label, s.tenant).slice(0, length),
      body: isObject(req.body) ? req.body : {},
      query: Object.fromEntries(
        Object.entries(req.query).map(([k, v]) => [k, String(Array.isArray(v) ? v[0] : v)]),
      ),
      header: (name) => str(req.headers[name.toLowerCase()]),
    };
  };
  const route =
    (method: 'get' | 'post' | 'put' | 'patch' | 'delete' | 'all') =>
    (path: string, handler: (c: Call) => unknown) =>
      router[method](path, ctx.needTenant, async (req, res, next) => {
        try {
          await handler(call(req, res));
        } catch (err) {
          next(err);
        }
      });
  const echoes = new WeakMap<Db, Echo>();
  const echoFor = (c: Call) => {
    let echo = echoes.get(c.db);
    if (!echo)
      echoes.set(c.db, (echo = new Echo(c.secret('echo', 10).toLowerCase() + '.echo.example')));
    return echo;
  };
  return {
    /** Gives the lab an Echo listener and serves it at GET <base>/__echo. */
    echo() {
      route('get')('/__echo', (c) => {
        const echo = echoFor(c);
        c.res.set('Cache-Control', 'no-store').json({ address: echo.address, pings: echo.pings });
      });
      return echoFor;
    },
    get: route('get'),
    post: route('post'),
    put: route('put'),
    patch: route('patch'),
    delete: route('delete'),
    all: route('all'),
    /** Body parser for non-JSON payloads (XML, YAML, raw HTTP). */
    text: express.text({
      type: (req) => !/json/i.test(req.headers['content-type'] ?? ''),
      limit: '32kb',
    }),
    /** Per-tenant state. Keyed on the tenant database object so Reset Lab clears it. */
    store<T>(init: (c: Call) => T): (c: Call) => T {
      const states = new WeakMap<Db, T>();
      return (c) => {
        let value = states.get(c.db);
        if (value === undefined) states.set(c.db, (value = init(c)));
        return value;
      };
    },
    page(opts: { title: string; intro: string; topic: string; examples: WorkbenchExample[] }) {
      return registerWorkbench(router, ctx, {
        title: opts.title,
        intro: opts.intro,
        topicLabel: opts.topic,
        examples: opts.examples,
      });
    },
  };
}
export type LabKit = ReturnType<typeof labKit>;
