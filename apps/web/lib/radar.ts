// Radar: quick checks over captured traffic, and a small active sweep of one request.

export interface Finding {
  title: string;
  where: string;
  evidence: string;
}

export interface Seen {
  path: string;
  rawRequest: string;
  headers: Record<string, string>;
  body: string;
}

const clip = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 120);
const SQL_ERROR =
  /(sql syntax|sqlite_error|sqlstate|unterminated (quoted )?string|ORA-\d{5}|unrecognized token|near ".{0,20}": syntax)/i;

/** What the answers already give away, without sending anything. */
export function lookOver(list: Seen[]): Finding[] {
  const found = new Map<string, Finding>();
  const add = (title: string, where: string, evidence: string) =>
    found.set(`${title}|${where}`, { title, where, evidence: clip(evidence) });
  for (const s of list) {
    const where = s.path.split('?')[0];
    const header = (name: string) =>
      Object.entries(s.headers).find(([k]) => k.toLowerCase() === name)?.[1] ?? '';
    const cookie = header('set-cookie');
    if (cookie && !/httponly/i.test(cookie)) add('Cookie readable by scripts', where, cookie);
    if (cookie && !/samesite=(lax|strict)/i.test(cookie))
      add('Cookie sent on cross-site requests', where, cookie);
    const acao = header('access-control-allow-origin');
    if (acao && /true/i.test(header('access-control-allow-credentials')))
      add('Another origin may read with cookies', where, `Allow-Origin: ${acao}`);
    const comment = s.body
      .match(/<!--[\s\S]{0,300}?-->/g)
      ?.find((c) => /todo|fixme|password|secret|key|token|debug|admin|\/api\//i.test(c));
    if (comment) add('Telling comment in the page', where, comment);
    const error = s.body.match(SQL_ERROR) ?? s.body.match(/\n\s+at .+\(.+:\d+:\d+\)/);
    if (error) add('Error details leak', where, error[0]);
    const jwt = `${s.rawRequest}\n${cookie}\n${s.body}`.match(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]*/);
    if (jwt) add('JSON Web Token in use', where, jwt[0]);
    for (const [name, value] of new URLSearchParams(s.path.split(/\?(.*)/s)[1] ?? ''))
      if (value.length > 3 && /html/i.test(header('content-type')) && s.body.includes(value))
        add('Input comes back in the page', `${where} (${name})`, value);
  }
  return [...found.values()];
}

interface Probe {
  title: string;
  payload: string;
  hit: (body: string) => RegExpMatchArray | null;
}

const PROBES: Probe[] = [
  { title: 'Markup is reflected unescaped', payload: 't2z<i>"\'', hit: (b) => b.match(/t2z<i>"'/) },
  { title: 'Looks like SQL injection', payload: "'", hit: (b) => b.match(SQL_ERROR) },
  { title: 'Template expression is evaluated', payload: 't2{{7*7}}', hit: (b) => b.match(/t249/) },
  { title: 'Command is executed', payload: ';echo t2$((6*7))', hit: (b) => b.match(/t242(?!\()/) },
  {
    title: 'Files outside the folder can be read',
    payload: '../../../../etc/passwd',
    hit: (b) => b.match(/root:.?:0:0:/),
  },
];

export interface Shot {
  where: string;
  probe: Probe;
  raw: string;
}

/** One request per probe and per input: query fields, form fields and top-level JSON strings. */
export function planSweep(rawRequest: string, maxInputs = 6): Shot[] {
  const text = rawRequest.replace(/\r\n/g, '\n');
  const gap = text.indexOf('\n\n');
  const head = gap < 0 ? text.trimEnd() : text.slice(0, gap);
  const body = gap < 0 ? '' : text.slice(gap + 2).trim();
  const [first, ...headers] = head.split('\n');
  const [method, path = '/'] = first.trim().split(/\s+/);
  const [route, query = ''] = path.split(/\?(.*)/s);
  const build = (q: string, b: string) =>
    [`${method} ${route}${q ? '?' + q : ''} HTTP/1.1`, ...headers].join('\n') + `\n\n${b}`;

  const inputs: { name: string; make: (payload: string) => string }[] = [];
  const form = (source: string, place: (changed: string) => string) => {
    const fields = new URLSearchParams(source);
    for (const name of new Set(fields.keys()))
      inputs.push({
        name,
        make: (p) => {
          const next = new URLSearchParams(source);
          next.set(name, (next.get(name) ?? '') + p);
          return place(String(next));
        },
      });
  };
  form(query, (q) => build(q, body));
  if (body.startsWith('{')) {
    try {
      const json = JSON.parse(body) as Record<string, unknown>;
      for (const [name, value] of Object.entries(json))
        if (typeof value === 'string')
          inputs.push({
            name,
            make: (p) => build(query, JSON.stringify({ ...json, [name]: value + p })),
          });
    } catch {
      /* not JSON: only the query is swept */
    }
  } else if (body) form(body, (b) => build(query, b));

  return inputs
    .slice(0, maxInputs)
    .flatMap((i) => PROBES.map((probe) => ({ where: i.name, probe, raw: i.make(probe.payload) })));
}
