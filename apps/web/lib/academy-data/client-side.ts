import type { AcademyTopicContent } from '../academy-types';

export const CLIENT_SIDE_TOPICS: AcademyTopicContent[] = [
  {
    slug: 'xss',
    title: 'Cross-site scripting (XSS)',
    category: 'Client-Side Security',
    estimatedReadMinutes: 10,
    cweIds: ['CWE-79', 'CWE-80'],
    owaspRef: 'OWASP A03 · WSTG-CLNT-01',
    summary:
      'Prevent untrusted data from executing as script in user browsers through context-aware output encoding, safe framework sinks, URL scheme checks, and strict Content Security Policy.',
    keyTakeaways: [
      'XSS occurs whenever untrusted text is interpreted as executable markup or JavaScript inside your application origin.',
      'Use framework auto-escaping and safe text sinks (textContent) rather than raw HTML insertion.',
      'Pair output encoding with nonce-based Content Security Policy (CSP) and HttpOnly session cookies for defense in depth.',
    ],
    sections: [
      {
        id: 'rendering-contexts',
        heading: 'Context-aware output encoding across HTML, attributes, and URLs',
        bodyParagraphs: [
          'Browsers parse HTML documents using distinct grammars for element bodies, quoted attributes, URLs, CSS, and inline script blocks. Escaping that protects plain HTML text does not protect an unquoted attribute or a dynamic link href that accepts arbitrary URI schemes.',
          'Modern UI frameworks such as React and Vue encode interpolated text automatically inside JSX elements, but developers break that protection whenever they opt into raw HTML rendering escape hatches or pass unvalidated URLs to anchor tags.',
        ],
        callout: {
          variant: 'warning',
          title: 'Always validate dynamic link destinations',
          text: 'Auto-escaping text inside an href attribute does not block dangerous URI schemes. Explicitly verify that user-supplied URLs begin with https://, http://, or a safe relative path.',
        },
      },
      {
        id: 'sanitization-when-needed',
        heading: 'Safe rich-text handling with audited HTML sanitizers',
        bodyParagraphs: [
          'When a product genuinely needs formatted user content (such as Markdown comments or knowledge-base articles), convert structured Markdown to HTML using a safe AST renderer and sanitize the output with a well-maintained DOM-based allowlist sanitizer configured with minimal tags and attributes.',
          'Avoid writing custom regex HTML strippers; HTML5 error-recovery parsing rules are far more forgiving than regular expressions.',
        ],
      },
      {
        id: 'csp-defense-in-depth',
        heading: 'Deploying strict nonce-based Content Security Policy',
        bodyParagraphs: [
          'A strict Content Security Policy (CSP) mitigates residual injection bugs by requiring per-response cryptographic nonces for every executed script and blocking inline event handlers and unsafe evaluation.',
          'Avoid allowlisting broad CDN domains or JSONP endpoints in script-src, and combine CSP with HttpOnly, Secure, and SameSite session cookies.',
        ],
        callout: {
          variant: 'defense',
          title: 'Strict CSP template',
          text: 'Use script-src "nonce-<random>" "strict-dynamic"; object-src "none"; base-uri "none"; rather than broad domain allowlists.',
        },
      },
    ],
    diagramType: 'browser-origin',
    diagramCaption:
      'Context-aware encoding, URL scheme validation, and strict CSP prevent untrusted inputs from executing within the trusted origin.',
    codeDiff: {
      language: 'typescript',
      title: 'Rendering user profile bio and website link safely',
      vulnerableLabel: 'Anti-pattern: Unescaped HTML concatenation and unchecked href scheme',
      secureLabel: 'Secure: Auto-escaped JSX text rendering + URL protocol allowlist',
      vulnerableCode: `export function renderProfileHtml(bio: string, website: string) {
  return \`<article>
    <div class="bio">\${bio}</div>
    <a href="\${website}">Visit website</a>
  </article>\`;
}`,
      secureCode: `function toSafeHttpUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function ProfileCard({ bioText, website }: { bioText: string; website: string }) {
  const safeHref = toSafeHttpUrl(website);
  return (
    <article>
      <p className="bio">{bioText}</p>
      {safeHref && (
        <a href={safeHref} rel="noopener noreferrer" target="_blank">
          Visit website
        </a>
      )}
    </article>
  );
}`,
      explanation:
        'Rendering bioText through standard JSX automatically encodes HTML entities instead of concatenating raw markup, while URL parsing restricts external links strictly to http: and https: protocols.',
    },
    quiz: [
      {
        id: 'xss-q1',
        question:
          'Why is validating the protocol of a user-supplied URL necessary even when React renders <a href={userUrl}>?',
        options: [
          'React does not render <a> tags unless HTTPS is used.',
          'HTML entity escaping does not prevent non-HTTP executable URI schemes inside href attributes.',
          'Browsers block relative links inside React components.',
          'href attributes are always sent in HTTP POST bodies.',
        ],
        correctIndex: 1,
        explanation:
          'Attribute encoding protects quotes and angle brackets, not the URI scheme itself; an explicit http:/https: allowlist is required.',
      },
      {
        id: 'xss-q2',
        question:
          'Which Content Security Policy strategy offers the strongest protection against injected inline scripts?',
        options: [
          'Allowing unsafe-inline together with https: sources.',
          'Using per-request cryptographic nonces with strict-dynamic and object-src "none".',
          'Listing every major public CDN domain in script-src.',
          'Setting X-Powered-By to false.',
        ],
        correctIndex: 1,
        explanation:
          'Per-response random nonces prevent injected inline scripts from executing because an attacker cannot predict the response nonce.',
      },
      {
        id: 'xss-q3',
        question:
          'Which DOM property safely inserts untrusted plain text into an HTML element without parsing markup?',
        options: ['innerHTML', 'outerHTML', 'textContent', 'insertAdjacentHTML'],
        correctIndex: 2,
        explanation:
          'textContent writes raw character data directly into a text node without invoking the browser HTML parser.',
      },
    ],
    defenseChecklist: [
      'UI components use auto-escaped template bindings and textContent; raw HTML sinks are banned by lint.',
      'Any unavoidable rich HTML is sanitized with an audited allowlist sanitizer immediately before rendering.',
      'All user-supplied URLs rendered in href or src pass an explicit https:/http: scheme allowlist.',
      'Strict nonce-based CSP headers are deployed with object-src "none" and base-uri "none".',
      'Session cookies set HttpOnly, Secure, and appropriate SameSite attributes.',
    ],
  },
  {
    slug: 'csrf',
    title: 'Cross-site request forgery (CSRF)',
    category: 'Client-Side Security',
    estimatedReadMinutes: 8,
    cweIds: ['CWE-352'],
    owaspRef: 'WSTG-SESS-05 · CWE-352',
    summary:
      'Protect cookie-authenticated state changes using SameSite cookies, Fetch Metadata checks, custom request headers, and session-bound synchronizer tokens.',
    keyTakeaways: [
      'Browsers automatically attach ambient cookies to cross-site form submissions and navigations unless restricted.',
      'State-changing operations must never run on GET requests or support method-override query parameters.',
      'Combine SameSite=Lax/Strict cookies with server-validated CSRF tokens bound to the user session or custom non-simple headers verified with CORS.',
    ],
    sections: [
      {
        id: 'ambient-authority',
        heading: 'Understanding ambient cookie authority',
        bodyParagraphs: [
          'When authentication relies on cookies, the browser automatically includes those cookies on requests sent to your origin—even when initiated by a form or navigation on an unrelated third-party site. Because the request carries valid session cookies, the server cannot tell by cookies alone whether the user intentionally initiated the action.',
          'Simple cross-origin HTML forms can trigger POST requests with URL-encoded or multipart bodies without requiring a CORS preflight check.',
        ],
        callout: {
          variant: 'warning',
          title: 'SameSite=Lax still sends cookies on top-level GET navigations',
          text: 'If your application performs mutations on GET routes or honors _method=POST query overrides, SameSite=Lax alone will not prevent cross-site state changes.',
        },
      },
      {
        id: 'layered-csrf-defense',
        heading: 'Synchronizer tokens, Fetch Metadata, and custom headers',
        bodyParagraphs: [
          'For traditional HTML forms, issue a high-entropy anti-CSRF token cryptographically bound to the active user session and validate it in constant time on every POST, PUT, PATCH, and DELETE request.',
          'For single-page applications communicating with JSON APIs, require a non-simple custom header (such as X-Requested-With: fetch) alongside Content-Type: application/json and strict CORS, plus server-side Sec-Fetch-Site verification rejecting cross-site mutations.',
        ],
      },
      {
        id: 'common-pitfalls',
        heading: 'Avoiding token-validation implementation traps',
        bodyParagraphs: [
          'Common defects include skipping validation when the token parameter is omitted, accepting any valid token from a global pool not tied to the caller session, or validating tokens only on POST while accepting identical mutations via GET.',
          'Apply CSRF middleware globally to all state-changing routes rather than opting in route by route.',
        ],
        callout: {
          variant: 'defense',
          title: 'Global middleware beats opt-in checks',
          text: 'Enforce CSRF verification in a central router middleware covering all non-GET/HEAD/OPTIONS routes so newly added endpoints are protected automatically.',
        },
      },
    ],
    diagramType: 'browser-origin',
    diagramCaption:
      'SameSite cookies, Fetch Metadata headers, and session-bound tokens verify that state-changing requests originate from the trusted app.',
    codeDiff: {
      language: 'typescript',
      title: 'Centralized CSRF protection middleware for JSON APIs',
      vulnerableLabel: 'Anti-pattern: Cookie-authenticated mutation with no origin or token check',
      secureLabel: 'Secure: Sec-Fetch-Site + custom header + Origin allowlist',
      vulnerableCode: `app.post('/api/account/email', requireSession, async (req, res) => {
  await updateEmail(req.session.uid, req.body.email);
  res.json({ ok: true });
});`,
      secureCode: `const ALLOWED_ORIGIN = process.env.APP_ORIGIN!;

export function csrfGuard(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  const fetchSite = req.header('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return res.status(403).json({ error: 'Cross-site state change rejected' });
  }
  const origin = req.header('origin');
  if (origin && origin !== ALLOWED_ORIGIN) {
    return res.status(403).json({ error: 'Untrusted request origin' });
  }
  if (req.header('x-requested-with') !== 'fetch') {
    return res.status(403).json({ error: 'Missing required CSRF header' });
  }
  return next();
}`,
      explanation:
        'Requiring a custom header triggers CORS preflight on cross-origin browser calls, while Sec-Fetch-Site and exact Origin verification block cross-site submissions cleanly.',
    },
    quiz: [
      {
        id: 'csrf-q1',
        question:
          'Why is validating that a CSRF token exists in a global cache without tying it to the caller session insufficient?',
        options: [
          'Global caches cannot store strings.',
          'Another authenticated user could obtain a valid token from their own session and supply it in a forged request.',
          'Browsers delete cached CSRF tokens on refresh.',
          'Tokens are only checked on GET requests.',
        ],
        correctIndex: 1,
        explanation:
          'CSRF tokens must be cryptographically or store-bound to the specific user session so a token from session A cannot authorize a request in session B.',
      },
      {
        id: 'csrf-q2',
        question:
          'Which combination provides robust CSRF protection for cookie-authenticated SPA JSON APIs?',
        options: [
          'Accepting mutations over GET with query parameters.',
          'SameSite=Lax/Strict cookies + strict Origin/Sec-Fetch-Site check + required custom header (or session-bound CSRF token).',
          'Checking the User-Agent string.',
          'Base64-encoding the request JSON body.',
        ],
        correctIndex: 1,
        explanation:
          'Combining SameSite cookies with browser-enforced origin metadata and a non-simple header or bound token closes both form-based and fetch-based vectors.',
      },
    ],
    defenseChecklist: [
      'GET, HEAD, and OPTIONS endpoints are strictly read-only with zero state mutations.',
      'Session cookies set SameSite=Lax (or Strict where appropriate), Secure, and HttpOnly.',
      'Global CSRF middleware protects every state-changing endpoint by default.',
      'CSRF tokens are session-bound, cryptographically random, and compared in constant time.',
      'HTTP method-override headers or query parameters are disabled.',
    ],
  },
  {
    slug: 'clickjacking',
    title: 'Clickjacking',
    category: 'Client-Side Security',
    estimatedReadMinutes: 6,
    cweIds: ['CWE-1021'],
    owaspRef: 'WSTG-CLNT-09 · CWE-1021',
    summary:
      'Stop third-party sites from visually framing and redressing authenticated UI controls using CSP frame-ancestors and X-Frame-Options headers.',
    keyTakeaways: [
      'Clickjacking overlays transparent iframes over decoy pages so users unknowingly click authenticated buttons on your site.',
      'Anti-CSRF tokens alone do not prevent clickjacking because the action happens inside a genuine same-origin iframe.',
      'Set Content-Security-Policy: frame-ancestors "none" (or explicit allowlisted origins) alongside X-Frame-Options: DENY on every HTML response.',
    ],
    sections: [
      {
        id: 'ui-redressing',
        heading: 'How UI redressing bypasses traditional CSRF checks',
        bodyParagraphs: [
          'Unlike CSRF, where a third-party site submits a forged HTTP request directly, clickjacking loads your real authenticated web page inside a styled iframe. When the user clicks a decoy button on the outer page, the browser delivers the click directly to your embedded button.',
          'Because the request originates from your own page inside the iframe, it automatically carries valid session cookies, valid SameSite context (for SameSite=None cookies), and valid anti-CSRF tokens.',
        ],
        callout: {
          variant: 'info',
          title: 'Client-side frame-busting scripts are obsolete',
          text: 'JavaScript frame busters can be disabled by the iframe sandbox attribute. Always enforce framing rules via HTTP response headers.',
        },
      },
      {
        id: 'frame-ancestors',
        heading: 'Enforcing CSP frame-ancestors and X-Frame-Options',
        bodyParagraphs: [
          'The modern standard is the Content-Security-Policy frame-ancestors directive. Setting frame-ancestors "none" instructs all modern browsers to refuse embedding the document in any frame, iframe, object, or embed element.',
          'Include X-Frame-Options: DENY alongside frame-ancestors for compatibility with legacy user agents. If a specific embeddable widget must be framed by partner sites, scope frame-ancestors explicitly to that widget route and never weaken the main application policy.',
        ],
      },
      {
        id: 'sensitive-confirmation',
        heading: 'Hardening high-impact account actions',
        bodyParagraphs: [
          'Avoid pre-filling sensitive form inputs (such as email change or permission grants) directly from URL query parameters, as pre-filled state reduces a multi-step action to a single click.',
          'Require step-up confirmation or password/re-authentication for irreversible actions like deleting an account or transferring ownership.',
        ],
        callout: {
          variant: 'defense',
          title: 'Default-deny framing headers globally',
          text: 'Apply CSP frame-ancestors "none" and X-Frame-Options: DENY at the edge or framework middleware so every authenticated route is protected.',
        },
      },
    ],
    diagramType: 'browser-origin',
    diagramCaption:
      'Browser-enforced CSP frame-ancestors headers reject unauthorized parent origins before rendering interactive controls.',
    codeDiff: {
      language: 'typescript',
      title: 'Setting anti-clickjacking headers in Next.js / Express middleware',
      vulnerableLabel: 'Anti-pattern: Relying on client-side JS frame busting only',
      secureLabel: 'Secure: HTTP CSP frame-ancestors + X-Frame-Options headers',
      vulnerableCode: `// Client-side script easily neutralized by <iframe sandbox="allow-forms">
if (window.top !== window.self) {
  window.top!.location.href = window.self.location.href;
}`,
      secureCode: `export function applySecurityHeaders(res: Response) {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
  );
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}`,
      explanation:
        'HTTP headers are evaluated by the browser navigation engine before the page is painted inside an iframe and cannot be bypassed by iframe sandbox attributes.',
    },
    quiz: [
      {
        id: 'click-q1',
        question: 'Why do anti-CSRF tokens alone not prevent clickjacking?',
        options: [
          'CSRF tokens expire after 1 second.',
          'The user interacts with the genuine framed application page, which already holds a valid CSRF token.',
          'Browsers strip CSRF tokens from buttons.',
          'Clickjacking only affects unauthenticated pages.',
        ],
        correctIndex: 1,
        explanation:
          'Because the real page is embedded in the iframe, its own form submits the authentic CSRF token when clicked.',
      },
      {
        id: 'click-q2',
        question: 'Which HTTP directive is the modern standard for preventing clickjacking?',
        options: [
          'Access-Control-Allow-Origin: *',
          "Content-Security-Policy: frame-ancestors 'none'",
          'Referrer-Policy: no-referrer',
          'Strict-Transport-Security: max-age=31536000',
        ],
        correctIndex: 1,
        explanation:
          'frame-ancestors specifies exactly which parent origins (or none) may embed the resource and supersedes legacy X-Frame-Options.',
      },
    ],
    defenseChecklist: [
      "Every authenticated HTML route sends Content-Security-Policy: frame-ancestors 'none' (or 'self').",
      'X-Frame-Options: DENY (or SAMEORIGIN) is included as a legacy fallback.',
      'JavaScript frame-busting scripts are never relied upon as a primary control.',
      'Sensitive account forms do not auto-populate fields from untrusted URL query parameters.',
      'Embeddable widgets live on isolated routes with minimal privileges and explicit partner allowlists.',
    ],
  },
  {
    slug: 'dom-based',
    title: 'DOM-based vulnerabilities',
    category: 'Client-Side Security',
    estimatedReadMinutes: 9,
    cweIds: ['CWE-79', 'CWE-601', 'CWE-345'],
    owaspRef: 'WSTG-CLNT-01..12',
    summary:
      'Trace client-side data flow from browser sources (URLs, postMessage, storage) to sensitive DOM sinks, enforcing strict origin checks and Trusted Types.',
    keyTakeaways: [
      'DOM vulnerabilities happen entirely in client JavaScript when untrusted sources flow into unsafe sinks without validation.',
      'Always verify event.origin against an exact allowlist inside every window.postMessage listener.',
      'Validate client-side redirect targets to relative same-origin paths and avoid naming HTML elements that can clobber global JS lookups.',
    ],
    sections: [
      {
        id: 'sources-and-sinks',
        heading: 'Mapping client-side sources to dangerous sinks',
        bodyParagraphs: [
          'Client-side code reads untrusted inputs from many browser sources: location.search, location.hash, document.referrer, window.name, localStorage, and cross-window postMessage events. When these values flow directly into execution or navigation sinks—such as innerHTML, location.assign, or dynamic script URLs—security defects occur without the server ever seeing the payload.',
          'Static code review and ESLint rules should flag any direct assignment from URL or message sources into HTML, script, or navigation sinks.',
        ],
        callout: {
          variant: 'warning',
          title: 'URL fragments never reach the server',
          text: 'Data in location.hash stays inside the browser, meaning server-side WAFs or backend validators cannot inspect it. Defenses must live in client code.',
        },
      },
      {
        id: 'postmessage-hygiene',
        heading: 'Hardening window.postMessage and client redirects',
        bodyParagraphs: [
          'Every message event listener must check event.origin using strict equality (===) against a hardcoded allowlist of trusted origins—never substring checks like indexOf or endsWith—and validate the message schema before acting on it.',
          'Similarly, client-side return-to redirects (such as ?next= after login) must verify the target begins with a single forward slash ("/") and never "//" or an external protocol.',
        ],
      },
      {
        id: 'dom-clobbering-trusted-types',
        heading: 'Preventing DOM clobbering and adopting Trusted Types',
        bodyParagraphs: [
          'Browsers expose named HTML elements (id and name attributes) as properties on window and document. Avoid reading configuration from uninitialized global variables (window.appConfig) that could be shadowed by user-supplied markup; declare module-scoped constants instead.',
          'Where supported, enable Trusted Types via CSP (require-trusted-types-for "script") so browsers block unvalidated strings from reaching dangerous DOM sinks automatically.',
        ],
        callout: {
          variant: 'defense',
          title: 'Exact origin equality + strict schema parsing',
          text: 'Treat every cross-window postMessage payload with the same skepticism as an external HTTP request.',
        },
      },
    ],
    diagramType: 'browser-origin',
    diagramCaption:
      'Client-side validators check exact origin equality and relative path constraints before data reaches navigation or DOM sinks.',
    codeDiff: {
      language: 'typescript',
      title: 'Hardening a cross-window postMessage listener and redirect handler',
      vulnerableLabel: 'Anti-pattern: Missing origin check and raw URL redirect',
      secureLabel: 'Secure: Exact origin allowlist + safe relative path validator',
      vulnerableCode: `window.addEventListener('message', (event) => {
  if (event.data?.type === 'navigate') {
    window.location.href = event.data.url;
  }
});`,
      secureCode: `const TRUSTED_ORIGINS = new Set(['https://academy.example.com']);

function isSafeRelativePath(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\\\')
  );
}

window.addEventListener('message', (event) => {
  if (!TRUSTED_ORIGINS.has(event.origin)) return;
  if (event.data?.type === 'navigate' && isSafeRelativePath(event.data.url)) {
    window.location.assign(event.data.url);
  }
});`,
      explanation:
        'Checking event.origin against a Set of exact origins ensures untrusted windows cannot command the app, and verifying a single-slash relative path blocks open redirects and non-HTTP schemes.',
    },
    quiz: [
      {
        id: 'dom-q1',
        question:
          'Why is checking event.origin.includes("example.com") unsafe in a window.postMessage listener?',
        options: [
          'event.origin is always undefined in Chrome.',
          'An attacker domain like "https://example.com.attacker.test" satisfies includes("example.com").',
          'includes() throws an exception on HTTPS URLs.',
          'postMessage only works on localhost.',
        ],
        correctIndex: 1,
        explanation:
          'Substring matching allows lookalike domains to pass; always compare event.origin with exact equality (===) or Set.has().',
      },
      {
        id: 'dom-q2',
        question:
          'Which check safely restricts a client-side ?next= parameter to an internal same-origin path?',
        options: [
          'next.length > 0',
          'next.startsWith("/") && !next.startsWith("//") && !next.includes("\\\\")',
          '!next.includes("http")',
          'encodeURI(next)',
        ],
        correctIndex: 1,
        explanation:
          'Protocol-relative URLs starting with "//" or backslash variants can redirect to external hosts even though they start with "/".',
      },
    ],
    defenseChecklist: [
      'All window.postMessage listeners verify event.origin with exact equality against an allowlist.',
      'Outbound postMessage calls specify an exact targetOrigin rather than "*".',
      'Client-side redirect parameters enforce single-slash relative paths without "//" or backslashes.',
      'Application config uses module-scoped exports rather than mutable window globals susceptible to DOM clobbering.',
      'Dangerous DOM HTML/script sinks are flagged in linting and guarded by Trusted Types where possible.',
    ],
  },
  {
    slug: 'cors',
    title: 'Cross-origin resource sharing (CORS)',
    category: 'Client-Side Security',
    estimatedReadMinutes: 7,
    cweIds: ['CWE-942', 'CWE-346'],
    owaspRef: 'WSTG-CLNT-07 · CWE-942',
    summary:
      'Configure strict exact-match origin allowlists so authenticated API responses are never readable by arbitrary websites or sandboxed null origins.',
    keyTakeaways: [
      'CORS relaxes the browser Same-Origin Policy; misconfiguring it with Access-Control-Allow-Credentials: true exposes authenticated responses cross-origin.',
      'Never reflect the incoming Origin header verbatim or allowlist the literal "null" origin on credentialed endpoints.',
      'Validate Origin against an exact Set of trusted HTTPS origins and include Vary: Origin on dynamic CORS responses.',
    ],
    sections: [
      {
        id: 'sop-and-cors',
        heading: 'How CORS interacts with the Same-Origin Policy',
        bodyParagraphs: [
          'By default, the browser Same-Origin Policy prevents JavaScript on origin A from reading HTTP responses fetched from origin B. CORS headers allow origin B to opt in and grant specific external origins read access.',
          'When an API enables Access-Control-Allow-Credentials: true, the browser attaches session cookies to cross-origin requests. If the server blindly echoes back whatever Origin header arrived, any website on the internet can read private authenticated API responses.',
        ],
        callout: {
          variant: 'warning',
          title: 'Never trust the "null" origin on authenticated APIs',
          text: 'Sandboxed iframes and local file redirects legitimately produce Origin: null. Allowlisting "null" with credentials enabled lets any page embed a sandboxed frame to read private data.',
        },
      },
      {
        id: 'exact-allowlist',
        heading: 'Building an exact-match origin allowlist',
        bodyParagraphs: [
          'Store permitted frontend origins in configuration (such as an environment variable parsed into a Set of full scheme+host+port strings) and verify exact membership before setting Access-Control-Allow-Origin.',
          'Avoid partial regex matches or broad subdomain wildcards like *.example.com unless every single subdomain is equally trusted and free of XSS or subdomain takeover risks.',
        ],
      },
      {
        id: 'vary-and-methods',
        heading: 'Caching hygiene and least-privilege preflight rules',
        bodyParagraphs: [
          'Whenever Access-Control-Allow-Origin varies per request, always emit Vary: Origin so intermediate CDNs and shared caches do not serve one origin header to a different caller.',
          'Scope Access-Control-Allow-Methods and Access-Control-Allow-Headers to the minimal set required by your API.',
        ],
        callout: {
          variant: 'defense',
          title: 'CORS is not an authorization substitute',
          text: 'CORS is enforced only by browsers. Non-browser clients ignore CORS headers, so server-side authentication and authorization remain mandatory on every endpoint.',
        },
      },
    ],
    diagramType: 'browser-origin',
    diagramCaption:
      'Exact-match origin allowlists ensure only trusted frontend origins receive credentialed CORS read permissions.',
    codeDiff: {
      language: 'typescript',
      title: 'CORS header middleware for an authenticated API',
      vulnerableLabel: 'Anti-pattern: Reflecting arbitrary Origin with credentials',
      secureLabel: 'Secure: Exact allowlist Set + Vary: Origin header',
      vulnerableCode: `app.use((req, res, next) => {
  const origin = req.header('origin');
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  next();
});`,
      secureCode: `const TRUSTED_ORIGINS = new Set([
  'https://app.example.com',
  'https://admin.example.com',
]);

app.use((req, res, next) => {
  const origin = req.header('origin');
  if (origin && TRUSTED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  next();
});`,
      explanation:
        'Using an exact Set lookup prevents arbitrary reflection, prefix/suffix regex bypasses, and "null" origin exposure, while Vary: Origin prevents cache cross-contamination.',
    },
    quiz: [
      {
        id: 'cors-q1',
        question:
          'Why is allowlisting Origin: null with Access-Control-Allow-Credentials: true dangerous?',
        options: [
          'It breaks HTTPS TLS handshakes.',
          'Any third-party site can send requests with Origin: null from a sandboxed iframe and read authenticated responses.',
          'Browsers treat null as equivalent to localhost:3000.',
          'It disables HTTP/2 multiplexing.',
        ],
        correctIndex: 1,
        explanation:
          'Sandboxed iframes produce an opaque "null" origin, allowing untrusted pages to satisfy an Origin: null allowlist.',
      },
      {
        id: 'cors-q2',
        question:
          'Which response header must accompany dynamically selected Access-Control-Allow-Origin headers when responses may be cached?',
        options: [
          'Vary: Origin',
          'X-Frame-Options: ALLOW',
          'Accept-Encoding: gzip',
          'Pragma: public',
        ],
        correctIndex: 0,
        explanation:
          'Vary: Origin instructs caches to key cached responses per Origin value rather than mixing CORS headers across origins.',
      },
    ],
    defenseChecklist: [
      'Credentialed endpoints never reflect untrusted Origin headers dynamically.',
      'Origin: null is explicitly rejected on all authenticated endpoints.',
      'Permitted origins are validated via exact Set membership (scheme + host + port).',
      'Vary: Origin is emitted whenever Access-Control-Allow-Origin is set dynamically.',
      'Public unauthenticated APIs use Access-Control-Allow-Origin: * without credentials enabled.',
    ],
  },
  {
    slug: 'prototype-pollution',
    title: 'Prototype pollution',
    category: 'Client-Side Security',
    estimatedReadMinutes: 8,
    cweIds: ['CWE-1321'],
    owaspRef: 'CWE-1321 · JS Security',
    summary:
      'Prevent untrusted property keys from mutating JavaScript Object.prototype chains in recursive merge helpers, query parsers, and server-side Node.js services.',
    keyTakeaways: [
      'JavaScript objects inherit properties from Object.prototype; mutating shared prototype keys affects every plain object in the runtime.',
      'Recursive deep-merge, clone, and path-assignment utilities must reject special keys: __proto__, constructor, and prototype.',
      'Prefer Map or Object.create(null) for untrusted key-value dictionaries and validate JSON inputs against strict schemas.',
    ],
    sections: [
      {
        id: 'prototype-chain',
        heading: 'How prototype chain inheritance turns data into runtime gadgets',
        bodyParagraphs: [
          'In JavaScript, reading an undefined property on a plain object walks up the prototype chain to Object.prototype. If an application recursively merges untrusted JSON or URL query objects without blocking special keys, a single request can inject a property onto Object.prototype.',
          'Downstream code—often inside third-party templating, child-process option bags, or authorization checks that look up optional properties like opts.isAdmin—then inherits the polluted value unexpectedly.',
        ],
        callout: {
          variant: 'warning',
          title: 'Client and server runtimes are both affected',
          text: 'In browsers, prototype pollution frequently escalates into DOM XSS through third-party analytics or UI libraries. In Node.js, it can alter server options, headers, or authorization flags.',
        },
      },
      {
        id: 'safe-merges',
        heading: 'Hardening recursive merges and property lookups',
        bodyParagraphs: [
          'Block the keys "__proto__", "constructor", and "prototype" in every deep-merge, path-setter, or key-copying helper, and iterate strictly over Object.keys() or Object.hasOwn() properties.',
          'Better yet, replace untrusted dynamic object merging with explicit field allowlists validated by a schema library (such as Zod), copying only known safe fields.',
        ],
      },
      {
        id: 'null-prototype-maps',
        heading: 'Using Map, Object.create(null), and frozen prototypes',
        bodyParagraphs: [
          'Use JavaScript Map instances or Object.create(null) dictionaries whenever storing arbitrary user-defined keys so lookups never touch Object.prototype.',
          'Keep Node.js dependencies patched, and consider running critical services with --disable-proto=throw where compatible with your dependency tree.',
        ],
        callout: {
          variant: 'defense',
          title: 'Prefer Map over plain objects for dynamic dictionaries',
          text: 'Map.get() and Map.set() completely bypass the JavaScript prototype chain and eliminate key-collision surprises.',
        },
      },
    ],
    diagramType: 'browser-origin',
    diagramCaption:
      'Rejecting prototype keys and using schema-validated allowlists or Map instances isolate untrusted input from Object.prototype.',
    codeDiff: {
      language: 'typescript',
      title: 'Safe recursive preferences merge helper',
      vulnerableLabel: 'Anti-pattern: Unfiltered recursive property assignment',
      secureLabel: 'Secure: Blocked prototype keys + Object.hasOwn verification',
      vulnerableCode: `export function mergeConfig(target: Record<string, any>, source: Record<string, any>) {
  for (const key in source) {
    if (typeof source[key] === 'object' && source[key] !== null) {
      target[key] = target[key] ?? {};
      mergeConfig(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}`,
      secureCode: `const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function mergeConfig(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
): Record<string, unknown> {
  for (const key of Object.keys(source)) {
    if (BLOCKED_KEYS.has(key) || !Object.hasOwn(source, key)) continue;
    const val = source[key];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const base =
        Object.hasOwn(target, key) && typeof target[key] === 'object' && target[key] !== null
          ? (target[key] as Record<string, unknown>)
          : Object.create(null);
      target[key] = mergeConfig(base, val as Record<string, unknown>);
    } else {
      target[key] = val;
    }
  }
  return target;
}`,
      explanation:
        'Filtering out __proto__, constructor, and prototype, using Object.keys/Object.hasOwn, and allocating null-prototype nested maps prevent mutation of Object.prototype.',
    },
    quiz: [
      {
        id: 'proto-q1',
        question:
          'Which three property keys must always be rejected when recursively copying untrusted JSON keys into JavaScript objects?',
        options: [
          'id, role, token',
          '__proto__, constructor, prototype',
          'length, toString, valueOf',
          'window, document, location',
        ],
        correctIndex: 1,
        explanation:
          'Those three keys allow traversal to Object.prototype during dynamic property assignment.',
      },
      {
        id: 'proto-q2',
        question:
          'Which built-in JavaScript data structure stores arbitrary string keys without inheriting from Object.prototype?',
        options: ['Plain object literal {}', 'Array []', 'Map (or Object.create(null))', 'Date'],
        correctIndex: 2,
        explanation:
          'Map and null-prototype objects isolate user keys completely from the shared Object.prototype chain.',
      },
    ],
    defenseChecklist: [
      'Deep-merge and path-setter helpers block __proto__, constructor, and prototype keys.',
      'Untrusted JSON payloads are validated with strict schemas that strip unknown properties.',
      'Dynamic user-keyed lookup tables use Map or Object.create(null).',
      'Property checks use Object.hasOwn() rather than the "in" operator on untrusted objects.',
      'Third-party query parsers and merge libraries are monitored via dependency audits.',
    ],
  },
  {
    slug: 'websockets',
    title: 'WebSockets security',
    category: 'Client-Side Security',
    estimatedReadMinutes: 7,
    cweIds: ['CWE-346', 'CWE-1385'],
    owaspRef: 'WSTG-CLNT-10',
    summary:
      'Protect persistent WebSocket channels against Cross-Site WebSocket Hijacking (CSWSH) and message tampering using handshake Origin checks, short-lived tickets, and per-message validation.',
    keyTakeaways: [
      'Browser WebSocket upgrade handshakes attach ambient cookies and are NOT blocked by the Same-Origin Policy automatically.',
      'Always validate the HTTP Origin header on the server during the WebSocket upgrade handshake against an exact allowlist.',
      'Validate, authorize, and rate-limit every incoming WebSocket frame just like an HTTP API request.',
    ],
    sections: [
      {
        id: 'handshake-origin',
        heading: 'Preventing Cross-Site WebSocket Hijacking (CSWSH)',
        bodyParagraphs: [
          'Unlike fetch() calls, browsers permit any website to initiate a WebSocket handshake to another origin and automatically include cookies for the target host. If the WebSocket server relies solely on session cookies without inspecting the Origin header, a malicious page can open an authenticated bidirectional channel on behalf of the logged-in user.',
          'Validating the Origin header during the HTTP Upgrade request against an exact allowlist of trusted application origins stops browser-based CSWSH immediately.',
        ],
        callout: {
          variant: 'warning',
          title: 'Always use wss:// over TLS',
          text: 'Plain ws:// connections expose session tokens and live messages to network interception and proxy tampering. Enforce wss:// in production.',
        },
      },
      {
        id: 'ticket-authentication',
        heading: 'Using short-lived handshake tickets and re-authorization',
        bodyParagraphs: [
          'For strongest authentication hygiene, pair Origin validation with a single-use, short-lived WebSocket connection ticket fetched from a CSRF-protected HTTPS endpoint immediately before connecting.',
          'Because WebSocket connections can stay open for hours, periodically re-verify session validity and close active sockets immediately upon logout, password change, or permission revocation.',
        ],
      },
      {
        id: 'frame-validation',
        heading: 'Treating every message frame as untrusted input',
        bodyParagraphs: [
          'Client-side UI controls (such as HTML escaping or channel filters) are trivial to bypass by sending raw frames directly over the socket. Validate every incoming message with a strict JSON schema, enforce authorization for the target room or resource on every message, enforce payload size caps, and apply per-socket rate limiting.',
          'Never render WebSocket message content via raw HTML sinks in connected browsers.',
        ],
        callout: {
          variant: 'defense',
          title: 'Authorize every frame, not only the handshake',
          text: 'Verify channel membership and role permissions on each action frame and revoke open connections when sessions expire.',
        },
      },
    ],
    diagramType: 'browser-origin',
    diagramCaption:
      'Strict handshake Origin checks, single-use tickets, and per-frame schema/authorization guards secure bidirectional sockets.',
    codeDiff: {
      language: 'typescript',
      title: 'Validating WebSocket upgrade handshakes and message frames',
      vulnerableLabel: 'Anti-pattern: Accepting any Origin and trusting raw message JSON',
      secureLabel: 'Secure: Exact Origin check + ticket auth + Zod frame validation',
      vulnerableCode: `wss.on('connection', (ws, req) => {
  const user = readSessionFromCookie(req.headers.cookie);
  if (!user) return ws.close();
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString());
    broadcastToRoom(msg.roomId, msg.text);
  });
});`,
      secureCode: `const ALLOWED_WS_ORIGINS = new Set(['https://app.example.com']);
const ChatFrameSchema = z.object({
  roomId: z.string().uuid(),
  text: z.string().min(1).max(1000),
});

server.on('upgrade', async (req, socket, head) => {
  if (!req.headers.origin || !ALLOWED_WS_ORIGINS.has(req.headers.origin)) {
    socket.write('HTTP/1.1 403 Forbidden\\r\\n\\r\\n');
    socket.destroy();
    return;
  }
  const user = await consumeOneTimeWsTicket(req.url);
  if (!user) {
    socket.write('HTTP/1.1 401 Unauthorized\\r\\n\\r\\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req, user));
});

wss.on('connection', (ws, _req, user) => {
  ws.on('message', async (raw) => {
    if (raw.toString().length > 4096) return ws.close(1009, 'Message too large');
    const parsed = ChatFrameSchema.safeParse(JSON.parse(raw.toString()));
    if (!parsed.success) return;
    if (!(await isRoomMember(user.id, parsed.data.roomId))) return;
    broadcastToRoom(parsed.data.roomId, { sender: user.id, text: parsed.data.text });
  });
});`,
      explanation:
        'Rejecting untrusted Origin headers during upgrade blocks CSWSH, one-time tickets avoid ambient cookie reliance, and per-frame schema + room membership checks prevent spoofing and unauthorized room access.',
    },
    quiz: [
      {
        id: 'ws-q1',
        question:
          'Why are cookie-authenticated WebSockets vulnerable to Cross-Site WebSocket Hijacking (CSWSH) if Origin is not checked?',
        options: [
          'WebSockets cannot use TLS.',
          'Browsers do not enforce the Same-Origin Policy on WebSocket upgrade handshakes and still attach cookies.',
          'WebSocket servers automatically broadcast all messages to every user.',
          'Cookies are sent in plaintext over wss://.',
        ],
        correctIndex: 1,
        explanation:
          'Any third-party web page can open a WebSocket handshake with cookies attached unless the server validates the Origin header or requires a non-cookie handshake ticket.',
      },
      {
        id: 'ws-q2',
        question:
          'What should happen to a user’s active WebSocket connections when they sign out or lose role permissions?',
        options: [
          'Leave them open until the browser tab closes.',
          'Explicitly terminate or re-authorize active sockets on session revocation.',
          'Only check permissions on the client UI.',
          'Disable ping/pong heartbeats.',
        ],
        correctIndex: 1,
        explanation:
          'Long-lived WebSocket connections outlive HTTP request cycles and must be actively closed when sessions or permissions are revoked.',
      },
    ],
    defenseChecklist: [
      'Production WebSockets run exclusively over TLS (wss://).',
      'Upgrade handshakes enforce an exact Origin allowlist and/or single-use CSRF-protected tickets.',
      'Every message frame is size-limited, rate-limited, and validated against a strict runtime schema.',
      'Server-side authorization checks verify resource/room access on every frame.',
      'Active sockets are terminated promptly on logout or permission revocation.',
    ],
  },
];
