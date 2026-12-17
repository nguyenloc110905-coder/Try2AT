# Chapter 4 — Client-Side & Browser Defense Engineering

This study guide covers browser security boundaries and defensive patterns for modern web applications: the Same-Origin Policy, strict CORS allowlist engineering, Content Security Policy (CSP), cookie hardening, context-aware output encoding, and CSRF defense-in-depth. It is written as an engineering reference without disclosing specific lab walkthroughs.

---

## 1. The Same-Origin Policy (SOP)

The Same-Origin Policy is the foundational isolation model of the browser. Two URLs share an origin **only** when their **scheme**, **host**, and **port** match identically (`https://app.example:443` vs `https://api.example:443` are cross-origin; `http://app.example` vs `https://app.example` are cross-origin).

### What SOP Restricts vs. Permits

- **Cross-origin reads are blocked by default:** JavaScript on `https://attacker.example` cannot read the DOM, `localStorage`, or HTTP response bodies from `https://app.example` unless the target explicitly opts in via response headers.
- **Cross-origin writes and resource loads are often permitted:** Simple HTML forms, images, scripts, and top-level navigations can initiate cross-origin requests—and browsers may attach cookies depending on `SameSite` attributes. That is why SOP alone does not prevent Cross-Site Request Forgery (CSRF) or misconfigured Cross-Origin Resource Sharing (CORS).
- **Origin isolation for multi-tenant or untrusted content:** Serve user-uploaded files, sandboxed previews, or isolated lab surfaces from dedicated origins (separate hostnames or ports) so cookies and `localStorage` from the primary portal are never reachable.

---

## 2. CORS Allowlist Engineering

Cross-Origin Resource Sharing (CORS) selectively relaxes SOP read restrictions. When misconfigured on authenticated endpoints, CORS completely undermines browser isolation by allowing arbitrary third-party websites to make credentialed requests on a signed-in user's behalf and read sensitive JSON or export payloads.

### Anti-Patterns to Eliminate Immediately

1. **Dynamic `Origin` Reflection with Credentials:** Blindly copying `req.headers.origin` into `Access-Control-Allow-Origin` alongside `Access-Control-Allow-Credentials: true` grants every website on the internet authenticated read access.
2. **Trusting `Origin: null`:** Sandboxed iframes (`<iframe sandbox>`) and `file://` documents send `Origin: null`. Never include `'null'` in an allowlist for credentialed endpoints.
3. **Weak Prefix, Suffix, or Unanchored Regex Checks:** Checking `origin.startsWith('https://app.example')` matches `https://app.example.attacker.test`; checking `origin.endsWith('app.example')` matches `https://evil-app.example`. Always parse and compare exact normalized origins.

### Production-Safe CORS Middleware Pattern

```ts
const TRUSTED_ORIGINS = new Set<string>([
  'https://portal.example.test',
  'https://admin.example.test',
]);

export function strictCors(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && TRUSTED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
    // Critical for shared caches/CDNs so one origin's header is never cached for another
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}
```

- **Always send `Vary: Origin`** whenever `Access-Control-Allow-Origin` varies dynamically by request origin, preventing reverse proxies or CDNs from poisoning cached responses.
- **Avoid `Access-Control-Allow-Credentials: true` on public endpoints:** Public, unauthenticated assets or catalogs can use `Access-Control-Allow-Origin: *` without credentials.
- **Remember CORS is not authentication or CSRF protection:** Non-browser clients ignore CORS headers entirely, and simple cross-origin requests still execute server-side mutations unless blocked by CSRF defenses and explicit authentication checks.

---

## 3. Content Security Policy (CSP) & Script Execution Control

Content Security Policy provides defense-in-depth against Cross-Site Scripting (XSS), clickjacking, and unauthorized data exfiltration by telling the browser which origins may supply scripts, styles, frames, and network destinations.

### Hardened CSP Baseline

```http
Content-Security-Policy:
  default-src 'self';
  script-src 'self' 'nonce-<cryptographic-per-request-nonce>' 'strict-dynamic';
  object-src 'none';
  base-uri 'none';
  frame-ancestors 'none';
  form-action 'self';
```

### Engineering Rules for Effective CSP

- **Avoid `'unsafe-inline'` and `'unsafe-eval'` in `script-src`:** Allowing inline scripts or dynamic evaluation defeats the primary XSS mitigation value of CSP.
- **Generate a fresh cryptographic nonce per HTTP response:** Never reuse a static nonce across requests or embed nonces into cached HTML pages.
- **Lock down `object-src 'none'` and `base-uri 'none'`:** Prevents plugin execution and `<base href="...">` hijacking of relative script URLs.
- **Set `frame-ancestors 'none'` (or an explicit allowlist):** Replaces legacy `X-Frame-Options` for clickjacking protection across modern browsers.
- **Roll out safely with `Content-Security-Policy-Report-Only`:** Collect violation telemetry in staging and production before switching to enforcement mode.

---

## 4. HttpOnly, Secure & SameSite Cookie Design

Session cookies are high-value credentials. Properly scoped cookie attributes dramatically limit the blast radius of client-side bugs and cross-site attacks.

| Attribute     | Recommended Value                             | Defense Provided                                                                             |
| :------------ | :-------------------------------------------- | :------------------------------------------------------------------------------------------- |
| `HttpOnly`    | Always set on session cookies                 | Prevents `document.cookie` JavaScript access, blocking direct cookie theft via XSS           |
| `Secure`      | Always set in HTTPS environments              | Prevents plaintext transmission over unencrypted HTTP or downgrade paths                     |
| `SameSite`    | `Lax` (default) or `Strict` (admin/high-risk) | Blocks browsers from sending session cookies on cross-site `POST`, `fetch`, and XHR requests |
| `Path`        | Narrowest applicable path (e.g., `/`)         | Prevents unintended leakage across path-partitioned services                                 |
| `Domain`      | Omit (host-only cookie)                       | Prevents compromised sibling subdomains from reading or setting cookies for the primary host |
| Cookie Prefix | `__Host-` when over HTTPS                     | Enforces `Secure`, `Path=/`, and host-only scope at the browser level                        |

### Token Storage Trade-offs

- **Prefer `HttpOnly` cookies over `localStorage` for browser sessions:** Anything stored in `localStorage` or `sessionStorage` is readable by any JavaScript running in the origin (including third-party scripts or injected payloads).
- **Avoid exposing session tokens in URLs or query strings:** URLs leak through browser history, `Referer` headers, proxy logs, and shared screenshots.

---

## 5. Context-Aware Output Encoding & DOM Safety

Cross-Site Scripting occurs when untrusted data is interpreted as executable markup or script in a browser parsing context. Sanitization and encoding must match the exact output sink.

### Safe Rendering Principles

- **HTML Element Body & Attributes:** Rely on framework auto-escaping (React JSX text interpolation, strict template engines) so `<`, `>`, `&`, `"`, and `'` are encoded before insertion. Never pass untrusted HTML into `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, or `document.write`.
- **DOM Sinks:** Prefer `element.textContent` over `element.innerHTML` when updating text nodes dynamically in client-side scripts.
- **URL Contexts (`href`, `src`, `action`):** HTML-encoding alone does not block `javascript:` or `data:` URI schemes. Parse URLs explicitly and allow only `https:`, `http:`, or relative paths beginning with `/`:

```ts
export function safeNavigationUrl(raw: string): string {
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject malformed URLs
  }
  return '/';
}
```

- **JavaScript & JSON Data Islands:** When embedding structured data in `<script type="application/json">`, escape `<` as `\u003c` so a user string containing `</script>` cannot break out of the script element.
- **Rich Text / Markdown:** When rich formatting is genuinely required, render through a strict allowlist HTML sanitizer (such as DOMPurify configured without unsafe tags or event handlers) immediately before rendering.

---

## 6. CSRF Defense-in-Depth

Cross-Site Request Forgery tricks an authenticated user's browser into submitting an unintended state-changing request. Relying on a single layer is brittle; combine browser-enforced and server-enforced controls.

### Multi-Layered CSRF Strategy

1. **`SameSite=Lax` or `SameSite=Strict` Session Cookies:** Stops cross-site `POST`, `PUT`, `PATCH`, and `DELETE` requests from carrying cookies in modern browsers.
2. **Never Perform State Changes on `GET` or `HEAD`:** Keep read methods idempotent and side-effect-free so top-level navigation or `<img>` tags cannot trigger mutations.
3. **Synchronizer Token or Signed Double-Submit Token:** For cookie-authenticated forms and APIs, require a per-session unpredictable CSRF token validated in constant time on every state-changing request.
4. **Custom Request Headers + Strict JSON `Content-Type`:** Requiring `Content-Type: application/json` (and rejecting `text/plain` or `application/x-www-form-urlencoded` on JSON APIs) plus a custom header (e.g., `X-Requested-With` or `X-CSRF-Token`) forces a CORS preflight, which fails unless the server explicitly permits the calling origin.
5. **Verify `Origin` / `Sec-Fetch-Site` Headers:** For state-changing routes, reject requests where `Sec-Fetch-Site: cross-site` or where `Origin` does not match the expected application origin.

---

## 7. Browser & Client-Side Security Review Checklist

### CORS & Cross-Origin Controls

- [ ] Are credentialed endpoints restricted to an explicit, exact-match `Set` of trusted origins?
- [ ] Is `Origin: null` explicitly rejected on all authenticated routes?
- [ ] Is `Vary: Origin` sent whenever `Access-Control-Allow-Origin` is set dynamically?
- [ ] Are negative tests in place confirming untrusted origins receive zero `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials` headers?

### Cookies, CSP & Encoding

- [ ] Do all session cookies set `HttpOnly`, `SameSite=Lax` (or `Strict`), host-only scope, and `Secure` in production?
- [ ] Are `dangerouslySetInnerHTML`, `innerHTML`, and `eval` avoided for untrusted input?
- [ ] Are user-supplied URLs validated to permit only `http:`, `https:`, or safe relative paths?
- [ ] Does the application emit a strict `Content-Security-Policy` with `object-src 'none'`, `base-uri 'none'`, and `frame-ancestors 'none'`?

### CSRF & State-Changing Requests

- [ ] Are all mutations restricted to non-`GET` methods with CSRF token and/or `Origin` + `Sec-Fetch-Site` verification?
- [ ] Do JSON endpoints strictly verify `Content-Type: application/json`?
