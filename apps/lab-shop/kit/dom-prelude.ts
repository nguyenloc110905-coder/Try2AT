/**
 * Source of the minimal browser environment evaluated *inside* the QuickJS sandbox.
 * Everything here is sandboxed; the only bridge to the host is `__host(op, json)`.
 */
export const DOM_PRELUDE = String.raw`
(function () {
  var call = globalThis.__host;
  delete globalThis.__host;
  var host = function (op, arg) {
    var out = call(op, JSON.stringify(arg === undefined ? null : arg));
    return out === undefined ? undefined : JSON.parse(out);
  };
  var env = host('env');
  var plainEval = globalThis.eval;
  function flow(sink, value) {
    if (env.trace && String(value).indexOf(env.trace) !== -1) host('log', { sink: sink, value: String(value) });
  }
  var handlers = { message: [] };
  var timers = [];

  function URLx(input, base) {
    var parts = host('url', { u: String(input), b: base === undefined ? null : String(base) });
    if (!parts) throw new TypeError('Invalid URL');
    Object.assign(this, parts);
  }
  URLx.prototype.toString = function () { return this.href; };
  function Params(init) {
    this.list = [];
    var self = this;
    if (typeof init === 'string') {
      init.replace(/^\?/, '').split('&').filter(Boolean).forEach(function (kv) {
        var i = kv.indexOf('=');
        var dec = function (s) { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch (e) { return s; } };
        self.list.push(i < 0 ? [dec(kv), ''] : [dec(kv.slice(0, i)), dec(kv.slice(i + 1))]);
      });
    } else if (init) Object.keys(init).forEach(function (k) { self.list.push([k, String(init[k])]); });
  }
  Params.prototype.get = function (k) { var f = this.list.find(function (p) { return p[0] === k; }); return f ? f[1] : null; };
  Params.prototype.append = function (k, v) { this.list.push([k, String(v)]); };
  Params.prototype.set = function (k, v) { this.list = this.list.filter(function (p) { return p[0] !== k; }); this.append(k, v); };
  Params.prototype.has = function (k) { return this.get(k) !== null; };
  Params.prototype.toString = function () {
    return this.list.map(function (p) { return encodeURIComponent(p[0]) + '=' + encodeURIComponent(p[1]); }).join('&');
  };
  globalThis.URL = URLx;
  globalThis.URLSearchParams = Params;

  var VOID = { br: 1, img: 1, input: 1, meta: 1, link: 1, hr: 1 };
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function El(tag) { this.tagName = tag.toUpperCase(); this.attrs = {}; this.childNodes = []; this.parentNode = null; this.listeners = {}; }
  function Text(v) { this.nodeValue = v; this.parentNode = null; }
  function build(node) {
    if (node.t !== undefined) return new Text(node.t);
    var el = new El(node.n);
    Object.keys(node.a).forEach(function (k) { el.attrs[k] = node.a[k]; });
    node.c.forEach(function (c) { el.append(build(c)); });
    return el;
  }
  El.prototype.append = function (c) {
    if (typeof c === 'string') c = new Text(c);
    c.parentNode = this; this.childNodes.push(c); return c;
  };
  El.prototype.appendChild = function (c) { this.append(c); if (this.isConnected) activate(c); return c; };
  El.prototype.remove = function () {
    var p = this.parentNode; if (!p) return;
    p.childNodes = p.childNodes.filter(function (x) { return x !== this; }, this); this.parentNode = null;
  };
  El.prototype.getAttribute = function (n) { n = n.toLowerCase(); return Object.prototype.hasOwnProperty.call(this.attrs, n) ? this.attrs[n] : null; };
  El.prototype.hasAttribute = function (n) { return this.getAttribute(n) !== null; };
  El.prototype.setAttribute = function (n, v) { if (/^(href|src|action|srcdoc|on)/i.test(n)) flow('attribute ' + n, v); this.attrs[n.toLowerCase()] = String(v); if (n.toLowerCase() === 'style' && this._frame !== undefined) host('frameStyle', { frame: this._frame, style: String(v) }); if (this.isConnected && /^(src|on)/i.test(n)) fireLoad(this); };
  El.prototype.removeAttribute = function (n) { delete this.attrs[n.toLowerCase()]; };
  El.prototype.addEventListener = function (t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); };
  El.prototype.dispatch = function (type, extra) {
    var ev = Object.assign({ type: type, target: this, currentTarget: this, defaultPrevented: false, preventDefault: function () { this.defaultPrevented = true; }, stopPropagation: function () {} }, extra || {});
    var node = this;
    while (node) {
      ev.currentTarget = node;
      var attr = node.attrs && node.attrs['on' + type];
      if (attr !== undefined && host('allow', { kind: 'handler' })) run(function () { new Function('event', attr).call(node, ev); });
      if (node['on' + type]) run(function () { node['on' + type](ev); });
      (node.listeners[type] || []).forEach(function (f) { run(function () { f.call(node, ev); }); });
      node = node.parentNode;
    }
    return ev;
  };
  El.prototype.click = function () {
    var ev = this.dispatch('click');
    if (ev.defaultPrevented) return;
    var a = this.closest('a');
    if (a && a.getAttribute('href')) return navigate(a.getAttribute('href'));
    var type = (this.getAttribute('type') || '').toLowerCase();
    if ((this.tagName === 'BUTTON' && type !== 'button') || (this.tagName === 'INPUT' && type === 'submit')) {
      var f = this.closest('form');
      if (f) { var s = f.dispatch('submit'); if (!s.defaultPrevented) f.submit(this); }
    }
  };
  El.prototype.focus = function () { this.dispatch('focus'); };
  El.prototype.closest = function (sel) { var n = this; while (n && n.tagName) { if (matches(n, sel)) return n; n = n.parentNode; } return null; };
  El.prototype.submit = function (by) {
    var fields = [];
    walk(this, function (e) {
      var name = e.getAttribute('name');
      if (!name || !/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.tagName)) return;
      var type = (e.getAttribute('type') || '').toLowerCase();
      if ((e.tagName === 'BUTTON' || type === 'submit') && e !== by) return;
      if ((type === 'checkbox' || type === 'radio') && !e.hasAttribute('checked')) return;
      fields.push([name, e.value]);
    });
    host('submit', {
      action: this.getAttribute('action') || env.url,
      method: (this.getAttribute('method') || 'GET').toUpperCase(),
      enctype: this.getAttribute('enctype') || 'application/x-www-form-urlencoded',
      target: this.getAttribute('target') || '',
      fields: fields,
    });
  };
  function walk(n, fn) { n.childNodes.forEach(function (c) { if (c.tagName) { fn(c); walk(c, fn); } }); }
  function matches(e, sel) {
    var m = /^([a-z0-9]*)((?:#[\w-]+|\.[\w-]+|\[[\w-]+(?:=("[^"]*"|'[^']*'|[^\]]*))?\])*)$/i.exec(sel.trim());
    if (!m) return false;
    if (m[1] && e.tagName !== m[1].toUpperCase()) return false;
    var parts = m[2].match(/#[\w-]+|\.[\w-]+|\[[^\]]+\]/g) || [];
    return parts.every(function (p) {
      if (p[0] === '#') return e.getAttribute('id') === p.slice(1);
      if (p[0] === '.') return (e.getAttribute('class') || '').split(/\s+/).indexOf(p.slice(1)) >= 0;
      var kv = p.slice(1, -1).split('=');
      if (kv.length === 1) return e.hasAttribute(kv[0]);
      return e.getAttribute(kv[0]) === kv.slice(1).join('=').replace(/^["']|["']$/g, '');
    });
  }
  function queryAll(root, sel) {
    var chain = sel.trim().split(/\s+/); var out = [];
    walk(root, function (e) {
      if (!matches(e, chain[chain.length - 1])) return;
      var i = chain.length - 2, p = e.parentNode;
      while (i >= 0 && p && p.tagName) { if (matches(p, chain[i])) i--; p = p.parentNode; }
      if (i < 0) out.push(e);
    });
    return out;
  }
  El.prototype.querySelector = function (s) { return queryAll(this, s)[0] || null; };
  El.prototype.querySelectorAll = function (s) { return queryAll(this, s); };
  function prop(name, get, set) { Object.defineProperty(El.prototype, name, { configurable: true, get: get, set: set }); }
  function cssName(k) { return String(k).replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); }); }
  function cssMap(el) {
    var map = {};
    String(el.attrs.style || '').split(';').forEach(function (d) { var i = d.indexOf(':'); if (i > 0) map[d.slice(0, i).trim().toLowerCase()] = d.slice(i + 1).trim(); });
    return map;
  }
  prop('style', function () {
    var el = this;
    return new Proxy({}, {
      get: function (_t, k) { return cssMap(el)[cssName(k)] || ''; },
      set: function (_t, k, v) {
        var map = cssMap(el); map[cssName(k)] = String(v);
        el.setAttribute('style', Object.keys(map).map(function (n) { return n + ':' + map[n]; }).join(';'));
        return true;
      },
    });
  }, function (v) { this.setAttribute('style', v); });
  prop('isConnected', function () { var n = this; while (n.parentNode) n = n.parentNode; return n === root; });
  prop('id', function () { return this.getAttribute('id') || ''; }, function (v) { this.attrs.id = String(v); });
  prop('name', function () { return this.getAttribute('name') || ''; });
  prop('className', function () { return this.getAttribute('class') || ''; }, function (v) { this.attrs['class'] = String(v); });
  prop('children', function () { return this.childNodes.filter(function (c) { return c.tagName; }); });
  prop('parentElement', function () { return this.parentNode; });
  prop('textContent', function () { return this.childNodes.map(function (c) { return c.tagName ? c.textContent : c.nodeValue; }).join(''); },
    function (v) { this.childNodes = []; this.append(new Text(String(v))); });
  prop('innerText', function () { return this.textContent; }, function (v) { this.textContent = v; });
  prop('value', function () {
    if (this._value !== undefined) return this._value;
    if (this.tagName === 'TEXTAREA') return this.textContent;
    return this.getAttribute('value') || '';
  }, function (v) { this._value = String(v); });
  function serialize(n) {
    if (!n.tagName) return n.parentNode && /^(SCRIPT|STYLE)$/.test(n.parentNode.tagName) ? n.nodeValue : esc(n.nodeValue);
    var tag = n.tagName.toLowerCase();
    var attrs = Object.keys(n.attrs).map(function (k) { return ' ' + k + '="' + esc(n.attrs[k]) + '"'; }).join('');
    return '<' + tag + attrs + '>' + (VOID[tag] ? '' : n.childNodes.map(serialize).join('') + '</' + tag + '>');
  }
  prop('outerHTML', function () { return serialize(this); });
  prop('innerHTML', function () { return this.childNodes.map(serialize).join(''); }, function (v) {
    flow('innerHTML', v);
    var self = this; this.childNodes = [];
    host('parse', { html: String(v) }).forEach(function (j) { self.append(build(j)); });
    if (this.isConnected) { exposeNamed(); this.childNodes.forEach(function (c) { activate(c, true); }); }
  });
  ['src', 'href', 'action'].forEach(function (name) {
    prop(name, function () {
      var v = this.getAttribute(name); if (v === null) return '';
      var u = host('url', { u: v, b: env.url }); return u ? u.href : v;
    }, function (v) { this.setAttribute(name, v); });
  });
  El.prototype.toString = function () { return this.tagName === 'A' || this.tagName === 'AREA' ? this.href : '[object HTMLElement]'; };
  prop('contentWindow', function () {
    var el = this;
    return { postMessage: function (data, target) { host('post', { frame: el._frame, data: data, target: target === undefined ? '/' : String(target) }); } };
  });

  var tree = host('document');
  var root = build(tree);
  var docEl = root.childNodes.find(function (c) { return c.tagName === 'HTML'; }) || root;
  function find(tag) { return queryAll(root, tag)[0] || null; }

  function run(fn) { try { fn(); } catch (e) { host('log', { error: String(e) }); } }
  function navigate(u, replace) { flow('location', u); host('navigate', { url: String(u), replace: !!replace }); }
  function runScript(el) {
    if (el._ran) return; el._ran = true;
    var type = (el.getAttribute('type') || 'text/javascript').toLowerCase();
    if (!/javascript|module|^$/.test(type)) return;
    var src = el.getAttribute('src');
    var code;
    if (src !== null) code = host('script', { src: src, nonce: el.getAttribute('nonce') });
    else code = host('allow', { kind: 'inline', nonce: el.getAttribute('nonce') }) ? el.textContent : null;
    if (code) run(function () { plainEval(code); });
  }
  function fireLoad(e) {
    var tag = e.tagName;
    if (tag === 'IMG' || tag === 'VIDEO' || tag === 'AUDIO' || tag === 'SOURCE') {
      var src = e.getAttribute('src');
      if (src === null) return;
      var ok = src !== '' && host('resource', { src: src, kind: 'img' });
      e.dispatch(ok ? 'load' : 'error');
    } else if (tag === 'SVG' || tag === 'BODY' || tag === 'STYLE') e.dispatch('load');
    else if (tag === 'DETAILS' && e.hasAttribute('open')) e.dispatch('toggle');
    else if (tag === 'IFRAME' || tag === 'FRAME') {
      var s = e.getAttribute('src'), doc = e.getAttribute('srcdoc');
      if (s === null && doc === null) return;
      if (e._frame !== undefined) return;
      e._frame = host('frame', { src: s, srcdoc: doc, sandbox: e.getAttribute('sandbox'), style: e.getAttribute('style'), referrerpolicy: e.getAttribute('referrerpolicy') });
      if (s === null) e.dispatch('load');
    } else if (tag === 'META' && (e.getAttribute('http-equiv') || '').toLowerCase() === 'refresh') {
      var m = /url\s*=\s*(.+)$/i.exec(e.getAttribute('content') || ''); if (m) navigate(m[1].replace(/^['"]|['"]$/g, ''));
    }
  }
  /** Run scripts and load events; markup inserted through innerHTML never runs <script>. */
  function activate(n, fromInnerHtml) {
    if (!n.tagName) return;
    if (n.tagName === 'SCRIPT') { if (!fromInnerHtml) runScript(n); return; }
    n.childNodes.slice().forEach(function (c) { activate(c, fromInnerHtml); });
    if (n.tagName !== 'BODY') fireLoad(n);
    if (n.hasAttribute('autofocus')) n.focus();
  }

  var document = {
    get cookie() { return host('getCookie'); },
    set cookie(v) { host('setCookie', { v: String(v) }); },
    get body() { return find('body'); },
    get head() { return find('head'); },
    get documentElement() { return docEl; },
    get referrer() { return env.referrer; },
    get URL() { return env.url; },
    get domain() { return env.hostname; },
    get location() { return location; },
    set location(v) { navigate(v); },
    getElementById: function (id) { var r = null; walk(root, function (e) { if (!r && e.getAttribute('id') === String(id)) r = e; }); return r; },
    querySelector: function (s) { return queryAll(root, s)[0] || null; },
    querySelectorAll: function (s) { return queryAll(root, s); },
    getElementsByTagName: function (t) { return queryAll(root, t); },
    getElementsByClassName: function (c) { return queryAll(root, '.' + c); },
    createElement: function (t) { return new El(String(t)); },
    createTextNode: function (t) { return new Text(String(t)); },
    write: function (html) {
      flow('document.write', html);
      var body = find('body') || docEl;
      host('parse', { html: String(html) }).forEach(function (j) { var n = build(j); body.append(n); activate(n); });
    },
    addEventListener: function (t, f) { if (t === 'DOMContentLoaded') timers.push(f); else (handlers[t] = handlers[t] || []).push(f); },
    get forms() { return queryAll(root, 'form'); },
  };

  var loc = host('url', { u: env.url, b: null });
  var location = {};
  ['origin', 'protocol', 'host', 'hostname', 'port', 'pathname', 'search', 'hash'].forEach(function (k) {
    Object.defineProperty(location, k, { get: function () { return loc[k]; }, enumerable: true });
  });
  Object.defineProperty(location, 'href', { get: function () { return loc.href; }, set: function (v) { navigate(v); }, enumerable: true });
  location.assign = function (u) { navigate(u); };
  location.replace = function (u) { navigate(u, true); };
  location.reload = function () {};
  location.toString = function () { return loc.href; };

  function otherWindow(which) {
    var w = {
      postMessage: function (data, target) { host('post', { to: which, data: data, target: target === undefined ? '/' : String(target) }); },
    };
    Object.defineProperty(w, 'location', {
      get: function () { return { set href(v) { host('navigateTop', { url: String(v) }); }, replace: function (v) { host('navigateTop', { url: String(v) }); }, assign: function (v) { host('navigateTop', { url: String(v) }); } }; },
      set: function (v) { host('navigateTop', { url: String(v) }); },
    });
    return w;
  }

  function storage(kind) {
    return {
      getItem: function (k) { return host('store', { kind: kind, op: 'get', k: String(k) }); },
      setItem: function (k, v) { host('store', { kind: kind, op: 'set', k: String(k), v: String(v) }); },
      removeItem: function (k) { host('store', { kind: kind, op: 'del', k: String(k) }); },
    };
  }

  function headerBag(h) {
    var low = {}; Object.keys(h || {}).forEach(function (k) { low[k.toLowerCase()] = h[k]; });
    return { get: function (n) { var v = low[String(n).toLowerCase()]; return v === undefined ? null : v; } };
  }
  function send(url, init) {
    init = init || {};
    var body = init.body;
    var headers = Object.assign({}, init.headers || {});
    if (body instanceof Params) { body = body.toString(); if (!headers['Content-Type']) headers['Content-Type'] = 'application/x-www-form-urlencoded'; }
    return host('fetch', {
      url: String(url), method: String(init.method || 'GET').toUpperCase(), headers: headers,
      body: body === undefined || body === null ? null : String(body),
      credentials: init.credentials || 'same-origin', mode: init.mode || 'cors',
    });
  }
  globalThis.fetch = function (url, init) {
    var r = send(url, init);
    if (!r || r.blocked) return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve({
      ok: r.status >= 200 && r.status < 300, status: r.status, url: r.url, headers: headerBag(r.headers), type: r.opaque ? 'opaque' : 'basic',
      text: function () { return Promise.resolve(r.body); },
      json: function () { return Promise.resolve(JSON.parse(r.body)); },
    });
  };
  globalThis.WebSocket = function (url) {
    var self = this, id = null;
    this.readyState = 0;
    var emit = function (type, ev) {
      if (self['on' + type]) run(function () { self['on' + type](ev); });
      (self._on && self._on[type] || []).forEach(function (f) { run(function () { f.call(self, ev); }); });
    };
    this.addEventListener = function (t, f) { self._on = self._on || {}; (self._on[t] = self._on[t] || []).push(f); };
    var deliver = function (frames) { (frames || []).forEach(function (f) { timers.push(function () { emit('message', { data: JSON.stringify(f) }); }); }); };
    this.send = function (data) {
      if (self.readyState !== 1) return;
      var r = host('socket', { url: String(url), id: id, data: String(data) });
      if (r) deliver(r.frames);
    };
    this.close = function () { self.readyState = 3; };
    var opened = host('socket', { url: String(url) });
    timers.push(function () {
      if (!opened) { self.readyState = 3; emit('error', {}); emit('close', { code: 1006 }); return; }
      id = opened.id; self.readyState = 1; emit('open', {}); deliver(opened.frames);
    });
  };
  globalThis.XMLHttpRequest = function () {
    var self = this, method, url, headers = {};
    this.readyState = 0; this.withCredentials = false;
    this.open = function (m, u) { method = m; url = u; self.readyState = 1; };
    this.setRequestHeader = function (k, v) { headers[k] = v; };
    this.send = function (body) {
      var r = send(url, { method: method, headers: headers, body: body, credentials: self.withCredentials ? 'include' : 'same-origin' });
      timers.push(function () {
        self.readyState = 4; self.status = !r || r.blocked || r.opaque ? 0 : r.status; self.responseText = self.status ? r.body : ''; self.response = self.responseText;
        if (self.onreadystatechange) self.onreadystatechange();
        if (self.status && self.onload) self.onload();
        if (!self.status && self.onerror) self.onerror();
      });
    };
  };
  globalThis.Image = function () { var i = new El('img'); Object.defineProperty(i, 'src', { set: function (v) { host('resource', { src: String(v), kind: 'img' }); }, get: function () { return ''; } }); return i; };
  globalThis.navigator = { userAgent: env.userAgent, sendBeacon: function (u, b) { send(u, { method: 'POST', body: b, credentials: 'include', mode: 'no-cors' }); return true; } };
  globalThis.console = { log: function () {}, error: function () {}, warn: function () {} };
  globalThis.alert = function (m) { host('log', { alert: String(m) }); };
  globalThis.confirm = function () { return true; };
  globalThis.prompt = function () { return ''; };
  globalThis.setTimeout = function (f) { var args = [].slice.call(arguments, 2); if (typeof f !== 'function') flow('setTimeout with text', f); timers.push(function () { if (typeof f === 'function') f.apply(null, args); else plainEval(String(f)); }); return timers.length; };
  globalThis.setInterval = globalThis.setTimeout;
  globalThis.clearTimeout = globalThis.clearInterval = function () {};
  var B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  globalThis.btoa = function (s) {
    s = String(s); var o = '';
    for (var i = 0; i < s.length; i += 3) {
      var a = s.charCodeAt(i), b = s.charCodeAt(i + 1), c = s.charCodeAt(i + 2);
      if (a > 255 || b > 255 || c > 255) throw new Error('InvalidCharacterError');
      var n = (a << 16) | ((b || 0) << 8) | (c || 0);
      o += B[n >> 18] + B[(n >> 12) & 63] + (i + 1 < s.length ? B[(n >> 6) & 63] : '=') + (i + 2 < s.length ? B[n & 63] : '=');
    }
    return o;
  };
  globalThis.atob = function (s) {
    s = String(s).replace(/[=\s]/g, ''); var o = '', buf = 0, bits = 0;
    for (var i = 0; i < s.length; i++) { buf = ((buf << 6) | B.indexOf(s[i])) & 0xffffff; bits += 6; if (bits >= 8) { bits -= 8; o += String.fromCharCode((buf >> bits) & 255); } }
    return o;
  };

  var g = globalThis;
  if (env.trace) g.eval = function (code) { flow('eval', code); return plainEval(code); };
  g.window = g; g.self = g; g.frames = g;
  g.document = document;
  Object.defineProperty(g, 'location', { get: function () { return location; }, set: function (v) { navigate(v); }, configurable: true });
  g.localStorage = storage('local'); g.sessionStorage = storage('session');
  g.parent = env.framed ? otherWindow('parent') : g;
  g.top = env.framed ? otherWindow('top') : g;
  g.opener = env.opener ? otherWindow('opener') : null;
  g.open = function (u) { var id = host('open', { url: String(u || 'about:blank') }); return { postMessage: function (data, target) { host('post', { window: id, data: data, target: target === undefined ? '/' : String(target) }); } }; };
  g.addEventListener = function (t, f) { (handlers[t] = handlers[t] || []).push(f); };
  g.postMessage = function (data) { timers.push(function () { g.__deliver(JSON.stringify(data), env.origin); }); };

  /** Elements with an id (and some with a name) become globals, as in real browsers. */
  function exposeNamed() {
    var named = {};
    walk(root, function (e) {
      var keys = [];
      if (e.getAttribute('id')) keys.push(e.getAttribute('id'));
      if (e.getAttribute('name') && /^(FORM|IMG|IFRAME|EMBED|OBJECT)$/.test(e.tagName)) keys.push(e.getAttribute('name'));
      keys.forEach(function (k) { (named[k] = named[k] || []).push(e); });
      if (e.tagName === 'FORM') walk(e, function (f) {
        var n = f.getAttribute('name') || f.getAttribute('id');
        if (n && !(n in e)) Object.defineProperty(e, n, { get: function () { return f; }, configurable: true });
      });
    });
    Object.keys(named).forEach(function (k) {
      if (k in g) return;
      var list = named[k], value = list[0];
      if (list.length > 1) {
        value = list.slice();
        list.forEach(function (e) { var n = e.getAttribute('name') || e.getAttribute('id'); if (n && !(n in value)) value[n] = e; });
      }
      Object.defineProperty(g, k, { get: function () { return value; }, set: function (v) { Object.defineProperty(g, k, { value: v, writable: true, configurable: true }); }, configurable: true });
    });
  }

  g.__boot = function () {
    exposeNamed();
    var scripts = queryAll(root, 'script');
    var rest = [];
    // Parser-blocking scripts and element load events run in document order.
    (function order(n) {
      n.childNodes.slice().forEach(function (c) {
        if (!c.tagName) return;
        if (c.tagName === 'SCRIPT') { if (c.hasAttribute('defer')) rest.push(c); else runScript(c); return; }
        order(c);
        if (c.tagName !== 'BODY') fireLoad(c);
        if (c.hasAttribute('autofocus')) c.focus();
      });
    })(root);
    rest.forEach(runScript);
    void scripts;
    var body = find('body'); if (body) fireLoad(body);
    (handlers.load || []).concat(g.onload ? [g.onload] : []).forEach(function (f) { run(f); });
  };
  g.__tick = function () { var due = timers.splice(0, 50); due.forEach(function (f) { run(f); }); return timers.length; };
  g.__deliver = function (json, origin) {
    var ev = { data: JSON.parse(json), origin: origin, source: env.framed ? g.parent : null };
    (handlers.message || []).concat(g.onmessage ? [g.onmessage] : []).forEach(function (f) { run(function () { f(ev); }); });
  };
  g.__frameLoaded = function (id) { walk(root, function (e) { if (e._frame === id) e.dispatch('load'); }); };
  g.__click = function (path) {
    var node = root;
    path.forEach(function (i) { node = node.children[i]; });
    if (node) run(function () { node.click(); });
  };
})();
`;
