/**
 * Request/response stand-in for a WebSocket: a connection is opened once (that is the handshake)
 * and then exchanges JSON frames. State lives with the tenant, so Reset Lab drops connections.
 */
import type { Router } from 'express';
import type { LabContext } from '../context.ts';
import { consolePage } from './console.ts';
import { isObject, str, type Body, type Call, type LabKit } from './lab.ts';

export interface SocketDef<S> {
  title: string;
  intro: string;
  topic: string;
  /** Handshake. Return null to refuse it. */
  open: (c: Call) => { session: S; hello: unknown[] } | null;
  message: (c: Call, session: S, frame: Body) => unknown[];
  examples: { label: string; frame: unknown }[];
}

export function socketLab<S>(k: LabKit, router: Router, ctx: LabContext, def: SocketDef<S>) {
  const connections = k.store(() => new Map<string, S>());
  let counter = 0;
  k.post('/socket/open', (c) => {
    const opened = def.open(c);
    if (!opened) return c.res.status(403).json({ error: 'Handshake refused.' });
    const map = connections(c);
    if (map.size >= 20) map.delete(map.keys().next().value!);
    const id = c.secret('socket-' + ++counter, 16);
    map.set(id, opened.session);
    c.res.json({ id, frames: opened.hello });
  });
  k.post('/socket/send', (c) => {
    const session = connections(c).get(str(c.body.id));
    if (!session) return c.res.status(404).json({ error: 'Connection closed. Open a new one.' });
    c.res.json({ frames: def.message(c, session, isObject(c.body.frame) ? c.body.frame : {}) });
  });
  return consolePage(router, ctx, {
    path: '/socket',
    navLabel: 'WebSocket',
    title: def.title,
    intro: def.intro,
    topic: def.topic,
    data: def.examples,
    html: `
      <div class="panel">
        <button type="button" class="btn" id="so-open">Open connection</button>
        <span id="so-state" style="color:var(--muted);margin-left:0.6rem">closed</span>
        <div id="so-examples" style="display:flex;gap:0.5rem;flex-wrap:wrap;margin:0.8rem 0"></div>
        <div class="form-row"><label for="so-frame">Frame (JSON)</label><textarea id="so-frame" rows="5" style="width:100%;font-family:monospace"></textarea></div>
        <button type="button" class="btn" id="so-send">Send frame</button>
        <pre id="so-log" style="white-space:pre-wrap;word-break:break-word;margin-top:0.8rem"></pre>
      </div>`,
    script: `
          var id = null;
          var area = $('so-frame');
          var log = function (arrow, v) { $('so-log').textContent += arrow + ' ' + JSON.stringify(v) + '\\n'; };
          var call = function (path, body) {
            return fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json(); });
          };
          var receive = function (j) { if (j.error) log('!', j.error); (j.frames || []).forEach(function (f) { log('<', f); }); };
          cfg.forEach(function (e) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'btn btn-secondary';
            b.textContent = e.label;
            b.onclick = function () { area.value = JSON.stringify(e.frame); };
            $('so-examples').appendChild(b);
          });
          if (cfg[0]) area.value = JSON.stringify(cfg[0].frame);
          $('so-open').onclick = function () {
            call('/socket/open', {}).then(function (j) { id = j.id || null; $('so-state').textContent = id ? 'open' : 'closed'; receive(j); });
          };
          $('so-send').onclick = function () {
            var frame;
            try { frame = JSON.parse(area.value); } catch (e) { return log('!', 'Frame is not valid JSON'); }
            log('>', frame);
            call('/socket/send', { id: id, frame: frame }).then(receive);
          };`,
  });
}
