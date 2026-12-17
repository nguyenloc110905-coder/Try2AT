import type { LabSummary } from './types';

export type Difficulty = 'apprentice' | 'practitioner' | 'expert';

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  apprentice: 'Apprentice',
  practitioner: 'Practitioner',
  expert: 'Expert',
};

export interface RoadmapLabItem {
  id: string;
  title: string;
  difficulty: Difficulty;
  summary: string;
}

export interface SecurityTopic {
  slug: string;
  title: string;
  standardRef: string;
  summary: string;
  roadmapLabs: RoadmapLabItem[];
}

export interface TopicLabEntry {
  id: string;
  title: string;
  difficulty: Difficulty;
  summary: string;
  live: boolean;
  solved: boolean;
  started: boolean;
  tags: string[];
}

export interface TopicSection {
  slug: string;
  title: string;
  standardRef: string;
  summary: string;
  labs: TopicLabEntry[];
  liveCount: number;
  solvedCount: number;
}

const LAB_TOPIC_MAP: Record<
  string,
  { topic: string; difficulty: Difficulty; titleEn?: string; summary?: string }
> = {
  'ch01-orders-idor': {
    topic: 'access-control',
    difficulty: 'apprentice',
    titleEn: 'Insecure direct object reference on customer orders',
    summary:
      'Retrieve another customer order containing your personal flag by inspecting how order lookups are authorized.',
  },
  'ch01-profile-mass-assign': {
    topic: 'access-control',
    difficulty: 'apprentice',
    titleEn: 'Privilege escalation via profile mass assignment',
    summary:
      'Update a user profile endpoint that binds request properties directly without an allowlist.',
  },
  'ch01-admin-access': {
    topic: 'access-control',
    difficulty: 'practitioner',
    titleEn: 'Unprotected administrative action behind hidden navigation',
    summary: 'Locate and invoke a server-side admin route that lacks vertical role verification.',
  },
  'ch01-checkout-workflow': {
    topic: 'business-logic',
    difficulty: 'practitioner',
    titleEn: 'Skipping payment validation in a multi-step checkout',
    summary:
      'Complete an order by submitting the final workflow step without satisfying the prior state transition.',
  },
};

export const SECURITY_TOPICS: SecurityTopic[] = [
  {
    slug: 'access-control',
    title: 'Access control',
    standardRef: 'OWASP A01 · API1 / API5',
    summary:
      'Horizontal and vertical authorization flaws, direct object references (IDOR), mass assignment, and missing role checks.',
    roadmapLabs: [
      {
        id: 'ch01-orders-idor',
        title: 'Insecure direct object reference on customer orders',
        difficulty: 'apprentice',
        summary:
          'Read another customer order when the backend verifies record existence but not ownership.',
      },
      {
        id: 'ch01-profile-mass-assign',
        title: 'Privilege escalation via profile mass assignment',
        difficulty: 'apprentice',
        summary:
          'Overwrite privileged account attributes when request bodies are merged directly into models.',
      },
      {
        id: 'ch01-admin-access',
        title: 'Unprotected administrative action behind hidden navigation',
        difficulty: 'practitioner',
        summary: 'Invoke a privileged management route that relies solely on UI obscurity.',
      },
      {
        id: 'ch01-method-override-authz',
        title: 'Bypassing method-based access controls',
        difficulty: 'practitioner',
        summary:
          'Reach a restricted action when authorization middleware checks only specific HTTP verbs.',
      },
    ],
  },
  {
    slug: 'sql-injection',
    title: 'SQL injection',
    standardRef: 'OWASP A03 · WSTG-INPV-05',
    summary:
      'Untrusted input concatenated into relational queries, from filter bypass and UNION extraction to blind timing inference.',
    roadmapLabs: [
      {
        id: 'ch03-sqli-filter',
        title: 'SQL injection in a catalog filter exposing hidden items',
        difficulty: 'apprentice',
        summary:
          'Manipulate a query predicate built with string concatenation to return unpublished records.',
      },
      {
        id: 'ch03-sqli-login',
        title: 'Authentication bypass via SQL injection',
        difficulty: 'apprentice',
        summary: 'Sign in without a valid password by altering the credential lookup query.',
      },
      {
        id: 'ch03-sqli-union',
        title: 'Cross-table data extraction with UNION queries',
        difficulty: 'practitioner',
        summary:
          'Determine column structure and read records from another table in the same database.',
      },
      {
        id: 'ch03-sqli-blind-bool',
        title: 'Blind SQL injection via conditional responses',
        difficulty: 'practitioner',
        summary: 'Infer secret values bit by bit from subtle differences in application output.',
      },
      {
        id: 'ch03-sqli-blind-time',
        title: 'Blind SQL injection using time delays',
        difficulty: 'expert',
        summary:
          'Extract hidden records when responses are identical by triggering conditional query delays.',
      },
    ],
  },
  {
    slug: 'xss',
    title: 'Cross-site scripting (XSS)',
    standardRef: 'OWASP A03 · WSTG-CLNT-01',
    summary:
      'Injecting client-side script across HTML, attribute, JavaScript, and DOM contexts, plus CSP hardening and bypasses.',
    roadmapLabs: [
      {
        id: 'ch04-xss-reflected',
        title: 'Reflected XSS in an unescaped search query',
        difficulty: 'apprentice',
        summary: 'Trigger script execution when query output is written raw into HTML.',
      },
      {
        id: 'ch04-xss-stored',
        title: 'Stored XSS in user comments',
        difficulty: 'apprentice',
        summary: 'Persist untrusted markup rendered to subsequent visitors in the same origin.',
      },
      {
        id: 'ch04-xss-dom',
        title: 'DOM-based XSS via unsafe HTML sink',
        difficulty: 'practitioner',
        summary: 'Trace client-side source-to-sink data flow leading to script execution.',
      },
      {
        id: 'ch04-xss-csp-bypass',
        title: 'Bypassing a misconfigured Content Security Policy',
        difficulty: 'expert',
        summary: 'Identify permissive script sources or gadget endpoints that weaken a CSP policy.',
      },
    ],
  },
  {
    slug: 'csrf',
    title: 'Cross-site request forgery (CSRF)',
    standardRef: 'WSTG-SESS-05 · CWE-352',
    summary:
      'Forcing authenticated browsers to perform state-changing requests via missing tokens, flawed validation, or SameSite gaps.',
    roadmapLabs: [
      {
        id: 'ch04-csrf-basic',
        title: 'State-changing action without CSRF protection',
        difficulty: 'apprentice',
        summary: 'Submit a cross-origin request when cookies alone authorize a sensitive update.',
      },
      {
        id: 'ch04-csrf-token-scope',
        title: 'CSRF token not bound to user session',
        difficulty: 'practitioner',
        summary: 'Reuse a valid token from another session to bypass anti-CSRF checks.',
      },
      {
        id: 'ch04-csrf-samesite',
        title: 'SameSite Lax bypass via HTTP method override',
        difficulty: 'practitioner',
        summary:
          'Trigger a state change through a top-level navigation combined with method overriding.',
      },
    ],
  },
  {
    slug: 'clickjacking',
    title: 'Clickjacking',
    standardRef: 'WSTG-CLNT-09 · CWE-1021',
    summary:
      'UI redressing attacks when sensitive pages omit X-Frame-Options or CSP frame-ancestors.',
    roadmapLabs: [
      {
        id: 'ch04-clickjack-basic',
        title: 'Framing an account action protected only by CSRF tokens',
        difficulty: 'apprentice',
        summary: 'Overlay a transparent iframe over a decoy button when framing is unrestricted.',
      },
      {
        id: 'ch04-clickjack-prefill',
        title: 'Clickjacking with URL-prefilled form inputs',
        difficulty: 'practitioner',
        summary: 'Combine pre-populated query fields with UI framing to submit targeted values.',
      },
    ],
  },
  {
    slug: 'dom-based',
    title: 'DOM-based vulnerabilities',
    standardRef: 'WSTG-CLNT-01..12',
    summary:
      'Client-side source-to-sink bugs including postMessage origin checks, open redirects, cookie tampering, and DOM clobbering.',
    roadmapLabs: [
      {
        id: 'ch04-dom-postmessage',
        title: 'Missing origin check in window.postMessage listener',
        difficulty: 'practitioner',
        summary: 'Send crafted cross-window messages to a receiver that trusts any origin.',
      },
      {
        id: 'ch04-dom-open-redirect',
        title: 'DOM-based open redirection',
        difficulty: 'practitioner',
        summary: 'Redirect users to an arbitrary destination via unsanitized location parameters.',
      },
      {
        id: 'ch04-dom-clobbering',
        title: 'DOM clobbering to override global configuration',
        difficulty: 'expert',
        summary:
          'Shadow JavaScript lookup properties using named HTML elements to alter runtime behavior.',
      },
    ],
  },
  {
    slug: 'cors',
    title: 'Cross-origin resource sharing (CORS)',
    standardRef: 'WSTG-CLNT-07 · CWE-942',
    summary:
      'Overly permissive Access-Control-Allow-Origin policies that expose authenticated API responses across origins.',
    roadmapLabs: [
      {
        id: 'ch04-cors-reflect',
        title: 'Arbitrary origin reflection with credentials enabled',
        difficulty: 'apprentice',
        summary:
          'Read authenticated data from another origin when the server mirrors the Origin header.',
      },
      {
        id: 'ch04-cors-null',
        title: 'Trusted null origin misconfiguration',
        difficulty: 'practitioner',
        summary: 'Exfiltrate protected API data from a sandboxed iframe with a null origin.',
      },
    ],
  },
  {
    slug: 'authentication',
    title: 'Authentication & sessions',
    standardRef: 'OWASP A07 · WSTG-ATHN / SESS',
    summary:
      'Account enumeration, session fixation, broken brute-force limits, MFA bypasses, and flawed password reset flows.',
    roadmapLabs: [
      {
        id: 'ch02-session-fixation',
        title: 'Session fixation without identifier rotation on login',
        difficulty: 'apprentice',
        summary: 'Reuse a pre-authenticated session token after login fails to issue a fresh ID.',
      },
      {
        id: 'ch02-mfa-bypass',
        title: 'Bypassing two-factor authentication via premature session grant',
        difficulty: 'apprentice',
        summary:
          'Access protected routes directly after password verification without finishing 2FA.',
      },
      {
        id: 'ch02-reset-logic',
        title: 'Broken password reset token binding',
        difficulty: 'practitioner',
        summary: 'Reset another account when the reset token is not bound to the target user ID.',
      },
    ],
  },
  {
    slug: 'jwt',
    title: 'JWT & signed tokens',
    standardRef: 'WSTG-SESS-10 · RFC 8725',
    summary:
      'Token verification flaws including unsigned tokens, weak HMAC secrets, header parameter injection, and algorithm confusion.',
    roadmapLabs: [
      {
        id: 'ch02-jwt-unverified',
        title: 'JWT acceptance with unverified signature',
        difficulty: 'apprentice',
        summary: 'Modify session claims when the server decodes a token without verifying it.',
      },
      {
        id: 'ch02-jwt-weak-secret',
        title: 'Forging a JWT signed with a weak HMAC secret',
        difficulty: 'practitioner',
        summary: 'Recover a low-entropy signing secret and resign modified claims.',
      },
      {
        id: 'ch02-jwt-alg-confusion',
        title: 'JWT algorithm confusion between RS256 and HS256',
        difficulty: 'expert',
        summary:
          'Sign a symmetric token using an exposed asymmetric public key when algorithms are not pinned.',
      },
    ],
  },
  {
    slug: 'oauth',
    title: 'OAuth 2.0 & OIDC',
    standardRef: 'RFC 9700 · WSTG-ATHN',
    summary:
      'Authorization code interception, missing state CSRF protection, loose redirect_uri matching, and account linking flaws.',
    roadmapLabs: [
      {
        id: 'ch02-oauth-state',
        title: 'Forced account linking via missing OAuth state parameter',
        difficulty: 'practitioner',
        summary: 'Attach an attacker identity to a victim session during an unprotected callback.',
      },
      {
        id: 'ch02-oauth-redirect',
        title: 'Authorization code theft via loose redirect_uri validation',
        difficulty: 'practitioner',
        summary: 'Redirect a valid authorization code to an unintended endpoint.',
      },
    ],
  },
  {
    slug: 'business-logic',
    title: 'Business logic vulnerabilities',
    standardRef: 'WSTG-BUSL · OWASP API6',
    summary:
      'Client-side price trust, workflow step skipping, state machine flaws, and edge-case numeric handling.',
    roadmapLabs: [
      {
        id: 'ch01-checkout-workflow',
        title: 'Skipping payment validation in a multi-step checkout',
        difficulty: 'practitioner',
        summary:
          'Trigger order fulfillment without passing through required server-side state checks.',
      },
      {
        id: 'ch01-price-trust',
        title: 'Excessive trust in client-supplied item totals',
        difficulty: 'apprentice',
        summary:
          'Purchase an item at an unintended price when the server trusts client-calculated values.',
      },
      {
        id: 'ch01-coupon-loop',
        title: 'Infinite credit loop via inconsistent refund rules',
        difficulty: 'practitioner',
        summary: 'Exploit mismatched discount and refund logic to grow store balance.',
      },
    ],
  },
  {
    slug: 'race-conditions',
    title: 'Race conditions',
    standardRef: 'CWE-362 · WSTG-BUSL',
    summary:
      'Concurrency windows (TOCTOU) allowing limit overruns, rate-limit bypasses, and multi-endpoint state collisions.',
    roadmapLabs: [
      {
        id: 'ch02-race-coupon',
        title: 'Single-use coupon redeemed multiple times via concurrency',
        difficulty: 'apprentice',
        summary:
          'Send parallel requests during the check-then-update window on a one-time voucher.',
      },
      {
        id: 'ch02-race-multi-endpoint',
        title: 'Multi-endpoint cart mutation during checkout',
        difficulty: 'practitioner',
        summary: 'Alter cart contents concurrently while payment validation is executing.',
      },
    ],
  },
  {
    slug: 'ssrf',
    title: 'Server-side request forgery (SSRF)',
    standardRef: 'OWASP A10 · API7',
    summary:
      'Coercing backend HTTP clients to reach internal loopback services, private networks, or cloud metadata endpoints.',
    roadmapLabs: [
      {
        id: 'ch03-ssrf-localhost',
        title: 'Basic SSRF reaching an internal admin service',
        difficulty: 'apprentice',
        summary: 'Point a stock-check URL parameter at an internal-only management endpoint.',
      },
      {
        id: 'ch03-ssrf-filter-bypass',
        title: 'Bypassing a blocklist-based SSRF filter',
        difficulty: 'practitioner',
        summary: 'Reach an internal host despite naive string-based URL filtering.',
      },
      {
        id: 'ch03-ssrf-redirect',
        title: 'SSRF via chained open redirect',
        difficulty: 'practitioner',
        summary:
          'Follow an allowed internal URL that redirects the backend HTTP client to a restricted target.',
      },
    ],
  },
  {
    slug: 'ssti',
    title: 'Server-side template injection (SSTI)',
    standardRef: 'WSTG-INPV-18 · CWE-1336',
    summary:
      'User input compiled directly as template syntax instead of passed as safe context variables.',
    roadmapLabs: [
      {
        id: 'ch03-ssti-basic',
        title: 'Expression evaluation in a server-rendered message template',
        difficulty: 'practitioner',
        summary:
          'Detect and evaluate template expressions when user input is merged into a layout.',
      },
      {
        id: 'ch03-ssti-sandbox',
        title: 'Escaping a restricted template environment',
        difficulty: 'expert',
        summary: 'Traverse exposed context objects inside a hardened template engine.',
      },
    ],
  },
  {
    slug: 'os-command-injection',
    title: 'OS command injection',
    standardRef: 'OWASP A03 · WSTG-INPV-12',
    summary:
      'Executing unintended operating system commands when input is passed through a shell interpreter.',
    roadmapLabs: [
      {
        id: 'ch03-cmdi-simple',
        title: 'Direct command injection in a diagnostics utility',
        difficulty: 'apprentice',
        summary: 'Inject a shell command where user input is concatenated into a shell invocation.',
      },
      {
        id: 'ch03-cmdi-blind',
        title: 'Blind OS command injection with output redirection',
        difficulty: 'practitioner',
        summary:
          'Confirm execution and retrieve output when stdout is not returned in the HTTP response.',
      },
    ],
  },
  {
    slug: 'xxe',
    title: 'XML external entity (XXE)',
    standardRef: 'WSTG-INPV-07 · CWE-611',
    summary:
      'Misconfigured XML parsers resolving external entities to read local files, trigger SSRF, or leak data out-of-band.',
    roadmapLabs: [
      {
        id: 'ch03-xxe-files',
        title: 'Local file retrieval via external XML entity',
        difficulty: 'apprentice',
        summary: 'Define an external DTD entity in an XML payload processed by an unsafe parser.',
      },
      {
        id: 'ch03-xxe-xinclude',
        title: 'File disclosure through XInclude in embedded XML',
        difficulty: 'practitioner',
        summary: 'Trigger XInclude resolution when you only control a nested XML field.',
      },
    ],
  },
  {
    slug: 'path-traversal',
    title: 'Path traversal',
    standardRef: 'OWASP A01 · WSTG-ATHZ-01',
    summary:
      'Escaping intended storage roots due to missing canonicalization, symlink checks, or flawed prefix validation.',
    roadmapLabs: [
      {
        id: 'ch05-path-simple',
        title: 'Reading arbitrary files through a product image endpoint',
        difficulty: 'apprentice',
        summary: 'Traverse outside the public asset directory using relative path segments.',
      },
      {
        id: 'ch05-path-filter',
        title: 'Bypassing non-recursive path traversal sanitization',
        difficulty: 'practitioner',
        summary: 'Evade a single-pass string stripper that fails to canonicalize resolved paths.',
      },
    ],
  },
  {
    slug: 'file-upload',
    title: 'File upload vulnerabilities',
    standardRef: 'WSTG-BUSL-08 · CWE-434',
    summary:
      'Weak MIME checks, extension blocklists, path traversal in filenames, and serving uploaded files from executable origins.',
    roadmapLabs: [
      {
        id: 'ch05-upload-mime',
        title: 'Bypassing Content-Type upload validation',
        difficulty: 'apprentice',
        summary:
          'Upload an unexpected file type when only the client-supplied MIME header is checked.',
      },
      {
        id: 'ch05-upload-polyglot',
        title: 'Bypassing image verification with a polyglot payload',
        difficulty: 'practitioner',
        summary: 'Pass magic-byte inspection while embedding executable content.',
      },
    ],
  },
  {
    slug: 'insecure-deserialization',
    title: 'Insecure deserialization',
    standardRef: 'OWASP A08 · CWE-502',
    summary:
      'Tampering with serialized session objects, type juggling, and unsafe object graph reconstruction.',
    roadmapLabs: [
      {
        id: 'ch03-deser-cookie',
        title: 'Privilege escalation via unsigned serialized session object',
        difficulty: 'apprentice',
        summary: 'Modify fields inside a serialized cookie lacking integrity verification.',
      },
      {
        id: 'ch03-deser-gadgets',
        title: 'Chaining runtime gadgets during untrusted deserialization',
        difficulty: 'expert',
        summary: 'Trigger unintended side effects using classes already loaded by the application.',
      },
    ],
  },
  {
    slug: 'nosql-injection',
    title: 'NoSQL injection',
    standardRef: 'OWASP A03 · WSTG-INPV-05',
    summary:
      'Injecting document-store query operators when JSON request payloads are passed directly to database filters.',
    roadmapLabs: [
      {
        id: 'ch03-nosql-auth',
        title: 'Authentication bypass via NoSQL query operators',
        difficulty: 'apprentice',
        summary: 'Pass operator objects instead of primitive strings into a login filter.',
      },
      {
        id: 'ch03-nosql-extract',
        title: 'Extracting hidden document fields with blind NoSQL queries',
        difficulty: 'practitioner',
        summary: 'Enumerate unknown schema fields and values using regex operator queries.',
      },
    ],
  },
  {
    slug: 'graphql',
    title: 'GraphQL API security',
    standardRef: 'OWASP API1 / API3 / API4',
    summary:
      'Field-level authorization gaps across nested relations, exposed introspection, and query batching or alias abuse.',
    roadmapLabs: [
      {
        id: 'ch05-graphql-private',
        title: 'Accessing private records via nested GraphQL resolvers',
        difficulty: 'apprentice',
        summary: 'Query an unauthorized object by traversing an alternate graph relationship.',
      },
      {
        id: 'ch05-graphql-rate',
        title: 'Bypassing GraphQL rate limits using query aliases',
        difficulty: 'practitioner',
        summary:
          'Pack multiple operations into a single HTTP request to evade request-count limits.',
      },
    ],
  },
  {
    slug: 'api-testing',
    title: 'REST API security',
    standardRef: 'OWASP API Security Top 10',
    summary:
      'Hidden or deprecated endpoints, excessive data exposure, and server-side parameter pollution.',
    roadmapLabs: [
      {
        id: 'ch05-api-docs',
        title: 'Discovering undocumented operations from API metadata',
        difficulty: 'apprentice',
        summary: 'Inspect exposed API schemas to locate unprotected administrative endpoints.',
      },
      {
        id: 'ch05-api-sspp',
        title: 'Server-side parameter pollution in internal API calls',
        difficulty: 'practitioner',
        summary:
          'Inject extra query parameters into a backend service request through unencoded input.',
      },
    ],
  },
  {
    slug: 'request-smuggling',
    title: 'HTTP request smuggling',
    standardRef: 'WSTG-INPV-15 · CWE-444',
    summary:
      'Proxy and backend framing disagreements (CL.TE, TE.CL, HTTP/2 downgrade) causing request queue desynchronization.',
    roadmapLabs: [
      {
        id: 'ch05-smuggle-clte',
        title: 'Confirming a CL.TE desynchronization via differential responses',
        difficulty: 'practitioner',
        summary: 'Detect inconsistent Content-Length and Transfer-Encoding parsing between hops.',
      },
      {
        id: 'ch05-smuggle-h2',
        title: 'Access control bypass via HTTP/2 request tunnelling',
        difficulty: 'expert',
        summary: 'Inject a smuggled internal request through an HTTP/2-to-HTTP/1.1 proxy.',
      },
    ],
  },
  {
    slug: 'host-header',
    title: 'HTTP Host header attacks',
    standardRef: 'WSTG-CONF · CWE-644',
    summary:
      'Password reset link poisoning, Host-based auth bypasses, and routing-based SSRF via untrusted Host headers.',
    roadmapLabs: [
      {
        id: 'ch05-host-reset',
        title: 'Password reset link poisoning via Host header',
        difficulty: 'apprentice',
        summary:
          'Redirect a generated password reset link to an external host by manipulating request headers.',
      },
      {
        id: 'ch05-host-routing',
        title: 'Routing-based SSRF through ambiguous Host headers',
        difficulty: 'practitioner',
        summary: 'Abuse reverse proxy routing logic to reach internal-only backend virtual hosts.',
      },
    ],
  },
  {
    slug: 'web-cache',
    title: 'Web cache poisoning & deception',
    standardRef: 'WSTG-CONF · CWE-525',
    summary:
      'Manipulating unkeyed inputs to poison shared responses or exploiting path delimiter mismatches to cache private data.',
    roadmapLabs: [
      {
        id: 'ch04-cache-poison',
        title: 'Web cache poisoning via an unkeyed header',
        difficulty: 'practitioner',
        summary: 'Inject a response modification stored for subsequent visitors on a cached route.',
      },
      {
        id: 'ch04-cache-deception',
        title: 'Web cache deception via path delimiter discrepancy',
        difficulty: 'practitioner',
        summary:
          'Cause an authenticated profile page to be cached as a static asset due to parser mismatch.',
      },
    ],
  },
  {
    slug: 'prototype-pollution',
    title: 'Prototype pollution',
    standardRef: 'CWE-1321 · JS Security',
    summary:
      'Tampering with JavaScript Object.prototype chains in client browsers and Node.js servers to reach security gadgets.',
    roadmapLabs: [
      {
        id: 'ch04-proto-client',
        title: 'DOM XSS via client-side prototype pollution',
        difficulty: 'practitioner',
        summary: 'Pollute Object.prototype through a URL parser and trigger a downstream DOM sink.',
      },
      {
        id: 'ch04-proto-server',
        title: 'Privilege escalation via server-side prototype pollution',
        difficulty: 'expert',
        summary: 'Influence server authorization checks by polluting inherited object properties.',
      },
    ],
  },
  {
    slug: 'websockets',
    title: 'WebSockets security',
    standardRef: 'WSTG-CLNT-10',
    summary:
      'Cross-Site WebSocket Hijacking (CSWSH), missing Origin validation on handshakes, and message-level input flaws.',
    roadmapLabs: [
      {
        id: 'ch04-ws-message',
        title: 'Manipulating WebSocket messages to bypass client filtering',
        difficulty: 'apprentice',
        summary: 'Intercept and modify live WebSocket frames sent to a chat backend.',
      },
      {
        id: 'ch04-ws-cswsh',
        title: 'Cross-site WebSocket hijacking without Origin validation',
        difficulty: 'practitioner',
        summary: 'Open an authenticated WebSocket channel from an untrusted origin.',
      },
    ],
  },
  {
    slug: 'information-disclosure',
    title: 'Information disclosure',
    standardRef: 'WSTG-ERRH · WSTG-INFO',
    summary:
      'Leaking stack traces, debug panels, backup archives, and version control metadata that expose secrets or internals.',
    roadmapLabs: [
      {
        id: 'ch01-info-errors',
        title: 'Sensitive internals leaked via verbose error traces',
        difficulty: 'apprentice',
        summary: 'Trigger unhandled exceptions that reveal internal versions and hidden routes.',
      },
      {
        id: 'ch01-info-vcs',
        title: 'Credential exposure in publicly served repository history',
        difficulty: 'practitioner',
        summary: 'Inspect exposed version control metadata to recover deleted configuration data.',
      },
    ],
  },
  {
    slug: 'cryptography',
    title: 'Cryptography & secrets hygiene',
    standardRef: 'OWASP A02 · WSTG-CRYP',
    summary:
      'Predictable tokens, insecure hashing, padding oracles, and weak key derivation or rotation practices.',
    roadmapLabs: [
      {
        id: 'ch02-crypto-weak-token',
        title: 'Predicting password reset tokens generated from weak PRNG',
        difficulty: 'practitioner',
        summary: 'Analyze non-cryptographic token generation to forge another user reset link.',
      },
    ],
  },
  {
    slug: 'llm-security',
    title: 'Web LLM & AI agent attacks',
    standardRef: 'OWASP LLM Top 10 (2026)',
    summary:
      'Prompt injection, indirect prompt injection, excessive tool agency, sensitive context exposure, and insecure output handling.',
    roadmapLabs: [
      {
        id: 'ch06-llm-agency',
        title: 'Exploiting an LLM support assistant with excessive agency',
        difficulty: 'apprentice',
        summary: 'Coerce an AI assistant into calling an over-privileged internal tool.',
      },
      {
        id: 'ch06-llm-indirect',
        title: 'Indirect prompt injection via untrusted product reviews',
        difficulty: 'practitioner',
        summary: 'Embed hidden instructions in stored content read by an autonomous agent.',
      },
      {
        id: 'ch06-llm-output',
        title: 'Insecure LLM output handling leading to stored XSS',
        difficulty: 'expert',
        summary: 'Cause model-generated markup to render unsanitized in another user browser.',
      },
    ],
  },
  {
    slug: 'mcp-security',
    title: 'MCP server vulnerabilities',
    standardRef: 'Agent & Tool Protocol Security',
    summary:
      'Tool input injection, broken authorization on hidden MCP tools, fail-open authentication, and OAuth client registration bugs.',
    roadmapLabs: [
      {
        id: 'ch06-mcp-authz',
        title: 'Broken access control on a hidden MCP server tool',
        difficulty: 'apprentice',
        summary: 'Invoke an unlisted MCP tool that lacks server-side permission checks.',
      },
      {
        id: 'ch06-mcp-sqli',
        title: 'SQL injection inside an MCP tool parameter',
        difficulty: 'practitioner',
        summary: 'Pass untrusted arguments to a database-backed MCP tool lacking parameterization.',
      },
      {
        id: 'ch06-mcp-oauth',
        title: 'MCP OAuth takeover via dynamic client registration',
        difficulty: 'expert',
        summary: 'Abuse unvalidated dynamic client metadata during an MCP OAuth flow.',
      },
    ],
  },
];

export function getTopicForLab(lab: { id: string; tags?: string[] }): {
  topic: SecurityTopic;
  difficulty: Difficulty;
  titleEn?: string;
  summary?: string;
} {
  const mapped = LAB_TOPIC_MAP[lab.id];
  if (mapped) {
    const found = SECURITY_TOPICS.find((t) => t.slug === mapped.topic) ?? SECURITY_TOPICS[0]!;
    return {
      topic: found,
      difficulty: mapped.difficulty,
      titleEn: mapped.titleEn,
      summary: mapped.summary,
    };
  }
  const tagText = (lab.tags ?? []).join(' ').toLowerCase();
  const byTag = SECURITY_TOPICS.find(
    (t) =>
      tagText.includes(t.slug) ||
      tagText.includes(t.title.toLowerCase()) ||
      (t.slug === 'access-control' && (tagText.includes('idor') || tagText.includes('access'))),
  );
  return { topic: byTag ?? SECURITY_TOPICS[0]!, difficulty: 'apprentice' };
}

export function mergeTopicsWithLiveLabs(liveLabs: LabSummary[]): TopicSection[] {
  const liveById = new Map<string, LabSummary>(liveLabs.map((l) => [l.id, l]));
  const usedLiveIds = new Set<string>();

  const sections: TopicSection[] = SECURITY_TOPICS.map((topic) => {
    const entries: TopicLabEntry[] = topic.roadmapLabs.map((item) => {
      const live = liveById.get(item.id);
      if (live) {
        usedLiveIds.add(live.id);
        return {
          id: live.id,
          title: item.title,
          difficulty: item.difficulty,
          summary: item.summary,
          live: true,
          solved: live.solved,
          started: live.started,
          tags: live.tags,
        };
      }
      return {
        id: item.id,
        title: item.title,
        difficulty: item.difficulty,
        summary: item.summary,
        live: false,
        solved: false,
        started: false,
        tags: [],
      };
    });

    return {
      slug: topic.slug,
      title: topic.title,
      standardRef: topic.standardRef,
      summary: topic.summary,
      labs: entries,
      liveCount: entries.filter((e) => e.live).length,
      solvedCount: entries.filter((e) => e.solved).length,
    };
  });

  for (const live of liveLabs) {
    if (usedLiveIds.has(live.id)) continue;
    const { topic, difficulty, titleEn, summary } = getTopicForLab(live);
    const sec = sections.find((s) => s.slug === topic.slug) ?? sections[0]!;
    sec.labs.unshift({
      id: live.id,
      title: titleEn ?? live.title,
      difficulty,
      summary: summary ?? 'Hands-on vulnerable application with an isolated per-user flag.',
      live: true,
      solved: live.solved,
      started: live.started,
      tags: live.tags,
    });
    sec.liveCount += 1;
    if (live.solved) sec.solvedCount += 1;
  }

  return sections;
}
