/**
 * Byte-level HTTP for request smuggling and Host header labs. Nothing touches a real socket:
 * the learner types a request and the lab parses it with whatever rules its two tiers use.
 */
import type { Router } from 'express';
import type { LabContext } from '../context.ts';
import { consolePage } from './console.ts';

export interface RawRequest {
  method: string;
  target: string;
  version: string;
  /** Header lines exactly as written: the name keeps odd spacing so tiers can disagree. */
  headers: [string, string][];
  body: string;
  /** Exact bytes taken from the buffer. */
  raw: string;
}

export type Framing = { chunked: true } | { length: number };

export const headerValues = (headers: [string, string][], name: string) =>
  headers.filter(([n]) => n.toLowerCase() === name).map(([, v]) => v.trim());
export const headerValue = (headers: [string, string][], name: string) =>
  headerValues(headers, name)[0] ?? '';

/**
 * Take one request from the front of `buffer`. Returns null while the bytes are incomplete.
 * `framing` is the tier's own rule for where the body ends.
 */
export function takeRequest(
  buffer: string,
  framing: (headers: [string, string][]) => Framing,
): { request: RawRequest; rest: string } | null {
  const headEnd = buffer.indexOf('\r\n\r\n');
  if (headEnd < 0) return null;
  const [line = '', ...headerLines] = buffer.slice(0, headEnd).split('\r\n');
  const start = /^([A-Z]+) (\S+) (HTTP\/\d(?:\.\d)?)$/.exec(line);
  if (!start) return null;
  const headers = headerLines.flatMap((h): [string, string][] => {
    const i = h.indexOf(':');
    return i < 1 ? [] : [[h.slice(0, i), h.slice(i + 1).replace(/^ /, '')]];
  });
  let at = headEnd + 4;
  let body = '';
  const rule = framing(headers);
  if ('chunked' in rule) {
    for (;;) {
      const eol = buffer.indexOf('\r\n', at);
      if (eol < 0) return null;
      const size = parseInt(buffer.slice(at, eol), 16);
      if (!/^[0-9a-fA-F]+/.test(buffer.slice(at, eol)) || !(size >= 0)) return null;
      at = eol + 2;
      if (size === 0) {
        if (!buffer.startsWith('\r\n', at)) return null;
        at += 2;
        break;
      }
      if (buffer.length < at + size + 2) return null;
      body += buffer.slice(at, at + size);
      at += size + 2;
    }
  } else {
    if (buffer.length < at + rule.length) return null;
    body = buffer.slice(at, at + rule.length);
    at += rule.length;
  }
  return {
    request: {
      method: start[1]!,
      target: start[2]!,
      version: start[3]!,
      headers,
      body,
      raw: buffer.slice(0, at),
    },
    rest: buffer.slice(at),
  };
}

export const contentLength = (value: string | undefined) =>
  /^\d{1,6}$/.test(value ?? '') ? Number(value) : 0;

export function rawResponse(
  status: number,
  body: string,
  headers: Record<string, string> = {},
): string {
  const reason: Record<number, string> = {
    200: 'OK',
    201: 'Created',
    302: 'Found',
    400: 'Bad Request',
    401: 'Unauthorized',
    403: 'Forbidden',
    404: 'Not Found',
    504: 'Gateway Timeout',
  };
  const all = {
    'Content-Type': 'text/plain',
    ...headers,
    'Content-Length': String(Buffer.byteLength(body)),
  };
  return `HTTP/1.1 ${status} ${reason[status] ?? ''}\r\n${Object.entries(all)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\r\n')}\r\n\r\n${body}`;
}

export interface RawExample {
  label: string;
  request: string;
}

/** UI for typing a request by hand: GET <base>/http posts to the lab's POST /api/raw. */
export function rawConsole(
  router: Router,
  ctx: LabContext,
  opts: { title: string; intro: string; topic: string; examples: RawExample[] },
) {
  return consolePage(router, ctx, {
    ...opts,
    path: '/http',
    navLabel: 'Raw HTTP',
    data: opts.examples,
    html: `
      <div class="panel">
        <div id="rw-examples" style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.6rem"></div>
        <div class="form-row"><label for="rw-req">Request (each line break is sent as CRLF, 2 bytes)</label>
          <textarea id="rw-req" rows="16" spellcheck="false" style="width:100%;font-family:monospace;white-space:pre"></textarea></div>
        <p id="rw-count" style="color:var(--muted);margin:0 0 0.6rem">Select text to count its bytes.</p>
        <button type="button" class="btn" id="rw-send">Send</button>
        <pre id="rw-out" style="white-space:pre-wrap;word-break:break-word;margin-top:0.8rem"></pre>
      </div>`,
    script: `
          var bytes = function (t) { return new TextEncoder().encode(t.replace(/\\r?\\n/g, '\\r\\n')).length; };
          var area = $('rw-req');
          cfg.forEach(function (e) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'btn btn-secondary';
            b.textContent = e.label;
            b.onclick = function () { area.value = e.request; };
            $('rw-examples').appendChild(b);
          });
          if (cfg[0]) area.value = cfg[0].request;
          ['select', 'keyup', 'mouseup'].forEach(function (type) {
            area.addEventListener(type, function () {
              var picked = area.value.slice(area.selectionStart, area.selectionEnd);
              $('rw-count').textContent = picked ? 'Selection: ' + bytes(picked) + ' bytes' : 'Select text to count its bytes.';
            });
          });
          $('rw-send').onclick = function () {
            fetch(base + '/api/raw', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ request: area.value }) })
              .then(function (r) { return r.json(); })
              .then(function (j) { $('rw-out').textContent = j.response || j.error || JSON.stringify(j); })
              .catch(function (e) { $('rw-out').textContent = String(e); });
          };`,
  });
}

/** The textarea and the verifiers may send bare LF line breaks. */
export const toWire = (text: string) => text.slice(0, 6000).replace(/\r?\n/g, '\r\n');
