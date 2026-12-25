import express, { type Router } from 'express';
import { derive, flagFor } from '../../../core/crypto.ts';
import type { LabContext } from '../context.ts';
import type { LabReq } from '../context.ts';
import { escHtml } from '../ui.ts';
import { labKit, str, type Call } from './lab.ts';
import { visit, type Cookie, type VReq, type VRes } from './victim.ts';

export const APP = 'https://app.northwind.example';
export const EVIL = 'https://exploit.attacker.example';
/** Every host under attacker.example is served by the learner's lure server. */
const isEvil = (hostname: string) =>
  hostname === 'attacker.example' || hostname.endsWith('.attacker.example');

export interface World<S> {
  state: S;
  flag: string;
  secret: (label: string, length?: number) => string;
}

export interface ClientLabDef<S> {
  title: string;
  intro: string;
  topic: string;
  init: (c: Call) => S;
  /** The virtual application (and any extra virtual hosts). */
  site: (req: VReq, world: World<S>) => VRes;
  /** Cookies already present in the victim's and the learner's browser. */
  victimCookies: (world: World<S>) => Cookie[];
  learnerCookies?: (world: World<S>) => Cookie[];
  /**
   * What the victim opens: 'exploit' = the learner's page on the lure server,
   * 'link' = any app URL the learner sends them, or a fixed app path.
   */
  victimOpens: 'exploit' | 'link' | string;
  victimClicks?: { x: number; y: number }[];
  /** When set, the flag is released once this becomes true after a victim visit. */
  solved?: (world: World<S>) => boolean;
  examples?: {
    label: string;
    method: string;
    path: string;
    body?: string;
    headers?: Record<string, string>;
  }[];
  starter?: string;
}

export const html = (body: string, headers: Record<string, string> = {}): VRes => ({
  status: 200,
  headers: { 'content-type': 'text/html; charset=utf-8', ...headers },
  body: `<!doctype html><html><head><meta charset="utf-8"></head><body>${body}</body></html>`,
});
export const json = (value: unknown, status = 200, headers: Record<string, string> = {}): VRes => ({
  status,
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(value),
});
export const redirect = (location: string, headers: Record<string, string> = {}): VRes => ({
  status: 302,
  headers: { location, ...headers },
  body: '',
});
export const notFound = (): VRes => ({
  status: 404,
  headers: { 'content-type': 'text/plain' },
  body: 'Not found',
});
export const form = (req: VReq): Record<string, string> => {
  const type = req.headers['content-type'] ?? '';
  if (/json/i.test(type)) {
    try {
      return JSON.parse(req.body) as Record<string, string>;
    } catch {
      return {};
    }
  }
  return Object.fromEntries(new URLSearchParams(req.body));
};
export const cookie = (
  name: string,
  value: string,
  extra: Partial<Cookie> = {},
  host = new URL(APP).hostname,
): Cookie => ({ host, name, value, sameSite: 'lax', httpOnly: true, ...extra });

const safeDecode = (url: string) => {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
};

export function clientLab<S>(router: Router, ctx: LabContext, def: ClientLabDef<S>) {
  const kit = labKit(router, ctx);
  const session = kit.store((c) => ({
    world: { state: def.init(c), flag: c.flag, secret: c.secret } as World<S>,
    exploit: def.starter ?? '<h1>Hello</h1>',
    learnerJar: undefined as Cookie[] | undefined,
    hits: [] as string[],
    deliveries: 0,
    busy: false,
  }));

  const evil =
    (exploit: string) =>
    (req: VReq, world: World<S>): VRes => {
      if (!isEvil(req.url.hostname)) return def.site(req, world);
      if (req.url.pathname === '/exploit')
        return { status: 200, headers: { 'content-type': 'text/html' }, body: exploit };
      if (req.url.pathname.endsWith('.js'))
        return {
          status: 200,
          headers: { 'content-type': 'application/javascript', 'access-control-allow-origin': '*' },
          body: exploit,
        };
      return {
        status: 200,
        headers: { 'content-type': 'text/plain', 'access-control-allow-origin': '*' },
        body: 'ok',
      };
    };

  /* The learner browses the virtual app with their own account. Responses are sandboxed so that
     markup produced by the lab never runs with the real lab origin. */
  router.all(
    /^\/site(\/.*)?$/,
    ctx.needTenant,
    express.text({ type: () => true, limit: '32kb' }),
    (req, res) => {
      const st = session(toCall(req));
      st.learnerJar ??= def.learnerCookies?.(st.world) ?? [];
      const url = new URL(req.url.replace(/^\/site/, '') || '/', APP);
      const hostOverride = str(req.headers['x-lab-host']);
      if (hostOverride && /^[a-z0-9.-]+$/i.test(hostOverride)) url.hostname = hostOverride;
      if (isEvil(url.hostname)) return void res.status(404).send('Not found');
      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(req.headers))
        if (
          typeof v === 'string' &&
          !/^(cookie|host|connection|content-length|accept-encoding)$/.test(k)
        )
          headers[k] = v;
      // Browsers refuse to set Origin and Referer from script, so the Workbench sends them as X-Lab-*.
      // Without an override, the lab hub's own values are presented as the virtual app's.
      for (const name of ['origin', 'referer']) {
        const override = headers['x-lab-' + name];
        delete headers['x-lab-' + name];
        if (override !== undefined) headers[name] = override;
        else if (headers[name]?.includes('//' + str(req.headers.host)))
          headers[name] = name === 'origin' ? url.origin : url.origin + '/';
      }
      for (const name of Object.keys(headers)) if (name.startsWith('sec-')) delete headers[name];
      const jar = Object.fromEntries(
        st.learnerJar.filter((k) => k.host === url.hostname).map((k) => [k.name, k.value]),
      );
      const body =
        typeof req.body === 'string'
          ? req.body
          : req.body && Object.keys(req.body).length
            ? JSON.stringify(req.body)
            : '';
      const out = def.site({ method: req.method, url, headers, body, cookies: jar }, st.world);
      for (const [k, v] of Object.entries(out.headers ?? {})) {
        const key = k.toLowerCase();
        if (key === 'set-cookie') {
          for (const line of Array.isArray(v) ? v : [v]) {
            const [pair = ''] = line.split(';');
            const eq = pair.indexOf('=');
            const name = pair.slice(0, eq);
            st.learnerJar = st.learnerJar!.filter(
              (x) => !(x.name === name && x.host === url.hostname),
            );
            st.learnerJar.push(cookie(name, pair.slice(eq + 1), {}, url.hostname));
          }
          res.setHeader('x-lab-set-cookie', v);
        } else if (key === 'location') res.setHeader('x-lab-location', v);
        else if (key !== 'content-security-policy') res.setHeader(k, v);
        else res.setHeader('x-lab-content-security-policy', v);
      }
      res.setHeader('content-security-policy', 'sandbox');
      res.setHeader('x-content-type-options', 'nosniff');
      res.status(out.status && out.status >= 300 && out.status < 400 ? 200 : (out.status ?? 200));
      if (out.status && out.status >= 300 && out.status < 400)
        res.setHeader('x-lab-status', String(out.status));
      res.send(out.body ?? '');
    },
  );

  function toCall(req: express.Request): Call {
    const r = req as LabReq;
    return {
      req,
      res: undefined as unknown as express.Response,
      db: r.db,
      tenant: r.s.tenant,
      flag: flagFor(ctx.secret, r.s.tenant),
      secret: (label, length = 24) => derive(ctx.secret, label, r.s.tenant).slice(0, length),
      body: {},
      query: {},
      header: () => '',
    };
  }

  kit.get('/exploit-server', (c) =>
    c.res.json({ exploit: session(c).exploit, address: EVIL + '/exploit' }),
  );
  kit.post('/exploit-server', (c) => {
    const st = session(c);
    st.exploit = str(c.body.html, 16_000);
    c.res.json({ stored: st.exploit.length, address: EVIL + '/exploit' });
  });
  kit.post('/exploit-server/deliver', async (c) => {
    const st = session(c);
    if (st.busy) return c.res.status(429).json({ error: 'The victim is still browsing.' });
    let url = EVIL + '/exploit';
    if (def.victimOpens === 'link') {
      const wanted = str(c.body.url, 4000);
      if (!wanted.startsWith(APP + '/'))
        return c.res.status(400).json({ error: `Send the victim a link that starts with ${APP}/` });
      url = wanted;
    } else if (def.victimOpens !== 'exploit') url = APP + def.victimOpens;
    st.busy = true;
    try {
      const jar = def.victimCookies(st.world).map((k) => ({ ...k }));
      const result = await visit({
        net: (req) => evil(st.exploit)(req, st.world),
        cookies: jar,
        url,
        clicks: def.victimClicks,
      });
      st.deliveries++;
      for (const entry of result.log)
        if (
          !entry.note &&
          isEvil(new URL(entry.url).hostname) &&
          new URL(entry.url).pathname !== '/exploit'
        )
          st.hits.push(`${entry.method} ${safeDecode(entry.url).slice(0, 1200)}`);
      st.hits = st.hits.slice(-40);
      c.res.json({
        visited: def.victimOpens === 'exploit' ? EVIL + '/exploit' : url,
        clicks: result.log.filter((e) => e.method === 'CLICK').map((e) => e.note),
        // Only a count: error messages would leak victim data past the access log.
        scriptErrors: result.errors.length,
        blocked: result.log
          .filter((e) => e.note && e.method !== 'CLICK')
          .map((e) => `${e.note}: ${new URL(e.url || APP).origin}`)
          .slice(0, 5),
        accessLog: st.hits,
      });
    } finally {
      st.busy = false;
    }
  });
  // Runs one of the lab's pages in the simulated browser with the learner's own cookies and
  // reports where the traced text ends up.
  kit.post('/__trace', async (c) => {
    const st = session(c);
    const path = str(c.body.path, 2000);
    const message = str(c.body.message, 4000);
    if (!path.startsWith('/site'))
      return c.res.status(400).json({ error: 'Trace a path under /site.' });
    if (st.busy) return c.res.status(429).json({ error: 'The simulated browser is busy.' });
    const target = APP + (path.slice('/site'.length) || '/');
    const literal = (v: string) => JSON.stringify(v).replace(/</g, '\\u003c');
    const sender = message
      ? `<iframe id="t"></iframe><script>var f=document.getElementById("t");f.addEventListener("load",function(){var m=${literal(message)};try{m=JSON.parse(m)}catch(e){}f.contentWindow.postMessage(m,"*")});f.src=${literal(target)};</script>`
      : '';
    st.busy = true;
    try {
      const result = await visit({
        net: (req) => evil(sender)(req, st.world),
        cookies: (st.learnerJar ?? def.learnerCookies?.(st.world) ?? []).map((k) => ({ ...k })),
        url: message ? EVIL + '/exploit' : target,
        trace: 't2trace',
      });
      c.res.json({ flows: result.flows, scriptErrors: result.errors.length });
    } finally {
      st.busy = false;
    }
  });
  kit.get('/exploit-server/log', (c) => c.res.json({ accessLog: session(c).hits }));
  if (def.solved)
    kit.get('/objective', (c) => {
      const st = session(c);
      if (st.deliveries > 0 && def.solved!(st.world))
        return c.res.json({ achieved: true, flag: c.flag });
      c.res.status(403).json({
        achieved: false,
        hint: 'The victim state has not changed the way the brief asks.',
      });
    });

  router.get('/exploit', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const link = def.victimOpens === 'link';
    const body = `
      <div class="panel">
        <h2 style="margin:0 0 0.3rem">Lure server</h2>
        <p style="color:var(--muted)">Your pages are served at <code>${escHtml(EVIL)}/exploit</code>; every request the victim makes to that host appears in the access log. The target application is <code>${escHtml(APP)}</code>.</p>
      </div>
      <div class="panel">
        <div class="form-row"><label for="ex-html">Page stored on your server</label><textarea id="ex-html" rows="12" style="width:100%;font-family:monospace"></textarea></div>
        ${link ? `<div class="form-row"><label for="ex-url">Link to send to the victim</label><input id="ex-url" value="${escHtml(APP)}/" /></div>` : ''}
        <button type="button" class="btn btn-secondary" id="ex-store">Store</button>
        <button type="button" class="btn" id="ex-go">${link ? 'Send link to victim' : def.victimOpens === 'exploit' ? 'Deliver to victim' : 'Ask the victim to visit ' + escHtml(def.victimOpens)}</button>
        ${def.solved ? '<button type="button" class="btn btn-secondary" id="ex-obj">Check objective</button>' : ''}
        <pre id="ex-out" style="white-space:pre-wrap;word-break:break-all;margin-top:0.8rem"></pre>
      </div>
      <script>
        (function () {
          var base = ${JSON.stringify(ctx.basePath)};
          var $ = function (id) { return document.getElementById(id); };
          function call(path, body) {
            return fetch(base + path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
              .then(function (r) { return r.json(); });
          }
          function show(j) { $('ex-out').textContent = JSON.stringify(j, null, 2); }
          call('/exploit-server').then(function (j) { $('ex-html').value = j.exploit; });
          function store() { return call('/exploit-server', { html: $('ex-html').value }); }
          $('ex-store').onclick = function () { store().then(show); };
          $('ex-go').onclick = function () {
            store().then(function () { return call('/exploit-server/deliver', ${link ? "{ url: $('ex-url').value }" : '{}'}); }).then(show).catch(function (e) { show(String(e)); });
          };
          if ($('ex-obj')) $('ex-obj').onclick = function () { call('/objective').then(show); };
        })();
      </script>`;
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'exploit',
        actor: ctx.loadActor(db, s.actor),
        db,
        session: s,
        topicLabel: def.topic,
        body,
      }),
    );
  });

  const nav = kit.page({
    title: def.title,
    intro: def.intro,
    topic: def.topic,
    examples: [{ label: 'Browse the app', method: 'GET', path: '/site/' }, ...(def.examples ?? [])],
  });
  return {
    ...nav,
    extraNav: [
      ...nav.extraNav,
      { href: ctx.basePath + '/exploit', label: 'Lure server', key: 'exploit' },
    ],
  };
}
