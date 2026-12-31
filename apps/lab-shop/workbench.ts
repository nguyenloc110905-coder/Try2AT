import type { Router } from 'express';
import type { LabContext, LabReq } from './context.ts';
import { escHtml } from './ui.ts';

export interface WorkbenchExample {
  label: string;
  method: string;
  path: string;
  headers?: Record<string, string>;
  body?: string;
  contentType?: string;
}

/** Shared request editor for API-centric labs: GET <base>/workbench. */
export function registerWorkbench(
  router: Router,
  ctx: LabContext,
  opts: { title: string; intro: string; topicLabel: string; examples: WorkbenchExample[] },
) {
  router.get('/workbench', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const data = JSON.stringify({
      base: ctx.basePath,
      examples: opts.examples,
      draftKey: `try2at:workbench:${JSON.stringify([s.tenant, ctx.spec.id])}`,
    }).replace(/</g, '\\u003c');
    const buttons = opts.examples
      .map(
        (e, i) =>
          '<button type="button" class="btn btn-secondary" data-ex="' +
          i +
          '">' +
          escHtml(e.label) +
          '</button>',
      )
      .join(' ');
    const body = `
      <div class="panel">
        <h2 style="margin:0 0 0.3rem">${escHtml(opts.title)}</h2>
        <p style="color:var(--muted)">${escHtml(opts.intro)}</p>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap">${buttons}</div>
      </div>
      <div class="panel">
        <form id="wb">
          <div class="form-row"><label for="wb-method">Method</label><input id="wb-method" /></div>
          <div class="form-row"><label for="wb-path">Path</label><input id="wb-path" /></div>
          <div class="form-row"><label for="wb-headers">Headers (one "Name: value" per line; Origin, Referer and Host are applied by the lab)</label>
            <textarea id="wb-headers" rows="3" style="width:100%;font-family:monospace"></textarea></div>
          <div class="form-row"><label for="wb-body">Body</label>
            <textarea id="wb-body" rows="8" style="width:100%;font-family:monospace"></textarea></div>
          <div class="form-row"><label for="wb-par">Copies to send in parallel ({{n}} is the copy number)</label><input id="wb-par" type="number" min="1" max="10" value="1" /></div>
          <div class="form-row"><label for="wb-to">Repeat with {{n}} counting from 0 up to (optional)</label><input id="wb-to" type="number" min="0" max="199" placeholder="for example 99; {{n}} may appear in path, headers or body" /></div>
          <div class="form-row"><label for="wb-pad">Zero-pad {{n}} to this many digits</label><input id="wb-pad" type="number" min="1" max="6" value="1" /></div>
          <button type="submit" class="btn" aria-controls="wb-out">Send request</button>
        </form>
        <h3 id="wb-response-heading">Response</h3>
        <p id="wb-status" role="status" aria-live="polite"></p>
        <pre id="wb-out" role="region" aria-labelledby="wb-response-heading" tabindex="0" style="white-space:pre-wrap;word-break:break-word;margin-top:0.8rem"></pre>
      </div>
      <details class="panel">
        <summary>Encoding and signing tools</summary>
        <div class="form-row"><label for="wt-in">Input</label><textarea id="wt-in" rows="4" style="width:100%;font-family:monospace"></textarea></div>
        <div class="form-row"><label for="wt-key">Second value (HMAC key, second hex string for XOR, or number of digits to search)</label><input id="wt-key" /></div>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
          <button type="button" class="btn btn-secondary" data-tool="b64e">Base64URL encode</button>
          <button type="button" class="btn btn-secondary" data-tool="b64d">Base64 decode</button>
          <button type="button" class="btn btn-secondary" data-tool="urle">URL encode</button>
          <button type="button" class="btn btn-secondary" data-tool="urld">URL decode</button>
          <button type="button" class="btn btn-secondary" data-tool="sha">SHA-256</button>
          <button type="button" class="btn btn-secondary" data-tool="hmac">HMAC-SHA256 (base64url)</button>
          <button type="button" class="btn btn-secondary" data-tool="hex">Text to hex</button>
          <button type="button" class="btn btn-secondary" data-tool="xor">XOR two hex strings</button>
          <button type="button" class="btn btn-secondary" data-tool="crack">Find digits matching a SHA-256</button>
        </div>
        <pre id="wt-out" style="white-space:pre-wrap;word-break:break-all;margin-top:0.8rem"></pre>
      </details>
      <script>
        (function () {
          var cfg = ${data};
          var $ = function (id) { return document.getElementById(id); };
          var draftFields = ['wb-method', 'wb-path', 'wb-headers', 'wb-body', 'wb-par', 'wb-to', 'wb-pad'];
          function saveDraft() {
            try {
              var draft = {};
              draftFields.forEach(function(id){ draft[id] = $(id).value; });
              sessionStorage.setItem(cfg.draftKey, JSON.stringify(draft));
            } catch (e) {}
          }
          function load(i) {
            var e = cfg.examples[i];
            if (!e) return;
            $('wb-method').value = e.method;
            $('wb-path').value = e.path;
            var h = Object.assign({}, e.headers || {});
            if (e.body) h['Content-Type'] = e.contentType || 'application/json';
            $('wb-headers').value = Object.keys(h).map(function (k) { return k + ': ' + h[k]; }).join('\\n');
            $('wb-body').value = e.body || '';
            $('wb-par').value = '1';
            $('wb-to').value = '';
            $('wb-pad').value = '1';
          }
          document.querySelectorAll('[data-ex]').forEach(function (b) {
            b.addEventListener('click', function () { load(Number(b.getAttribute('data-ex'))); saveDraft(); });
          });
          draftFields.forEach(function(id){ $(id).addEventListener('input', saveDraft); });
          function fill(text, n) { return n === null ? text : text.split('{{n}}').join(n); }
          function show(res, text) {
            try { text = JSON.stringify(JSON.parse(text), null, 2); } catch (e) {}
            var head = [];
            res.headers.forEach(function (v, k) {
              if (!/^(date|connection|keep-alive|content-length|etag|x-powered-by|cross-origin|strict-transport|x-request)/i.test(k)) head.push(k + ': ' + v);
            });
            return 'HTTP ' + res.status + '\\n' + head.join('\\n') + '\\n\\n' + text;
          }
          async function send(n) {
            var headers = {};
            fill($('wb-headers').value, n).split('\\n').forEach(function (line) {
              var i = line.indexOf(':');
              if (i < 1) return;
              var name = line.slice(0, i).trim();
              if (/^(origin|referer|host)$/i.test(name)) name = 'X-Lab-' + name;
              headers[name] = line.slice(i + 1).trim();
            });
            var method = $('wb-method').value.trim().toUpperCase() || 'GET';
            var init = { method: method, headers: headers, credentials: 'same-origin', redirect: 'manual' };
            if (method !== 'GET' && method !== 'HEAD') init.body = fill($('wb-body').value, n);
            var res = await fetch(cfg.base + fill($('wb-path').value.trim(), n), init);
            var text = await res.text();
            return { res: res, text: text };
          }
          var latestSubmission = 0;
          $('wb').addEventListener('submit', async function (ev) {
            ev.preventDefault();
            var submission = ++latestSubmission;
            var out = $('wb-out');
            $('wb-status').textContent = 'Sending request…';
            try {
              var to = $('wb-to').value.trim();
              if (to !== '') {
                var width = Math.max(1, Number($('wb-pad').value) || 1);
                var last = Math.min(199, Math.max(0, Number(to) || 0));
                var lines = [];
                for (var i = 0; i <= last; i++) {
                  if (submission !== latestSubmission) return;
                  var n = String(i).padStart(width, '0');
                  var one = await send(n);
                  if (submission !== latestSubmission) return;
                  lines.push(n + '  HTTP ' + one.res.status + '  ' + one.text.length + ' bytes  ' + one.text.slice(0, 70));
                  out.textContent = lines.join('\\n');
                  if (one.res.status >= 200 && one.res.status < 300) {
                    $('wb-status').textContent = 'Response received.';
                    out.textContent = 'First success at {{n}} = ' + n + '\\n' + show(one.res, one.text) + '\\n\\n' + lines.join('\\n');
                    break;
                  }
                }
                $('wb-status').textContent = 'Responses received.';
                return;
              }
              var copies = Math.min(10, Math.max(1, Number($('wb-par').value) || 1));
              var all = await Promise.all(Array.from({ length: copies }, function (_, i) { return send(String(i)); }));
              if (submission !== latestSubmission) return;
              $('wb-status').textContent = 'Response received.';
              out.textContent = all.map(function (r) { return show(r.res, r.text); }).join('\\n\\n');
            } catch (err) {
              out.textContent = String(err);
            }
          });
          function b64(bytes) { var s = ''; bytes.forEach(function (b) { s += String.fromCharCode(b); }); return btoa(s).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, ''); }
          document.querySelectorAll('[data-tool]').forEach(function (b) {
            b.addEventListener('click', async function () {
              var input = $('wt-in').value, out = $('wt-out'), enc = new TextEncoder();
              try {
                var t = b.getAttribute('data-tool');
                if (t === 'b64e') out.textContent = b64(enc.encode(input));
                else if (t === 'b64d') out.textContent = new TextDecoder().decode(Uint8Array.from(atob(input.trim().replace(/-/g, '+').replace(/_/g, '/')), function (c) { return c.charCodeAt(0); }));
                else if (t === 'urle') out.textContent = encodeURIComponent(input);
                else if (t === 'urld') out.textContent = decodeURIComponent(input);
                else if (t === 'sha') out.textContent = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(input)))).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
                else if (t === 'hex') out.textContent = Array.from(enc.encode(input)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
                else if (t === 'xor') {
                  var a = input.replace(/[^0-9a-f]/gi, ''), k2 = $('wt-key').value.replace(/[^0-9a-f]/gi, ''), res = '';
                  for (var p = 0; p + 2 <= Math.min(a.length, k2.length); p += 2) res += (parseInt(a.substr(p, 2), 16) ^ parseInt(k2.substr(p, 2), 16)).toString(16).padStart(2, '0');
                  out.textContent = res;
                } else if (t === 'crack') {
                  var digits = Math.min(5, Math.max(1, Number($('wt-key').value) || 4)), target = input.trim().toLowerCase(), found = 'No match.';
                  out.textContent = 'Searching...';
                  for (var v = 0; v < Math.pow(10, digits); v++) {
                    var guess = String(v).padStart(digits, '0');
                    var h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(guess)))).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
                    if (h === target) { found = guess; break; }
                  }
                  out.textContent = found;
                } else {
                  var key = await crypto.subtle.importKey('raw', enc.encode($('wt-key').value), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
                  out.textContent = b64(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(input))));
                }
            } catch (err) {
              if (submission === latestSubmission) {
                out.textContent = String(err);
                $('wb-status').textContent = 'Request failed.';
              }
            }
            });
          });
          load(0);
          try {
            var savedDraft = JSON.parse(sessionStorage.getItem(cfg.draftKey) || 'null');
            if (savedDraft && typeof savedDraft === 'object') {
              draftFields.forEach(function(id){ if (typeof savedDraft[id] === 'string') $(id).value = savedDraft[id]; });
            }
          } catch (e) {}
        })();
      </script>`;
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'workbench',
        actor: ctx.loadActor(db, s.actor),
        db,
        session: s,
        topicLabel: opts.topicLabel,
        body,
      }),
    );
  });
  return {
    extraNav: [{ href: ctx.basePath + '/workbench', label: 'Workbench', key: 'workbench' }],
    topicLabel: opts.topicLabel,
  };
}
