/**
 * Gate: lets the workspace around a lab hold the browser's own requests, so the learner can read,
 * change, forward or drop them. Runs inside lab pages; does nothing unless the parent asks.
 */
export const GATE_SCRIPT = `
(function () {
  if (window.parent === window) return;
  var holding = false, holdAnswers = false, rules = [], waiting = {}, serial = 0;
  var bar = document.querySelector('.academy-bar');
  var base = location.pathname.match(/^\\/lab\\/[^/]+/);
  base = base ? base[0] : '';
  /* A page rewritten with document.write runs this again: always wrap the browser's own functions. */
  var xhr = XMLHttpRequest.prototype;
  var native = window.__try2atNative || (window.__try2atNative = { fetch: window.fetch, open: xhr.open, send: xhr.send, header: xhr.setRequestHeader });
  var rawFetch = native.fetch.bind(window);
  function ours(url) { return url.origin === location.origin && !/\\/(__echo|api\\/status|api\\/traffic)/.test(url.pathname); }
  function relative(url) { var p = url.pathname + url.search; return base && p.indexOf(base) === 0 ? p.slice(base.length) || '/' : p; }
  function absolute(path) { return path.indexOf('/') === 0 && path.indexOf('//') !== 0 ? base + path : null; }
  function apply(req) {
    rules.forEach(function (r) {
      if (!r.find) return;
      req.path = req.path.split(r.find).join(r.replace);
      req.body = req.body.split(r.find).join(r.replace);
      Object.keys(req.headers).forEach(function (k) { req.headers[k] = req.headers[k].split(r.find).join(r.replace); });
    });
    return req;
  }
  function ask(req) {
    apply(req);
    if (!holding) return Promise.resolve(req);
    return hold({ request: req });
  }
  function hold(message) {
    var id = Date.now() + '-' + (++serial);
    return new Promise(function (resolve) {
      waiting[id] = resolve;
      message.type = 'try2at:gate-held';
      message.id = id;
      window.parent.postMessage(message, '*');
    });
  }
  /* Shows an answer to the learner and returns what they let through. */
  function answer(res) {
    if (!holding || !holdAnswers) return Promise.resolve(res);
    return res.clone().text().then(function (text) {
      var head = ['HTTP/1.1 ' + res.status + ' ' + res.statusText];
      res.headers.forEach(function (v, k) { head.push(k + ': ' + v); });
      return hold({ response: head.join('\\n') + '\\n\\n' + text }).then(function (next) {
        if (next === null) return res;
        if (next.drop) throw new TypeError('Response dropped at the Gate');
        var raw = next.response.replace(/\\r\\n/g, '\\n'), gap = raw.indexOf('\\n\\n');
        var lines = (gap < 0 ? raw : raw.slice(0, gap)).split('\\n');
        var status = parseInt(lines[0].split(' ')[1], 10);
        var headers = new Headers();
        lines.slice(1).forEach(function (line) {
          var at = line.indexOf(':');
          if (at > 0 && !/^content-(length|encoding)$/i.test(line.slice(0, at))) headers.append(line.slice(0, at), line.slice(at + 1).trim());
        });
        if (!(status >= 200 && status <= 599)) status = res.status;
        var made = new Response(status === 204 || status === 304 || gap < 0 ? null : raw.slice(gap + 2), { status: status, headers: headers });
        Object.defineProperty(made, 'url', { value: res.url });
        return made;
      });
    });
  }
  /* A multipart body as editable text. The bytes are kept and sent untouched unless it is edited. */
  function multipart(data) {
    var packed = new Response(data);
    var type = packed.headers.get('content-type');
    return packed.arrayBuffer().then(function (buffer) {
      var bytes = new Uint8Array(buffer), text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
      catch (e) { text = Array.from(bytes, function (b) { return String.fromCharCode(b); }).join(''); }
      return { type: type, text: text.replace(/\\r\\n/g, '\\n'), bytes: bytes };
    });
  }
  function wireBody(body, part) {
    if (!part) return body;
    return body.replace(/\\s+$/, '') === part.text.replace(/\\s+$/, '') ? part.bytes : body.replace(/\\r?\\n/g, '\\r\\n') + '\\r\\n';
  }
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent || !e.data) return;
    if (e.data.type === 'try2at:gate') {
      holding = !!e.data.holding;
      holdAnswers = !!e.data.answers;
      rules = Array.isArray(e.data.rules) ? e.data.rules : [];
      if (!holding) Object.keys(waiting).forEach(function (id) { waiting[id](null); delete waiting[id]; });
    } else if (e.data.type === 'try2at:gate-verdict' && waiting[e.data.id]) {
      waiting[e.data.id](e.data.drop ? { drop: true } : e.data.response !== undefined ? { response: e.data.response } : e.data.request);
      delete waiting[e.data.id];
    }
  });
  window.fetch = function (input, init) {
    var url = new URL(typeof input === 'string' ? input : input.url || String(input), location.href);
    if (!ours(url) || (!holding && !rules.length) || typeof input !== 'string') return rawFetch(input, init);
    var opts = init || {};
    var headers = {};
    new Headers(opts.headers || {}).forEach(function (v, k) { headers[k] = v; });
    var upload = opts.body instanceof FormData;
    var body = typeof opts.body === 'string' ? opts.body : opts.body instanceof URLSearchParams ? String(opts.body) : null;
    if (opts.body && body === null && !upload) return rawFetch(input, init);
    return (upload ? multipart(opts.body) : Promise.resolve(null)).then(function (part) {
      if (part) headers['content-type'] = part.type;
      return ask({ method: (opts.method || 'GET').toUpperCase(), path: relative(url), headers: headers, body: part ? part.text : body || '' }).then(function (req) {
        /* A released request (holding switched off) goes out as it was. */
        if (!req) return rawFetch(input, init);
        if (req.drop) throw new TypeError('Request dropped at the Gate');
        var next = Object.assign({}, opts, { method: req.method, headers: req.headers });
        next.body = req.method === 'GET' || req.method === 'HEAD' ? undefined : wireBody(req.body, part);
        var path = absolute(req.path);
        return rawFetch(path === null ? input : path, next).then(answer);
      });
    });
  };
  var sent = new WeakMap();
  xhr.open = function (method, url, async) {
    sent.set(this, { method: String(method).toUpperCase(), url: new URL(url, location.href), async: async !== false, headers: {} });
    return native.open.apply(this, arguments);
  };
  xhr.setRequestHeader = function (name, value) {
    var info = sent.get(this);
    if (info) info.headers[name.toLowerCase()] = String(value);
    return native.header.apply(this, arguments);
  };
  xhr.send = function (data) {
    var self = this, info = sent.get(this);
    var body = typeof data === 'string' ? data : data instanceof URLSearchParams ? String(data) : data == null ? '' : null;
    if (!info || !info.async || body === null || !ours(info.url) || (!holding && !rules.length)) return native.send.call(this, data);
    ask({ method: info.method, path: relative(info.url), headers: Object.assign({}, info.headers), body: body }).then(function (req) {
      if (!req) return native.send.call(self, data);
      if (req.drop) { self.abort(); return self.dispatchEvent(new ProgressEvent('error')); }
      var path = absolute(req.path);
      native.open.call(self, req.method, path === null ? info.url.href : path, true);
      Object.keys(req.headers).forEach(function (k) { native.header.call(self, k, req.headers[k]); });
      native.send.call(self, req.method === 'GET' || req.method === 'HEAD' ? null : req.body);
    });
  };
  function show(res, path) {
    return res.text().then(function (text) {
      var html = /html/i.test(res.headers.get('content-type') || '') ? text : '<pre>' + text.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</pre>';
      history.replaceState(null, '', path);
      document.open();
      document.write(html);
      document.close();
    });
  }
  function navigate(req, part) {
    var path = absolute(req.path);
    if (path === null) return;
    var answering = holding && holdAnswers;
    if (req.method === 'GET' && !Object.keys(req.headers).length && !answering) return location.assign(path);
    rawFetch(path, { method: req.method, headers: req.headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : wireBody(req.body, part), credentials: 'same-origin' })
      .then(function (res) {
        if (res.redirected && !answering) return location.assign(res.url);
        return answer(res).then(function (next) { return show(next, res.redirected ? res.url : path); });
      })
      .catch(function () {});
  }
  function holdNavigation(req, part) {
    var original = JSON.parse(JSON.stringify(req));
    ask(req).then(function (next) { if (!next || !next.drop) navigate(next || original, part); });
  }
  window.addEventListener('submit', function (e) {
    var form = e.target;
    if (e.defaultPrevented || (!holding && !rules.length) || !(form instanceof HTMLFormElement)) return;
    var submitter = e.submitter || null;
    var method = ((submitter && submitter.getAttribute('formmethod')) || form.method || 'get').toUpperCase();
    var url = new URL((submitter && submitter.getAttribute('formaction')) || form.getAttribute('action') || location.href, location.href);
    if (!ours(url)) return;
    var fields = new FormData(form);
    if (submitter && submitter.name) fields.append(submitter.name, submitter.value);
    e.preventDefault();
    var post = method === 'POST';
    if (post && /multipart/i.test(form.enctype)) {
      multipart(fields).then(function (part) {
        holdNavigation({ method: 'POST', path: relative(url), headers: { 'content-type': part.type }, body: part.text }, part);
      });
      return;
    }
    var data = new URLSearchParams(fields);
    if (!post) url.search = String(data);
    holdNavigation({ method: post ? 'POST' : 'GET', path: relative(url), headers: post ? { 'content-type': 'application/x-www-form-urlencoded' } : {}, body: post ? String(data) : '' });
  });
  window.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || (!holding && !rules.length)) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download') || a.getAttribute('href').charAt(0) === '#') return;
    var url = new URL(a.href);
    if (!ours(url) || (bar && bar.contains(a))) return;
    e.preventDefault();
    holdNavigation({ method: 'GET', path: relative(url), headers: {}, body: '' });
  });
  window.parent.postMessage({ type: 'try2at:gate-hello' }, '*');
})();
`;
