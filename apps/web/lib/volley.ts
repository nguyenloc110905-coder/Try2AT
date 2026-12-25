// Volley: fire many variations of one request at the learner's own lab.
// Pure logic only (positions, attack modes, payload sources, processing) so it can be unit tested.

export const OPEN = '⟦';
export const CLOSE = '⟧';
export const MAX_VOLLEY = 1000;
export const MAX_CONCURRENCY = 10;

export type VolleyMode = 'sweep' | 'clone' | 'lockstep' | 'matrix';

export const VOLLEY_MODES: Array<{ id: VolleyMode; name: string; help: string }> = [
  {
    id: 'sweep',
    name: 'Sweep',
    help: 'One marked spot at a time; the others keep their original text.',
  },
  { id: 'clone', name: 'Clone', help: 'The same payload goes into every marked spot together.' },
  {
    id: 'lockstep',
    name: 'Lockstep',
    help: 'One list per spot, read side by side: 1st with 1st, 2nd with 2nd.',
  },
  { id: 'matrix', name: 'Matrix', help: 'One list per spot, every combination.' },
];

export interface Template {
  /** Literal text around the marked spots: always bases.length + 1 entries. */
  parts: string[];
  bases: string[];
}

export function parseTemplate(text: string): Template | { error: string } {
  const parts: string[] = [];
  const bases: string[] = [];
  let at = 0;
  for (;;) {
    const open = text.indexOf(OPEN, at);
    if (open < 0) break;
    const close = text.indexOf(CLOSE, open + 1);
    if (close < 0) return { error: `A spot opened with ${OPEN} is never closed with ${CLOSE}.` };
    const base = text.slice(open + 1, close);
    if (base.includes(OPEN)) return { error: 'Marked spots cannot be nested.' };
    parts.push(text.slice(at, open));
    bases.push(base);
    at = close + 1;
  }
  const rest = text.slice(at);
  if (rest.includes(CLOSE)) return { error: `Found ${CLOSE} without a matching ${OPEN}.` };
  parts.push(rest);
  return { parts, bases };
}

export function stripMarkers(text: string): string {
  return text.split(OPEN).join('').split(CLOSE).join('');
}

/** Only the request line needs protecting: a raw space or "&" would cut the value short. */
export function encodeForRequestLine(value: string): string {
  return value.replace(/[\s"#%&+<>?=;\\^`{|}]/g, (c) => encodeURIComponent(c));
}

export function render(t: Template, values: string[], encodeLine: boolean): string {
  let out = t.parts[0];
  for (let i = 0; i < t.bases.length; i++) {
    const inRequestLine = !out.includes('\n');
    const value = values[i];
    out +=
      (encodeLine && inRequestLine && value !== t.bases[i] ? encodeForRequestLine(value) : value) +
      t.parts[i + 1];
  }
  return out;
}

export function setsNeeded(mode: VolleyMode, positions: number): number {
  return mode === 'lockstep' || mode === 'matrix' ? Math.max(1, positions) : 1;
}

export function countShots(mode: VolleyMode, positions: number, sizes: number[]): number {
  if (positions === 0) return sizes[0] ?? 0;
  if (mode === 'sweep') return positions * (sizes[0] ?? 0);
  if (mode === 'clone') return sizes[0] ?? 0;
  const used = sizes.slice(0, positions);
  if (used.length < positions) return 0;
  if (mode === 'lockstep') return Math.min(...used);
  return used.reduce((a, b) => a * b, 1);
}

export interface Shot {
  /** What goes into each marked spot. */
  values: string[];
  /** Short text for the result table. */
  label: string;
}

/** Plan at most `limit` shots. With no marked spot the request is simply repeated. */
export function planShots(
  mode: VolleyMode,
  bases: string[],
  sets: string[][],
  limit = MAX_VOLLEY,
): Shot[] {
  const shots: Shot[] = [];
  const n = bases.length;
  const push = (values: string[], label: string) => {
    if (shots.length < limit) shots.push({ values, label });
  };
  const first = sets[0] ?? [];
  if (n === 0) {
    for (const p of first) push([], p);
  } else if (mode === 'sweep') {
    for (let pos = 0; pos < n; pos++) {
      for (const p of first) {
        push(
          bases.map((b, i) => (i === pos ? p : b)),
          n > 1 ? `#${pos + 1} ${p}` : p,
        );
      }
    }
  } else if (mode === 'clone') {
    for (const p of first)
      push(
        bases.map(() => p),
        p,
      );
  } else if (mode === 'lockstep') {
    const len = countShots(
      mode,
      n,
      sets.map((s) => s.length),
    );
    for (let i = 0; i < len && shots.length < limit; i++) {
      const values = bases.map((_, pos) => sets[pos][i]);
      push(values, values.join(' | '));
    }
  } else {
    if (sets.length < n || sets.slice(0, n).some((s) => s.length === 0)) return shots;
    const index = new Array<number>(n).fill(0);
    while (shots.length < limit) {
      const values = index.map((i, pos) => sets[pos][i]);
      push(values, values.join(' | '));
      // Odometer: the last spot moves fastest.
      let pos = n - 1;
      while (pos >= 0 && ++index[pos] === sets[pos].length) index[pos--] = 0;
      if (pos < 0) break;
    }
  }
  return shots;
}

export type PayloadSource =
  | { kind: 'list'; text: string }
  | { kind: 'numbers'; from: number; to: number; step: number; pad: number }
  | { kind: 'letters'; alphabet: string; min: number; max: number }
  | { kind: 'variants'; word: string }
  | { kind: 'blank'; count: number }
  | { kind: 'preset'; name: string };

// Our own short practice lists. The simulated labs never need more than these.
export const PRESETS: Record<string, { label: string; values: string[] }> = {
  users: {
    label: 'Common account names',
    values: (
      'admin administrator root support helpdesk manager staff test guest demo info sales ' +
      'ops dev webmaster auditor finance hr billing service backup alice bob carol carlos dave erin frank wiener'
    ).split(' '),
  },
  passwords: {
    label: 'Common weak passwords',
    values: (
      '123456 password 123456789 qwerty 12345678 111111 123123 abc123 password1 iloveyou ' +
      'admin welcome monkey dragon letmein sunshine princess football qwerty123 passw0rd ' +
      'trustno1 master hello freedom shadow superman michael jordan hunter2 changeme summer2025 winter2025'
    ).split(' '),
  },
  pins: {
    label: 'Favourite 4-digit codes',
    values: (
      '1234 1111 0000 1212 7777 1004 2000 4444 2222 6969 9999 3333 5555 6666 1122 1313 ' +
      '8888 4321 2001 1010 2580 1357 2468'
    ).split(' '),
  },
  paths: {
    label: 'Likely hidden paths',
    values: (
      'admin administrator login logout dashboard console debug status health metrics api api/v1 ' +
      'api/v2 docs openapi.json swagger.json graphql robots.txt sitemap.xml .env .git/HEAD ' +
      'backup backup.zip config config.json server-status internal private test dev old'
    ).split(' '),
  },
  params: {
    label: 'Likely parameter names',
    values: (
      'id user userId uid account accountId role admin isAdmin debug test url next redirect ' +
      'returnUrl callback file path page q search sort order filter format type action cmd ' +
      'token key lang template view include host port price amount status'
    ).split(' '),
  },
  headers: {
    label: 'Likely hidden headers',
    values: (
      'X-Forwarded-Host X-Forwarded-For X-Forwarded-Proto X-Forwarded-Scheme X-Original-URL ' +
      'X-Rewrite-URL X-Host X-Real-IP X-Original-Host Forwarded Origin Referer X-HTTP-Method-Override ' +
      'X-Custom-IP-Authorization X-Debug X-Api-Version'
    ).split(' '),
  },
  probes: {
    label: 'Injection probes',
    values: [
      "'",
      '"',
      "' OR '1'='1",
      "' OR 1=1--",
      "' AND '1'='2",
      '<b>x</b>',
      '"><svg onload=alert(1)>',
      '{{7*7}}',
      '${7*7}',
      '<%= 7*7 %>',
      '../../../../etc/passwd',
      '..%2f..%2fetc%2fpasswd',
      '; id',
      '| id',
      '$(id)',
      '*)(uid=*',
      '{"$ne":null}',
    ],
  },
};

const LOOKALIKE: Record<string, string> = { a: '@', e: '3', i: '1', o: '0', s: '$', t: '7' };

function wordVariants(word: string): string[] {
  const cap = word.charAt(0).toUpperCase() + word.slice(1);
  const bases = [
    word,
    word.toLowerCase(),
    word.toUpperCase(),
    cap,
    word.replace(/[aeiost]/gi, (c) => LOOKALIKE[c.toLowerCase()] ?? c),
  ];
  const tails = ['', '1', '123', '!', '2024', '2025', '2026'];
  const out = new Set<string>();
  for (const b of bases) for (const tail of tails) out.add(b + tail);
  return [...out];
}

/** Turn a source into payloads, never producing more than MAX_VOLLEY of them. */
export function buildPayloads(source: PayloadSource): string[] {
  switch (source.kind) {
    case 'list':
      return source.text
        .split(/\r?\n/)
        .filter((l) => l !== '')
        .slice(0, MAX_VOLLEY);
    case 'numbers': {
      const { from, to, pad } = source;
      if (![from, to, source.step].every(Number.isFinite)) return [];
      const step = Math.abs(source.step) || 1;
      const dir = to >= from ? 1 : -1;
      const count = Math.min(MAX_VOLLEY, Math.floor(Math.abs(to - from) / step) + 1);
      return Array.from({ length: count }, (_, i) =>
        String(from + dir * i * step).padStart(pad > 0 ? Math.min(pad, 20) : 0, '0'),
      );
    }
    case 'letters': {
      const chars = [...new Set(source.alphabet)];
      const min = Math.max(1, Math.floor(source.min) || 1);
      const max = Math.min(8, Math.floor(source.max) || min);
      const out: string[] = [];
      if (chars.length === 0) return out;
      for (let len = min; len <= max && out.length < MAX_VOLLEY; len++) {
        const index = new Array<number>(len).fill(0);
        while (out.length < MAX_VOLLEY) {
          out.push(index.map((i) => chars[i]).join(''));
          let pos = len - 1;
          while (pos >= 0 && ++index[pos] === chars.length) index[pos--] = 0;
          if (pos < 0) break;
        }
      }
      return out;
    }
    case 'variants':
      return source.word ? wordVariants(source.word) : [];
    case 'blank':
      return new Array<string>(
        Math.max(0, Math.min(MAX_VOLLEY, Math.floor(source.count) || 0)),
      ).fill('');
    case 'preset':
      return PRESETS[source.name]?.values ?? [];
  }
}

export type ProcessorKind =
  | 'prefix'
  | 'suffix'
  | 'replace'
  | 'slice'
  | 'upper'
  | 'lower'
  | 'reverse'
  | 'url'
  | 'urlall'
  | 'base64'
  | 'unbase64'
  | 'hex'
  | 'sha1'
  | 'sha256'
  | 'sha512'
  | 'skip';

export interface Processor {
  kind: ProcessorKind;
  /** prefix/suffix text, regex for replace and skip, "start,length" for slice. */
  a: string;
  /** Replacement text. */
  b: string;
}

export const PROCESSOR_LABELS: Record<ProcessorKind, string> = {
  prefix: 'Add in front',
  suffix: 'Add at the end',
  replace: 'Replace (regex)',
  slice: 'Cut piece (start,length)',
  upper: 'Upper case',
  lower: 'Lower case',
  reverse: 'Reverse',
  url: 'URL encode',
  urlall: 'URL encode every byte',
  base64: 'Base64 encode',
  unbase64: 'Base64 decode',
  hex: 'Hex encode',
  sha1: 'SHA-1 hash',
  sha256: 'SHA-256 hash',
  sha512: 'SHA-512 hash',
  skip: 'Skip if it matches (regex)',
};

const bytes = (s: string) => new TextEncoder().encode(s);
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** Run the processing steps in order. null means "drop this payload". */
export async function processPayload(value: string, steps: Processor[]): Promise<string | null> {
  let v = value;
  for (const { kind, a, b } of steps) {
    if (kind === 'prefix') v = a + v;
    else if (kind === 'suffix') v = v + a;
    else if (kind === 'replace') v = a ? v.replace(new RegExp(a, 'g'), b) : v;
    else if (kind === 'slice') {
      const [start, length] = a.split(',').map((x) => Number(x.trim()));
      v = v.slice(start || 0, length ? (start || 0) + length : undefined);
    } else if (kind === 'upper') v = v.toUpperCase();
    else if (kind === 'lower') v = v.toLowerCase();
    else if (kind === 'reverse') v = [...v].reverse().join('');
    else if (kind === 'url') v = encodeURIComponent(v);
    else if (kind === 'urlall')
      v = Array.from(bytes(v), (x) => '%' + x.toString(16).padStart(2, '0')).join('');
    else if (kind === 'base64') v = btoa(String.fromCharCode(...bytes(v)));
    else if (kind === 'unbase64') {
      try {
        v = new TextDecoder().decode(Uint8Array.from(atob(v), (c) => c.charCodeAt(0)));
      } catch {
        return null;
      }
    } else if (kind === 'hex') v = toHex(bytes(v));
    else if (kind === 'sha1' || kind === 'sha256' || kind === 'sha512') {
      const alg = { sha1: 'SHA-1', sha256: 'SHA-256', sha512: 'SHA-512' }[kind];
      v = toHex(new Uint8Array(await crypto.subtle.digest(alg, bytes(v))));
    } else if (kind === 'skip' && a && new RegExp(a).test(v)) return null;
  }
  return v;
}

/** First capture group of `pattern` in `text` (the whole match when it has no group). */
export function extract(text: string, pattern: string): string {
  if (!pattern) return '';
  try {
    const m = new RegExp(pattern, 'i').exec(text);
    return m ? (m[1] ?? m[0]).slice(0, 200) : '';
  } catch {
    return '';
  }
}

export function countMatches(text: string, needle: string): number {
  if (!needle) return 0;
  return text.toLowerCase().split(needle.toLowerCase()).length - 1;
}

/** Fill {{name}} placeholders captured by the prepare request. */
export function fillVariables(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (whole, name: string) => vars[name] ?? whole);
}
