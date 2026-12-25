/**
 * Deterministic victim browser for client-side labs (XSS, CSRF, clickjacking, DOM, OAuth, CORS).
 *
 * Pages are parsed with parse5 and their scripts run inside a QuickJS (WebAssembly) sandbox with
 * no access to Node. The "network" is a function supplied by the lab, so nothing leaves the process.
 */
import { parse, parseFragment, type DefaultTreeAdapterMap } from 'parse5';
import { getQuickJS, shouldInterruptAfterDeadline, type QuickJSContext } from 'quickjs-emscripten';
import { DOM_PRELUDE } from './dom-prelude.ts';

export interface VReq {
  method: string;
  url: URL;
  headers: Record<string, string>;
  body: string;
  cookies: Record<string, string>;
}
export interface VRes {
  status?: number;
  headers?: Record<string, string | string[]>;
  body?: string;
}
export type VirtualNet = (req: VReq) => VRes;

export interface Cookie {
  host: string;
  name: string;
  value: string;
  sameSite: 'strict' | 'lax' | 'none';
  httpOnly: boolean;
}

export interface VisitLogEntry {
  method: string;
  url: string;
  status: number;
  note?: string;
}

export interface VisitResult {
  log: VisitLogEntry[];
  finalUrl: string;
  alerts: string[];
  errors: string[];
  /** Places where the traced text reached a risky sink. */
  flows: { sink: string; value: string }[];
}

export interface VisitOptions {
  net: VirtualNet;
  cookies: Cookie[];
  url: string;
  /** The victim clicks these viewport points on the top page, in order. */
  clicks?: { x: number; y: number }[];
  storage?: Record<string, string>;
  trace?: string;
}

const LIMITS = { requests: 80, navigations: 10, windows: 12, deadlineMs: 1500, ticks: 8 };
const site = (u: URL) => u.hostname.split('.').slice(-2).join('.');

type Node5 = DefaultTreeAdapterMap['node'];
interface Json {
  n?: string;
  a?: Record<string, string>;
  c?: Json[];
  t?: string;
}
function toJson(node: Node5, depth = 0): Json | null {
  if (node.nodeName === '#text') return { t: (node as DefaultTreeAdapterMap['textNode']).value };
  if (node.nodeName === '#comment' || node.nodeName === '#documentType') return null;
  const el = node as DefaultTreeAdapterMap['element'] &
    DefaultTreeAdapterMap['template'] & { content?: DefaultTreeAdapterMap['documentFragment'] };
  const a: Record<string, string> = {};
  for (const attr of el.attrs ?? []) a[attr.name.toLowerCase()] = attr.value;
  const kids = depth > 60 ? [] : (el.childNodes ?? []);
  return {
    n: el.tagName ?? 'root',
    a,
    c: kids.map((k) => toJson(k, depth + 1)).filter((x): x is Json => x !== null),
  };
}

interface Csp {
  script: string[] | null;
  ancestors: string[] | null;
  connect: string[] | null;
}
function parseCsp(header: string): Csp {
  const map = new Map<string, string[]>();
  for (const part of header.split(';')) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name && !map.has(name.toLowerCase())) map.set(name.toLowerCase(), values);
  }
  return {
    script: map.get('script-src') ?? map.get('default-src') ?? null,
    ancestors: map.get('frame-ancestors') ?? null,
    connect: map.get('connect-src') ?? map.get('default-src') ?? null,
  };
}
function sourceAllows(sources: string[], target: URL, self: URL): boolean {
  return sources.some((s) => {
    if (s === "'self'") return target.origin === self.origin;
    if (s === '*') return true;
    if (s.startsWith("'")) return false;
    const m = /^(?:(https?):\/\/)?(\*\.)?([a-z0-9.-]+)$/i.exec(s);
    if (!m) return false;
    if (m[1] && target.protocol !== m[1] + ':') return false;
    return m[2] ? target.hostname.endsWith('.' + m[3]) : target.hostname === m[3];
  });
}

interface Win {
  id: number;
  url: URL;
  origin: string;
  vm: QuickJSContext | null;
  csp: Csp;
  parent: Win | null;
  opener: Win | null;
  frames: Win[];
  sandbox: string[] | null;
  style: string | null;
  referrerPolicy: string;
  base: string | null;
  dom: Json | null;
  pending: {
    url: string;
    method: string;
    body: string;
    headers: Record<string, string>;
    from: URL;
  } | null;
  messages: { data: string; origin: string }[];
  dead: boolean;
}

interface Nav {
  method?: string;
  body?: string;
  headers?: Record<string, string>;
  from?: URL | null;
}

export async function visit(opts: VisitOptions): Promise<VisitResult> {
  const quickjs = await getQuickJS();
  const jar = opts.cookies;
  const storage = opts.storage ?? {};
  const result: VisitResult = { log: [], finalUrl: opts.url, alerts: [], errors: [], flows: [] };
  const windows: Win[] = [];
  let requests = 0;
  let navigations = 0;
  const started = Date.now();

  const cookiesFor = (url: URL, sameSite: boolean, topGet: boolean) => {
    const out: Record<string, string> = {};
    for (const c of jar) {
      if (c.host !== url.hostname) continue;
      if (!sameSite && (c.sameSite === 'strict' || (c.sameSite === 'lax' && !topGet))) continue;
      out[c.name] = c.value;
    }
    return out;
  };

  const storeCookie = (url: URL, line: string, fromScript: boolean) => {
    const [pair = '', ...attrs] = line.split(';');
    const eq = pair.indexOf('=');
    if (eq < 1) return;
    const name = pair.slice(0, eq).trim();
    const flags = new Map(
      attrs.map((a) => {
        const [k = '', v = ''] = a.split('=');
        return [k.trim().toLowerCase(), v.trim().toLowerCase()];
      }),
    );
    const existing = jar.findIndex((c) => c.host === url.hostname && c.name === name);
    if (fromScript && existing >= 0 && jar[existing]!.httpOnly) return;
    const same = flags.get('samesite');
    const cookie: Cookie = {
      host: url.hostname,
      name,
      value: pair.slice(eq + 1).trim(),
      sameSite: same === 'strict' || same === 'none' ? same : 'lax',
      httpOnly: !fromScript && flags.has('httponly'),
    };
    if (existing >= 0) jar.splice(existing, 1);
    if (flags.get('max-age') !== '0') jar.push(cookie);
  };

  const transmit = (
    method: string,
    url: URL,
    headers: Record<string, string>,
    body: string,
    cookies: Record<string, string>,
  ): Required<VRes> => {
    if (++requests > LIMITS.requests) return { status: 429, headers: {}, body: '' };
    const res = opts.net({ method, url, headers, body, cookies });
    const status = res.status ?? 200;
    result.log.push({ method, url: url.href, status });
    return { status, headers: res.headers ?? {}, body: res.body ?? '' };
  };
  const header = (res: Required<VRes>, name: string): string => {
    for (const [k, v] of Object.entries(res.headers))
      if (k.toLowerCase() === name) return Array.isArray(v) ? v.join(', ') : v;
    return '';
  };
  const applyCookies = (url: URL, res: Required<VRes>) => {
    for (const [k, v] of Object.entries(res.headers))
      if (k.toLowerCase() === 'set-cookie')
        for (const line of Array.isArray(v) ? v : [v]) storeCookie(url, line, false);
  };
  const referrerFor = (from: URL, to: URL, policy: string): string => {
    const full = from.href.split('#')[0]!;
    const p = policy || 'strict-origin-when-cross-origin';
    if (p === 'no-referrer') return '';
    if (p === 'unsafe-url' || p === 'no-referrer-when-downgrade') return full;
    if (p === 'origin') return from.origin + '/';
    if (p === 'same-origin') return from.origin === to.origin ? full : '';
    return from.origin === to.origin ? full : from.origin + '/';
  };

  const framingBlocked = (res: Required<VRes>, url: URL, parent: Win): boolean => {
    const csp = parseCsp(header(res, 'content-security-policy'));
    const chain: Win[] = [];
    for (let w: Win | null = parent; w; w = w.parent) chain.push(w);
    if (csp.ancestors)
      return !chain.every((w) => sourceAllows(csp.ancestors!, new URL(w.url), url));
    const xfo = header(res, 'x-frame-options').toUpperCase();
    if (xfo === 'DENY') return true;
    return xfo === 'SAMEORIGIN' && !chain.every((w) => w.origin === url.origin);
  };

  /** Load a document into `win`, following redirects. */
  const load = (win: Win, target: string, nav: Nav = {}) => {
    if (++navigations > LIMITS.navigations + LIMITS.windows) return;
    let url: URL;
    try {
      url = new URL(target, win.url);
    } catch {
      return;
    }
    if (url.protocol === 'javascript:') {
      if (win.vm && (!win.csp.script || win.csp.script.includes("'unsafe-inline'")))
        run(win, decodeURIComponent(url.href.slice('javascript:'.length)));
      return;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    let method = nav.method ?? 'GET';
    let body = nav.body ?? '';
    const from = nav.from ?? null;
    let crossSiteRedirect = false;
    let res: Required<VRes> = { status: 0, headers: {}, body: '' };
    for (let hop = 0; hop < 8; hop++) {
      const topSite = site(win.parent ? topOf(win).url : url);
      const sameSite =
        !crossSiteRedirect &&
        (!from || site(from) === site(url)) &&
        (!win.parent || topSite === site(url));
      const headers: Record<string, string> = { ...(nav.headers ?? {}) };
      if (from) {
        const ref = referrerFor(from, url, win.referrerPolicy);
        if (ref) headers.referer = ref;
        if (method !== 'GET') headers.origin = from.origin;
      }
      headers['sec-fetch-site'] = !from ? 'none' : sameSite ? 'same-origin' : 'cross-site';
      headers['sec-fetch-dest'] = win.parent ? 'iframe' : 'document';
      res = transmit(
        method,
        url,
        headers,
        body,
        cookiesFor(url, sameSite, !win.parent && method === 'GET'),
      );
      applyCookies(url, res);
      const location = header(res, 'location');
      if (res.status < 300 || res.status > 399 || !location) break;
      const next = new URL(location, url);
      if (!next.hash && url.hash) next.hash = url.hash;
      if (site(next) !== site(url)) crossSiteRedirect = true;
      if (res.status !== 307 && res.status !== 308) {
        method = 'GET';
        body = '';
      }
      url = next;
    }
    dispose(win);
    win.url = url;
    win.origin = url.origin;
    win.frames = [];
    if (!win.parent) result.finalUrl = url.href;
    if (win.parent && framingBlocked(res, url, win.parent)) {
      result.log.push({
        method: 'FRAME',
        url: url.href,
        status: 0,
        note: 'blocked by framing policy',
      });
      return;
    }
    const type = header(res, 'content-type') || 'text/html';
    if (!/text\/html|image\/svg|application\/xhtml/i.test(type)) return;
    win.csp = parseCsp(header(res, 'content-security-policy'));
    const tree = toJson(parse(res.body) as unknown as Node5)!;
    const meta = findAll(tree, (n) => n.n === 'meta');
    const policy =
      header(res, 'referrer-policy') ||
      meta.find((m) => m.a!.name?.toLowerCase() === 'referrer')?.a!.content ||
      '';
    win.referrerPolicy = policy.toLowerCase();
    const metaCsp = meta.find(
      (m) => m.a!['http-equiv']?.toLowerCase() === 'content-security-policy',
    );
    if (metaCsp && !win.csp.script) win.csp.script = parseCsp(metaCsp.a!.content ?? '').script;
    win.base = findAll(tree, (n) => n.n === 'base' && Boolean(n.a!.href))[0]?.a!.href ?? null;
    win.dom = tree;
    boot(win, from ? referrerFor(from, url, win.referrerPolicy) : '');
  };

  const findAll = (node: Json, test: (n: Json) => boolean, out: Json[] = []): Json[] => {
    if (node.n && test(node)) out.push(node);
    for (const c of node.c ?? []) findAll(c, test, out);
    return out;
  };
  const topOf = (w: Win): Win => (w.parent ? topOf(w.parent) : w);
  const newWindow = (url: URL, parent: Win | null, opener: Win | null): Win => {
    const win: Win = {
      id: windows.length,
      url,
      origin: url.origin,
      vm: null,
      csp: { script: null, ancestors: null, connect: null },
      parent,
      opener,
      frames: [],
      sandbox: null,
      style: null,
      referrerPolicy: '',
      base: null,
      dom: null,
      pending: null,
      messages: [],
      dead: false,
    };
    windows.push(win);
    return win;
  };

  const dispose = (win: Win) => {
    for (const f of win.frames) {
      dispose(f);
      f.dead = true;
    }
    if (win.vm) {
      try {
        win.vm.dispose();
      } catch {
        /* a sandbox that ran out of resources may fail to dispose cleanly */
      }
      win.vm = null;
    }
    win.messages = [];
  };

  const run = (win: Win, code: string) => {
    const vm = win.vm;
    if (!vm) return;
    vm.runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + LIMITS.deadlineMs));
    const out = vm.evalCode(code);
    if (out.error) {
      result.errors.push(String(vm.dump(out.error)?.message ?? 'script error').slice(0, 200));
      out.error.dispose();
    } else out.value.dispose();
    const jobs = vm.runtime.executePendingJobs();
    jobs.dispose?.();
  };

  const bridge = (
    win: Win,
    op: string,
    arg: Record<string, unknown>,
    referrer: string,
  ): unknown => {
    const abs = (u: unknown) => {
      try {
        return new URL(String(u), win.base ? new URL(win.base, win.url) : win.url);
      } catch {
        return null;
      }
    };
    const sandboxed = (flag: string) => win.sandbox !== null && !win.sandbox.includes(flag);
    const originHeader = sandboxed('allow-same-origin') ? 'null' : win.origin;
    const subrequest = (url: URL) => {
      const sameSite =
        originHeader !== 'null' &&
        site(url) === site(win.url) &&
        site(topOf(win).url) === site(url);
      const ref = referrerFor(win.url, url, win.referrerPolicy);
      return { sameSite, headers: (ref ? { referer: ref } : {}) as Record<string, string> };
    };
    switch (op) {
      case 'env':
        return {
          url: win.url.href,
          origin: originHeader,
          hostname: win.url.hostname,
          referrer,
          framed: Boolean(win.parent),
          opener: Boolean(win.opener),
          userAgent: 'Mozilla/5.0 (Try2AT victim browser)',
          trace: opts.trace,
        };
      case 'document':
        return win.dom;
      case 'url': {
        try {
          const u = new URL(String(arg.u), arg.b ? String(arg.b) : undefined);
          const {
            href,
            origin,
            protocol,
            host,
            hostname,
            port,
            pathname,
            search,
            hash,
            username,
            password,
          } = u;
          return {
            href,
            origin,
            protocol,
            host,
            hostname,
            port,
            pathname,
            search,
            hash,
            username,
            password,
          };
        } catch {
          return null;
        }
      }
      case 'parse':
        return (
          toJson(parseFragment(String(arg.html).slice(0, 100_000)) as unknown as Node5)!.c ?? []
        );
      case 'log':
        if (arg.sink !== undefined) {
          if (result.flows.length < 30)
            result.flows.push({ sink: String(arg.sink), value: String(arg.value).slice(0, 300) });
        } else if (arg.alert !== undefined) result.alerts.push(String(arg.alert).slice(0, 500));
        else result.errors.push(String(arg.error).slice(0, 200));
        return null;
      case 'allow': {
        const src = win.csp.script;
        if (sandboxed('allow-scripts')) return false;
        if (!src) return true;
        if (arg.nonce && src.includes(`'nonce-${arg.nonce}'`)) return true;
        const hasNonce = src.some((s) => s.startsWith("'nonce-"));
        return src.includes("'unsafe-inline'") && !hasNonce;
      }
      case 'getCookie': {
        if (originHeader === 'null') return '';
        return jar
          .filter((c) => c.host === win.url.hostname && !c.httpOnly)
          .map((c) => c.name + '=' + c.value)
          .join('; ');
      }
      case 'setCookie':
        if (originHeader !== 'null') storeCookie(win.url, String(arg.v), true);
        return null;
      case 'store': {
        const key = `${arg.kind}:${originHeader}:${arg.k}`;
        if (arg.op === 'set') storage[key] = String(arg.v).slice(0, 4000);
        if (arg.op === 'del') delete storage[key];
        return arg.op === 'get' ? (storage[key] ?? null) : null;
      }
      case 'script': {
        const url = abs(arg.src);
        if (!url) return null;
        const csp = win.csp.script;
        const byNonce = Boolean(arg.nonce) && csp?.includes(`'nonce-${arg.nonce}'`);
        if (url.protocol === 'data:') {
          if (csp && !csp.includes('data:')) return null;
          const m = /^data:[^,]*?(;base64)?,(.*)$/s.exec(url.href);
          if (!m) return null;
          return m[1] ? Buffer.from(m[2]!, 'base64').toString('utf8') : decodeURIComponent(m[2]!);
        }
        if (csp && !byNonce && !sourceAllows(csp, url, win.url)) {
          result.log.push({ method: 'GET', url: url.href, status: 0, note: 'blocked by CSP' });
          return null;
        }
        const { sameSite, headers } = subrequest(url);
        const res = transmit('GET', url, headers, '', cookiesFor(url, sameSite, false));
        return res.status === 200 ? res.body : null;
      }
      case 'resource': {
        const url = abs(arg.src);
        if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) return false;
        const { sameSite, headers } = subrequest(url);
        const res = transmit('GET', url, headers, '', cookiesFor(url, sameSite, false));
        applyCookies(url, res);
        return res.status === 200 && /^image\//i.test(header(res, 'content-type'));
      }
      case 'fetch': {
        const url = abs(arg.url);
        if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:'))
          return { blocked: true };
        if (win.csp.connect && !sourceAllows(win.csp.connect, url, win.url))
          return { blocked: true };
        const method = String(arg.method);
        const headers: Record<string, string> = {};
        for (const [k, v] of Object.entries((arg.headers ?? {}) as Record<string, unknown>)) {
          const key = k.toLowerCase();
          if (/^(cookie|origin|referer|host|sec-.*)$/.test(key)) continue;
          headers[key] = String(v);
        }
        const cross = url.origin !== originHeader;
        const credentials = String(arg.credentials);
        const withCreds = credentials === 'include' || (credentials === 'same-origin' && !cross);
        const noCors = arg.mode === 'no-cors';
        const sub = subrequest(url);
        Object.assign(headers, sub.headers);
        if (cross || method !== 'GET') headers.origin = originHeader;
        headers['sec-fetch-site'] = cross
          ? sub.sameSite
            ? 'same-site'
            : 'cross-site'
          : 'same-origin';
        const simple =
          /^(GET|HEAD|POST)$/.test(method) &&
          Object.keys(headers).every((k) =>
            /^(accept|accept-language|content-language|origin|referer|sec-fetch-site|content-type)$/.test(
              k,
            ),
          ) &&
          (!headers['content-type'] ||
            /^(application\/x-www-form-urlencoded|multipart\/form-data|text\/plain)/i.test(
              headers['content-type'],
            ));
        const cors = (res: Required<VRes>) => {
          const allow = header(res, 'access-control-allow-origin');
          if (withCreds)
            return (
              allow === originHeader && header(res, 'access-control-allow-credentials') === 'true'
            );
          return allow === '*' || allow === originHeader;
        };
        if (cross && noCors && !simple) return { blocked: true };
        if (cross && !noCors && !simple) {
          const pre = transmit(
            'OPTIONS',
            url,
            { origin: originHeader, 'access-control-request-method': method },
            '',
            {},
          );
          const allowedHeaders = header(pre, 'access-control-allow-headers').toLowerCase();
          const needed = Object.keys(headers).filter(
            (k) => !/^(origin|referer|sec-fetch-site|accept)$/.test(k),
          );
          if (
            pre.status >= 300 ||
            !cors(pre) ||
            !needed.every((h) => allowedHeaders.split(/,\s*/).includes(h)) ||
            (!/^(GET|HEAD|POST)$/.test(method) &&
              !header(pre, 'access-control-allow-methods').toUpperCase().includes(method))
          )
            return { blocked: true };
        }
        const jarCookies = withCreds ? cookiesFor(url, sub.sameSite, false) : {};
        const res = transmit(
          method,
          url,
          headers,
          String(arg.body ?? '').slice(0, 20_000),
          jarCookies,
        );
        if (withCreds) applyCookies(url, res);
        if (cross && noCors) return { status: 0, url: '', headers: {}, body: '', opaque: true };
        if (cross && !cors(res)) return { blocked: true };
        const flat: Record<string, string> = {};
        for (const k of Object.keys(res.headers)) {
          const key = k.toLowerCase();
          if (key !== 'set-cookie') flat[key] = header(res, key);
        }
        return { status: res.status, url: url.href, headers: flat, body: res.body };
      }
      case 'socket': {
        const url = abs(String(arg.url).replace(/^ws/, 'http'));
        if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) return null;
        if (win.csp.connect && !sourceAllows(win.csp.connect, url, win.url)) return null;
        const opening = arg.id === undefined;
        // A handshake carries cookies and Origin but is not subject to CORS.
        const sub = subrequest(url);
        const headers: Record<string, string> = { ...sub.headers, origin: originHeader };
        if (opening) headers.upgrade = 'websocket';
        else headers['x-socket-id'] = String(arg.id);
        const res = transmit(
          opening ? 'GET' : 'POST',
          url,
          headers,
          opening ? '' : String(arg.data).slice(0, 4000),
          opening ? cookiesFor(url, sub.sameSite, false) : {},
        );
        if (res.status !== 200) return null;
        try {
          return JSON.parse(res.body) as unknown;
        } catch {
          return null;
        }
      }
      case 'navigate': {
        const url = abs(arg.url);
        if (url)
          win.pending = { url: url.href, method: 'GET', body: '', headers: {}, from: win.url };
        return null;
      }
      case 'navigateTop': {
        const url = abs(arg.url);
        if (sandboxed('allow-top-navigation')) {
          result.log.push({
            method: 'NAV',
            url: url?.href ?? '',
            status: 0,
            note: 'top navigation blocked by sandbox',
          });
          return null;
        }
        if (url)
          topOf(win).pending = {
            url: url.href,
            method: 'GET',
            body: '',
            headers: {},
            from: win.url,
          };
        return null;
      }
      case 'submit': {
        if (sandboxed('allow-forms')) return null;
        const url = abs(arg.action);
        if (!url) return null;
        const fields = arg.fields as [string, string][];
        const method = arg.method === 'POST' ? 'POST' : 'GET';
        const enctype = String(arg.enctype).toLowerCase();
        const headers: Record<string, string> = {};
        let body = '';
        if (method === 'GET') url.search = new URLSearchParams(fields).toString();
        else if (enctype === 'text/plain') {
          headers['content-type'] = 'text/plain';
          body = fields.map(([k, v]) => `${k}=${v}`).join('\r\n');
        } else {
          headers['content-type'] = 'application/x-www-form-urlencoded';
          body = new URLSearchParams(fields).toString();
        }
        const targetName = String(arg.target);
        const target =
          targetName === '_blank'
            ? newWindow(win.url, null, win)
            : targetName === '_top'
              ? topOf(win)
              : win;
        target.pending = { url: url.href, method, body, headers, from: win.url };
        return null;
      }
      case 'open': {
        if (windows.length >= LIMITS.windows) return -1;
        const url = abs(arg.url);
        const opened = newWindow(win.url, null, win);
        if (url)
          opened.pending = { url: url.href, method: 'GET', body: '', headers: {}, from: win.url };
        return opened.id;
      }
      case 'frame': {
        if (windows.length >= LIMITS.windows) return -1;
        let depth = 0;
        for (let w: Win | null = win; w; w = w.parent) depth++;
        if (depth > 3) return -1;
        const child = newWindow(win.url, win, null);
        child.sandbox = arg.sandbox === null ? win.sandbox : String(arg.sandbox).split(/\s+/);
        child.style = arg.style === null ? null : String(arg.style);
        child.referrerPolicy = win.referrerPolicy;
        win.frames.push(child);
        if (arg.srcdoc !== null) {
          child.dom = toJson(parse(String(arg.srcdoc)) as unknown as Node5);
          child.csp = win.csp;
          boot(child, '');
        } else {
          const url = abs(arg.src);
          if (url)
            child.pending = { url: url.href, method: 'GET', body: '', headers: {}, from: win.url };
        }
        return child.id;
      }
      case 'frameStyle': {
        const child = windows[Number(arg.frame)];
        if (child && child.parent === win) child.style = String(arg.style);
        return null;
      }
      case 'post': {
        const target =
          arg.to === 'parent'
            ? win.parent
            : arg.to === 'top'
              ? topOf(win)
              : arg.to === 'opener'
                ? win.opener
                : windows[Number(arg.frame ?? arg.window)];
        if (!target) return null;
        const want = String(arg.target) === '/' ? win.origin : String(arg.target);
        (target.messages as (Win['messages'][number] & { want?: string })[]).push({
          data: JSON.stringify(arg.data ?? null),
          origin: originHeader,
          want,
        } as never);
        return null;
      }
      default:
        return null;
    }
  };

  const boot = (win: Win, referrer: string) => {
    if (
      win.sandbox &&
      !win.sandbox.includes('allow-scripts') &&
      !win.sandbox.includes('allow-forms')
    )
      return;
    const vm = quickjs.newContext();
    vm.runtime.setMemoryLimit(24 * 1024 * 1024);
    vm.runtime.setMaxStackSize(512 * 1024);
    win.vm = vm;
    const hostFn = vm.newFunction('__host', (opHandle, argHandle) => {
      const op = vm.getString(opHandle);
      const arg = JSON.parse(vm.getString(argHandle) || 'null') as Record<string, unknown>;
      const out = bridge(win, op, arg ?? {}, referrer);
      return out === undefined ? vm.undefined : vm.newString(JSON.stringify(out));
    });
    vm.setProp(vm.global, '__host', hostFn);
    hostFn.dispose();
    run(win, DOM_PRELUDE);
    run(win, '__boot()');
  };

  const settle = () => {
    for (let round = 0; round < LIMITS.ticks; round++) {
      if (Date.now() - started > 8000) return;
      let busy = false;
      for (const win of [...windows]) {
        if (win.dead) continue;
        if (win.pending && navigations < LIMITS.navigations + LIMITS.windows) {
          const p = win.pending;
          win.pending = null;
          load(win, p.url, { method: p.method, body: p.body, headers: p.headers, from: p.from });
          if (win.parent) run(win.parent, `__frameLoaded(${win.id})`);
          busy = true;
        }
        const queue = win.messages as (Win['messages'][number] & { want?: string })[];
        win.messages = [];
        for (const msg of queue) {
          if (msg.want !== '*' && msg.want !== win.origin) continue;
          run(win, `__deliver(${JSON.stringify(msg.data)}, ${JSON.stringify(msg.origin)})`);
          busy = true;
        }
        if (win.vm) run(win, '__tick()');
      }
      if (!busy && round > 2) return;
    }
  };

  const topWindow = newWindow(new URL(opts.url), null, null);
  try {
    load(topWindow, opts.url);
    settle();
    for (const point of opts.clicks ?? []) {
      click(topWindow, point.x, point.y);
      settle();
    }
  } finally {
    for (const w of windows) dispose(w);
  }
  return result;

  /** Hit-test a viewport point: an iframe layered at that point receives the click. */
  function click(win: Win, x: number, y: number): void {
    for (const frame of win.frames) {
      const box = boxOf(frame.style);
      if (!box || box.pointerEvents === 'none') continue;
      if (x < box.left || x > box.left + box.width || y < box.top || y > box.top + box.height)
        continue;
      if (box.zIndex < 1) continue;
      if (box.opacity > 0.15) {
        result.log.push({
          method: 'CLICK',
          url: win.url.href,
          status: 0,
          note: 'victim saw the framed page and did not click',
        });
        return;
      }
      click(frame, x - box.left, y - box.top);
      return;
    }
    if (!win.dom || !win.vm) return;
    const path = hit(win.dom, x, y);
    result.log.push({
      method: 'CLICK',
      url: win.url.href,
      status: 0,
      note: path ? `clicked at ${x},${y}` : `nothing clickable at ${x},${y}`,
    });
    if (path) run(win, `__click(${JSON.stringify(path)})`);
  }
}

export function boxOf(style: string | null) {
  if (!style) return null;
  const map = new Map(
    style.split(';').map((d) => {
      const [k = '', v = ''] = d.split(':');
      return [k.trim().toLowerCase(), v.trim().toLowerCase()];
    }),
  );
  const px = (k: string, d: number) => {
    const n = parseFloat(map.get(k) ?? '');
    return Number.isFinite(n) ? n : d;
  };
  return {
    left: px('left', 0),
    top: px('top', 0),
    width: px('width', 300),
    height: px('height', 150),
    opacity: px('opacity', 1),
    zIndex: px('z-index', map.get('position') ? 1 : 0),
    pointerEvents: map.get('pointer-events') ?? '',
  };
}

/** Path (child element indexes) to the absolutely positioned button or link under a point. */
function hit(root: Json, x: number, y: number): number[] | null {
  let found: number[] | null = null;
  const walk = (node: Json, path: number[]) => {
    const elements = (node.c ?? []).filter((c) => c.n);
    elements.forEach((child, i) => {
      const here = [...path, i];
      if (/^(button|a|input)$/.test(child.n!)) {
        const box = boxOf(child.a?.style ?? null);
        if (
          box &&
          x >= box.left &&
          x <= box.left + box.width &&
          y >= box.top &&
          y <= box.top + box.height
        )
          found = here;
      }
      walk(child, here);
    });
  };
  walk(root, []);
  return found;
}
