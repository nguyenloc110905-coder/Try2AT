/**
 * Echo: the out-of-band listener for blind labs. Every learner gets their own address under
 * `.echo.example`; simulated servers report what they "send" there. Nothing leaves the process.
 */
import type { ShellWorld } from './shell.ts';

export interface Ping {
  kind: 'dns' | 'http';
  /** Full host name that was looked up or contacted. */
  host: string;
  /** For HTTP: request line, headers and body. Empty for a name lookup. */
  detail: string;
  at: number;
}

const LIMIT = 50;

export class Echo {
  readonly pings: Ping[] = [];

  constructor(readonly address: string) {}

  /** Is this host the learner's address (or any name under it)? */
  owns(host: string): boolean {
    const h = host.toLowerCase();
    return h === this.address || h.endsWith('.' + this.address);
  }

  lookup(host: string): boolean {
    if (!this.owns(host)) return false;
    this.pings.push({ kind: 'dns', host: host.slice(0, 253), detail: '', at: Date.now() });
    this.pings.splice(0, this.pings.length - LIMIT);
    return true;
  }

  /** A request implies a lookup first, then the request itself. */
  request(
    url: string,
    opts: { method?: string; headers?: Record<string, string>; body?: string } = {},
  ): boolean {
    let target: URL;
    try {
      target = new URL(/^[a-z]+:\/\//i.test(url) ? url : 'http://' + url);
    } catch {
      return false;
    }
    if (!this.lookup(target.hostname)) return false;
    const head = Object.entries({ Host: target.host, ...(opts.headers ?? {}) })
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n');
    const detail = `${opts.method ?? 'GET'} ${target.pathname}${target.search} HTTP/1.1\n${head}${
      opts.body ? '\n\n' + opts.body : ''
    }`;
    this.pings.push({
      kind: 'http',
      host: target.hostname,
      detail: detail.slice(0, 2000),
      at: Date.now(),
    });
    this.pings.splice(0, this.pings.length - LIMIT);
    return true;
  }
}

/** curl, wget, nslookup and friends for the simulated shell. They can only reach Echo. */
export function netCommands(echo: Echo): NonNullable<ShellWorld['commands']> {
  const fail = (name: string, host: string) => ({
    out: `${name}: could not resolve host: ${host}\n`,
    code: 6,
  });
  const target = (args: string[]) => args.filter((a) => !a.startsWith('-')).at(-1) ?? '';
  const resolve = (name: string) => (args: string[]) => {
    const host = target(args);
    return echo.lookup(host)
      ? { out: `${host} has address 192.0.2.1\n`, code: 0 }
      : fail(name, host);
  };
  const fetcher = (name: string) => (args: string[]) => {
    let method: string | undefined;
    let body: string | undefined;
    const headers: Record<string, string> = {};
    const rest: string[] = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!;
      if (a === '-X') method = args[++i];
      else if (a === '-d' || a === '--data') body = args[++i];
      else if (a === '-H') {
        const line = args[++i] ?? '';
        const at = line.indexOf(':');
        if (at > 0) headers[line.slice(0, at)] = line.slice(at + 1).trim();
      } else if (!a.startsWith('-')) rest.push(a);
    }
    const url = rest.at(-1) ?? '';
    return echo.request(url, { method: method ?? (body ? 'POST' : 'GET'), headers, body })
      ? { out: '', code: 0 }
      : fail(name, url);
  };
  return {
    curl: fetcher('curl'),
    wget: fetcher('wget'),
    nslookup: resolve('nslookup'),
    dig: resolve('dig'),
    host: resolve('host'),
    ping: resolve('ping'),
  };
}
