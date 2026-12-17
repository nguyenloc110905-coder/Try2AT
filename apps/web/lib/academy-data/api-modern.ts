import type { AcademyTopicContent } from '../academy-types';

export const API_MODERN_TOPICS: AcademyTopicContent[] = [
  {
    slug: 'graphql',
    title: 'GraphQL API security',
    category: 'API & Modern Architecture',
    estimatedReadMinutes: 8,
    cweIds: ['CWE-639', 'CWE-400', 'CWE-200'],
    owaspRef: 'OWASP API1 / API3 / API4',
    summary:
      'Harden GraphQL schemas with resolver-level authorization, query depth/complexity budgets, alias/batching limits, and production introspection controls.',
    keyTakeaways: [
      'Authorization must live inside the domain/business layer or every field resolver—not just on top-level root queries.',
      'GraphQL aliases and query batching can pack hundreds of mutations into a single HTTP request, bypassing naive per-HTTP-request rate limits.',
      'Enforce maximum query depth, cost/complexity budgets, persisted queries, and disable introspection in production where unnecessary.',
    ],
    sections: [
      {
        id: 'resolver-authz',
        heading: 'Enforcing object and field authorization across graph edges',
        bodyParagraphs: [
          'Because GraphQL exposes a connected graph of types, the same sensitive object (such as a User or Invoice) can often be reached through multiple relationships—for example via an Order, Organization, or Comment resolver. Protecting only the root query.user(id) leaves nested paths wide open.',
          'Place authorization enforcement in the domain service layer invoked by every resolver, and apply explicit field-level guards for private attributes like email, billing info, or internal notes.',
        ],
        callout: {
          variant: 'warning',
          title: 'Disabling introspection is hygiene, not authorization',
          text: 'Turning off __schema introspection in production reduces reconnaissance surface, but field suggestions and client bundles still reveal schema structure. Every resolver must enforce auth independently.',
        },
      },
      {
        id: 'complexity-and-aliases',
        heading: 'Bounding query depth, aliases, and execution cost',
        bodyParagraphs: [
          'A single HTTP POST to /graphql can request deeply nested circular relations (user -> friends -> friends -> posts) or repeat a login/OTP mutation 50 times using GraphQL aliases in one request.',
          'Configure AST validation rules before execution to cap maximum query depth, maximum alias count, and total weighted query complexity, and apply operation-level rate limiting per mutation invocation rather than only per HTTP request.',
        ],
      },
      {
        id: 'persisted-operations',
        heading: 'Hardening production with persisted queries and clean errors',
        bodyParagraphs: [
          'For first-party frontends, adopt Trusted Documents (allowlisted persisted query hashes) so production servers only execute queries generated at build time by your application.',
          'Mask unexpected resolver exceptions in production responses and disable field-name typo suggestions so internal schema details are not leaked.',
        ],
        callout: {
          variant: 'defense',
          title: 'Cost-based rate limiting + Trusted Documents',
          text: 'Limiting both query complexity and alias counts prevents resource exhaustion and credential-stuffing amplification.',
        },
      },
    ],
    diagramType: 'api-gateway',
    diagramCaption:
      'AST depth/alias validators and domain-layer authorization guards protect every GraphQL resolver path.',
    codeDiff: {
      language: 'typescript',
      title: 'GraphQL resolver authorization and alias/depth guard',
      vulnerableLabel: 'Anti-pattern: Unchecked nested resolver and unlimited query depth',
      secureLabel: 'Secure: Domain-scoped authorization + AST depth/alias limits',
      vulnerableCode: `const resolvers = {
  Organization: {
    invoices: (org: Org) => db.invoices.findByOrg(org.id),
  },
};`,
      secureCode: `const resolvers = {
  Organization: {
    invoices: async (org: Org, _args: unknown, ctx: GraphQLContext) => {
      if (!ctx.user) throw new GraphQLError('Unauthenticated', { extensions: { code: 'UNAUTHENTICATED' } });
      const allowed = await authz.canReadOrgBilling(ctx.user.id, org.id);
      if (!allowed) throw new GraphQLError('Forbidden', { extensions: { code: 'FORBIDDEN' } });
      return db.invoices.findByOrg(org.id, { limit: 50 });
    },
  },
};

// Configure validationRules: [depthLimit(6), maxAliases(5), complexityLimit(250)]`,
      explanation:
        'Enforcing billing permission inside the nested resolver protects invoices regardless of how the graph was traversed, while AST validation caps query depth, alias amplification, and cost.',
    },
    quiz: [
      {
        id: 'gql-q1',
        question:
          'How can GraphQL query aliases bypass a standard per-HTTP-request rate limiter on a login or OTP mutation?',
        options: [
          'Aliases change the HTTP method from POST to GET.',
          'A single HTTP request can execute dozens of aliased mutation calls in one round trip while counting as only 1 HTTP request.',
          'Aliases disable TLS encryption.',
          'Aliases automatically clear session cookies.',
        ],
        correctIndex: 1,
        explanation:
          'Without alias limits or per-operation rate limiting, multiple aliased operations pack into one HTTP request.',
      },
      {
        id: 'gql-q2',
        question: 'Where should authorization checks live in a secure GraphQL architecture?',
        options: [
          'Only in the frontend React Apollo client.',
          'Only on top-level Query fields.',
          'Inside the shared domain/service layer called by every root and nested resolver.',
          'Only in the schema introspection config.',
        ],
        correctIndex: 2,
        explanation:
          'Domain-layer checks guarantee consistent authorization no matter which nested graph edge accesses a resource.',
      },
    ],
    defenseChecklist: [
      'Authorization is enforced in the domain layer across both root and nested field resolvers.',
      'AST validation rules cap maximum query depth, alias count, and weighted complexity.',
      'Rate limiting accounts for per-operation / per-mutation cost, not only raw HTTP requests.',
      'Introspection and field-suggestion hints are disabled in production where not required.',
      'First-party clients use persisted allowlisted queries (Trusted Documents) where feasible.',
    ],
  },
  {
    slug: 'api-testing',
    title: 'REST API security',
    category: 'API & Modern Architecture',
    estimatedReadMinutes: 8,
    cweIds: ['CWE-285', 'CWE-213', 'CWE-235'],
    owaspRef: 'OWASP API Security Top 10',
    summary:
      'Protect REST APIs against shadow endpoints, excessive data exposure, and server-side parameter pollution through schema-first contracts, explicit response DTOs, and strict upstream encoding.',
    keyTakeaways: [
      'Inventory and retire deprecated API versions (v1/beta) and restrict internal OpenAPI/Swagger specs from public exposure.',
      'Map database entities to explicit response DTOs so internal flags, password hashes, or PII never leak in JSON payloads.',
      'Prevent server-side parameter pollution (SSPP) by building upstream backend URLs with URLSearchParams rather than raw string concatenation.',
    ],
    sections: [
      {
        id: 'inventory-and-contracts',
        heading: 'Eliminating shadow endpoints and undocumented admin routes',
        bodyParagraphs: [
          'Modern APIs evolve rapidly, leaving behind legacy v1 routes, debug endpoints, or administrative operations documented in publicly exposed OpenAPI/Swagger JSON files. Attackers routinely inspect exposed schemas or probe versioned paths to locate routes missing newer authentication or rate-limiting middleware.',
          'Maintain a single source-of-truth OpenAPI contract enforced at the API gateway, require authentication on internal API documentation, and decommission retired versions completely.',
        ],
        callout: {
          variant: 'warning',
          title: 'Never serialize raw ORM models in API responses',
          text: 'Returning res.json(userRecord) exposes every column added in future migrations—such as resetTokenHash, internalNotes, or role flags—directly to API consumers.',
        },
      },
      {
        id: 'response-dto-filtering',
        heading: 'Preventing excessive data exposure (OWASP API3)',
        bodyParagraphs: [
          'Relying on the frontend UI to hide sensitive JSON fields does not protect API data. Always map database rows through explicit response serializer functions (or Zod output schemas) that whitelist only the exact public properties required by that endpoint.',
          'Combine output DTOs with strict input schemas and explicit HTTP method/Content-Type enforcement.',
        ],
      },
      {
        id: 'sspp-prevention',
        heading: 'Stopping server-side parameter pollution (SSPP)',
        bodyParagraphs: [
          'When a public API gateway forwards user input into an internal microservice URL via string concatenation (e.g., `/internal/users?name=${q}`), characters like "&" or "#" in the input can inject extra query parameters or truncate trailing parameters.',
          'Always construct internal service URLs with `new URL()` and `url.searchParams.set()` (or structured JSON POST bodies) so user input is properly percent-encoded and never alters internal query structure.',
        ],
        callout: {
          variant: 'defense',
          title: 'Use URLSearchParams and encodeURIComponent for all internal calls',
          text: 'Treating internal microservice requests with strict structured parameter builders prevents query/path parameter injection.',
        },
      },
    ],
    diagramType: 'api-gateway',
    diagramCaption:
      'API gateways validate contracts, serialize explicit response DTOs, and encode parameters safely before calling internal services.',
    codeDiff: {
      language: 'typescript',
      title: 'Preventing SSPP and excessive data exposure in an API proxy handler',
      vulnerableLabel: 'Anti-pattern: Raw URL concatenation + returning full user row',
      secureLabel: 'Secure: URLSearchParams encoding + explicit public DTO projection',
      vulnerableCode: `app.get('/api/directory', requireAuth, async (req, res) => {
  const query = String(req.query.q ?? '');
  const upstream = await fetch(\`http://directory.internal/search?q=\${query}&scope=public\`);
  const users = await upstream.json();
  return res.json(users);
});`,
      secureCode: `app.get('/api/directory', requireAuth, async (req, res) => {
  const query = z.string().trim().min(1).max(64).parse(req.query.q);
  const target = new URL('/search', 'http://directory.internal');
  target.searchParams.set('q', query);
  target.searchParams.set('scope', 'public');

  const upstream = await fetch(target, { signal: AbortSignal.timeout(3000) });
  const rawUsers = (await upstream.json()) as Array<{ id: string; name: string; handle: string }>;
  const safeDto = rawUsers.map((u) => ({ id: u.id, name: u.name, handle: u.handle }));
  return res.json({ items: safeDto });
});`,
      explanation:
        'URLSearchParams encodes "&", "=", and "#" safely so callers cannot inject extra internal parameters or override scope=public, while explicit DTO mapping guarantees only public attributes leave the API.',
    },
    quiz: [
      {
        id: 'api-q1',
        question:
          'How does Server-Side Parameter Pollution (SSPP) occur when a backend calls an internal REST service?',
        options: [
          'The internal service uses HTTP/2.',
          'Unencoded user input containing characters like "&" or "#" is concatenated directly into an internal query string or path.',
          'The response uses gzip compression.',
          'The API enforces Content-Type: application/json.',
        ],
        correctIndex: 1,
        explanation:
          'Concatenating raw user strings into internal URLs lets special delimiters inject unintended parameters or truncate server-appended flags.',
      },
      {
        id: 'api-q2',
        question:
          'What is the most reliable way to prevent excessive data exposure in REST responses?',
        options: [
          'Filter out sensitive fields inside the browser React component.',
          'Map database rows through an explicit server-side response DTO allowlist before calling res.json().',
          'Rename sensitive fields to shorter names.',
          'Return HTTP 201 instead of HTTP 200.',
        ],
        correctIndex: 1,
        explanation:
          'Explicit server-side DTO projections ensure internal columns are never serialized onto the wire.',
      },
    ],
    defenseChecklist: [
      'All public and internal API routes are inventoried; deprecated versions and debug endpoints are retired.',
      'Internal OpenAPI/Swagger docs require authentication and are never exposed accidentally in production.',
      'Responses serialize through explicit DTO projections rather than raw ORM records.',
      'Internal HTTP calls use URLSearchParams / encodeURIComponent or structured JSON bodies (no raw URL concatenation).',
      'Strict Content-Type validation, payload size limits, and per-route rate limits are enforced.',
    ],
  },
  {
    slug: 'request-smuggling',
    title: 'HTTP request smuggling',
    category: 'API & Modern Architecture',
    estimatedReadMinutes: 9,
    cweIds: ['CWE-444'],
    owaspRef: 'WSTG-INPV-15 · CWE-444',
    summary:
      'Prevent proxy-to-backend HTTP framing desynchronization (CL.TE, TE.CL, and HTTP/2 downgrade smuggling) by running end-to-end HTTP/2 and enforcing strict RFC 9112 parsing.',
    keyTakeaways: [
      'Request smuggling occurs when a reverse proxy and origin server disagree on where one HTTP/1.1 request ends and the next begins on a reused TCP connection.',
      'Ambiguous Content-Length + Transfer-Encoding combinations, obfuscated TE headers, or unsafe HTTP/2-to-HTTP/1.1 downgrades create desynchronization.',
      'Use HTTP/2 end-to-end between proxies and backends, reject ambiguous framing headers strictly, and disable backend connection reuse where downgrade is unavoidable.',
    ],
    sections: [
      {
        id: 'framing-disagreement',
        heading: 'How HTTP/1.1 connection reuse enables request desynchronization',
        bodyParagraphs: [
          'In modern infrastructure, edge CDNs and load balancers often multiplex requests from many different users over shared persistent HTTP/1.1 connections to backend application servers. HTTP/1.1 specifies two body-length mechanisms: Content-Length (CL) and Transfer-Encoding: chunked (TE).',
          'If the frontend proxy uses one header to find the end of a request while the backend honors the other (CL.TE or TE.CL), leftover bytes from one client’s request get prepended to the next victim’s request on the shared socket—bypassing edge routing controls or hijacking headers.',
        ],
        callout: {
          variant: 'warning',
          title: 'HTTP/2-to-HTTP/1.1 downgrading is a prime modern vector',
          text: 'HTTP/2 itself uses explicit binary length-prefixed frames, eliminating framing ambiguity—until a reverse proxy downgrades HTTP/2 requests to HTTP/1.1 upstream without stripping CRLF characters or conflicting Content-Length headers.',
        },
      },
      {
        id: 'rfc9112-hygiene',
        heading: 'End-to-end HTTP/2 and strict RFC 9112 normalization',
        bodyParagraphs: [
          'The definitive architectural defense is speaking HTTP/2 end-to-end from edge proxy to origin server so request boundaries are framed natively in binary streams with zero text-delimited ambiguity.',
          'Where HTTP/1.1 remains required between hops, configure both edge and origin servers to strictly enforce RFC 9112: reject any request containing both Content-Length and Transfer-Encoding, reject duplicate conflicting Content-Length headers, reject non-standard whitespace or obfuscated Transfer-Encoding values, and close the connection on any malformed request.',
        ],
      },
      {
        id: 'proxy-backend-alignment',
        heading: 'Keeping edge proxies and application servers patched and aligned',
        bodyParagraphs: [
          'Never accept malformed header names containing spaces, underscores, or control characters (CR/LF). Keep reverse proxies (Envoy, NGINX, HAProxy, Cloudflare) and Node.js/llhttp runtimes continuously updated for strict HTTP parser hardening.',
          'Avoid relying solely on edge proxies for security-critical authorization; enforce authentication and tenant checks at the origin application too.',
        ],
        callout: {
          variant: 'defense',
          title: 'Defense in depth against desync',
          text: 'HTTP/2 end-to-end + strict RFC 9112 rejection of ambiguous framing + origin-level authentication checks.',
        },
      },
    ],
    diagramType: 'api-gateway',
    diagramCaption:
      'End-to-end HTTP/2 binary framing and strict RFC 9112 validation keep edge proxies and origins identically synchronized.',
    codeDiff: {
      language: 'typescript',
      title: 'Strict HTTP server configuration and framing sanity check',
      vulnerableLabel: 'Anti-pattern: Lenient HTTP/1.1 parsing accepting ambiguous headers',
      secureLabel: 'Secure: Strict Node.js HTTP parser + explicit framing rejection',
      vulnerableCode: `const server = http.createServer({ insecureHTTPParser: true }, app);`,
      secureCode: `const server = http.createServer(
  {
    insecureHTTPParser: false,
    rejectNonStandardBodyWrites: true,
    requestTimeout: 15_000,
    headersTimeout: 10_000,
  },
  (req, res) => {
    // Reject requests carrying both Content-Length and Transfer-Encoding
    if (req.headers['content-length'] && req.headers['transfer-encoding']) {
      res.writeHead(400, { connection: 'close' });
      res.end('Ambiguous framing headers rejected');
      return;
    }
    return app(req, res);
  },
);`,
      explanation:
        'Keeping Node.js strict HTTP parser enabled (never insecureHTTPParser: true) and closing connections with 400 on conflicting Content-Length + Transfer-Encoding prevents framing ambiguity.',
    },
    quiz: [
      {
        id: 'smug-q1',
        question:
          'What is the strongest architectural defense against HTTP request smuggling between a reverse proxy and backend?',
        options: [
          'Increasing TCP keep-alive timeouts.',
          'Using HTTP/2 end-to-end (with strict validation) so explicit binary frames replace ambiguous HTTP/1.1 text boundaries.',
          'Allowing both Content-Length and Transfer-Encoding on all requests.',
          'Enabling insecureHTTPParser on the backend server.',
        ],
        correctIndex: 1,
        explanation:
          'End-to-end HTTP/2 frames every request unambiguously in binary streams and removes HTTP/1.1 downgrade translation.',
      },
      {
        id: 'smug-q2',
        question:
          'According to RFC 9112, what should an HTTP/1.1 server do if a request arrives with BOTH Transfer-Encoding and Content-Length headers?',
        options: [
          'Average the two lengths.',
          'Reject the request with 400 Bad Request and close the connection.',
          'Ignore both headers and read until EOF.',
          'Forward both headers unchanged to downstream proxies.',
        ],
        correctIndex: 1,
        explanation:
          'Rejecting ambiguous framing headers and closing the socket prevents any desynchronized leftover bytes from poisoning subsequent requests.',
      },
    ],
    defenseChecklist: [
      'HTTP/2 is used end-to-end between reverse proxies and origin servers wherever supported.',
      'HTTP/2-to-HTTP/1.1 proxies strictly validate header names/values and reject CRLF injection.',
      'Ambiguous requests containing both Content-Length and Transfer-Encoding return 400 and close the connection.',
      'Lenient/legacy HTTP parser flags (e.g., insecureHTTPParser) are explicitly disabled.',
      'Origin applications enforce authentication independently rather than trusting edge path filters alone.',
    ],
  },
  {
    slug: 'host-header',
    title: 'HTTP Host header attacks',
    category: 'API & Modern Architecture',
    estimatedReadMinutes: 7,
    cweIds: ['CWE-644', 'CWE-20'],
    owaspRef: 'WSTG-CONF · CWE-644',
    summary:
      'Eliminate password reset link poisoning, cache poisoning, and routing SSRF by never trusting request Host or X-Forwarded-Host headers to build canonical URLs.',
    keyTakeaways: [
      'The HTTP Host header (and forwarding headers like X-Forwarded-Host) are client-controlled inputs unless strictly validated and overwritten by a trusted edge proxy.',
      'Generate password reset, verification, and OAuth callback links exclusively from a static server configuration variable (APP_BASE_URL).',
      'Configure reverse proxies and web servers with an explicit allowlist of valid virtual hosts and drop unrecognized Host values.',
    ],
    sections: [
      {
        id: 'untrusted-host',
        heading: 'Why request Host headers cannot be trusted for URL generation',
        bodyParagraphs: [
          'Developers often construct absolute links in emails (such as password reset or team invite links) by reading req.headers.host or req.headers["x-forwarded-host"]. Because HTTP clients can send arbitrary Host or override headers—and many virtual host configurations route unrecognized Host values to the default backend—attackers can poison generated links to point at an external domain.',
          'If a user clicks the poisoned password reset link, the secret reset token is sent directly to the attacker’s server.',
        ],
        callout: {
          variant: 'warning',
          title: 'Watch out for X-Forwarded-Host and Forwarded headers',
          text: 'Even when the proxy validates Host, forgetting to strip or ignore client-supplied X-Forwarded-Host allows frameworks with trust-proxy misconfigurations to use the spoofed domain.',
        },
      },
      {
        id: 'canonical-config',
        heading: 'Using static canonical base URLs and proxy allowlists',
        bodyParagraphs: [
          'Define a canonical origin string in server environment configuration (for example, APP_BASE_URL=https://academy.example.com) and construct all absolute links strictly from that constant.',
          'At the reverse proxy layer, configure a catch-all default server block that immediately returns 421/400 for any unrecognized Host header, and configure Express/Next.js trust-proxy settings strictly to the exact proxy hop count or trusted proxy subnet.',
        ],
      },
      {
        id: 'routing-and-auth',
        heading: 'Preventing routing-based SSRF and Host-based auth bypasses',
        bodyParagraphs: [
          'Never make authorization decisions based on req.headers.host (for example, assuming Host: localhost means an internal admin request). Always check genuine network interface binding and cryptographic credentials.',
          'Ensure reverse proxies never resolve dynamic upstream targets from client-supplied Host headers.',
        ],
        callout: {
          variant: 'defense',
          title: 'Hardcode APP_BASE_URL + strip untrusted forwarding headers',
          text: 'Zero external link generation should ever interpolate req.headers.host or X-Forwarded-Host.',
        },
      },
    ],
    diagramType: 'api-gateway',
    diagramCaption:
      'Edge virtual-host allowlists reject spoofed Host headers while application code builds links solely from APP_BASE_URL.',
    codeDiff: {
      language: 'typescript',
      title: 'Generating password reset links safely without reading Host headers',
      vulnerableLabel: 'Anti-pattern: Building reset URL from req.headers.host',
      secureLabel: 'Secure: Static configured APP_BASE_URL constant',
      vulnerableCode: `app.post('/api/forgot-password', async (req, res) => {
  const token = await createResetToken(req.body.email);
  const host = req.headers['x-forwarded-host'] ?? req.headers.host;
  const resetUrl = \`https://\${host}/reset?token=\${token}\`;
  await mailer.sendReset(req.body.email, resetUrl);
  res.json({ ok: true });
});`,
      secureCode: `const APP_BASE_URL = new URL(process.env.APP_BASE_URL!); // e.g. https://academy.example.com

app.post('/api/forgot-password', async (req, res) => {
  const email = z.string().email().parse(req.body.email);
  const token = await createResetToken(email);
  const resetUrl = new URL('/reset', APP_BASE_URL);
  resetUrl.searchParams.set('token', token);
  await mailer.sendReset(email, resetUrl.toString());
  res.json({ ok: true });
});`,
      explanation:
        'Using the static APP_BASE_URL environment variable guarantees password reset emails always point to the legitimate application domain regardless of incoming Host or X-Forwarded-Host headers.',
    },
    quiz: [
      {
        id: 'host-q1',
        question:
          'What is the cleanest fix for password reset link poisoning via the Host or X-Forwarded-Host header?',
        options: [
          'Check that the Host header does not contain spaces.',
          'Construct absolute email links exclusively from a static server-side APP_BASE_URL configuration constant.',
          'Send reset tokens in an HTTP cookie instead of email.',
          'Switch the endpoint from POST to PUT.',
        ],
        correctIndex: 1,
        explanation:
          'Eliminating runtime reliance on request Host headers removes the poisoning surface completely.',
      },
      {
        id: 'host-q2',
        question:
          'Why is checking `if (req.hostname === "localhost")` unsafe for granting internal administrative access?',
        options: [
          'localhost is not a valid domain name.',
          'External callers can spoof the Host header to "localhost" if the reverse proxy forwards requests to the default virtual host.',
          'Node.js strips req.hostname on HTTPS requests.',
          'Browsers block requests to localhost.',
        ],
        correctIndex: 1,
        explanation:
          'HTTP headers are untrusted client data; internal admin access requires proper authentication and network isolation.',
      },
    ],
    defenseChecklist: [
      'All absolute URLs (reset emails, invites, OAuth redirects) derive from a static APP_BASE_URL config.',
      'Reverse proxies enforce an explicit server_name / virtual-host allowlist and reject unknown Host headers.',
      'Untrusted X-Forwarded-Host and Forwarded headers are stripped at the edge proxy.',
      'Application trust-proxy settings allow only verified internal load-balancer hops.',
      'Authorization checks never rely on Host or X-Forwarded-For headers.',
    ],
  },
  {
    slug: 'web-cache',
    title: 'Web cache poisoning & deception',
    category: 'API & Modern Architecture',
    estimatedReadMinutes: 8,
    cweIds: ['CWE-525', 'CWE-444'],
    owaspRef: 'WSTG-CONF · CWE-525',
    summary:
      'Isolate shared CDN/proxy caches from unkeyed request inputs and prevent authenticated pages from ever being cached through strict Cache-Control and normalized routing.',
    keyTakeaways: [
      'Web cache poisoning happens when an unkeyed input (such as X-Forwarded-Host or an ignored query parameter) influences a cached response served to other users.',
      'Web cache deception occurs when a CDN caches a private authenticated page because a path suffix (like /account/profile.css) fooled static extension rules.',
      'Send Cache-Control: private, no-store on all authenticated/dynamic responses, and cache strictly by explicit MIME/route rules—never unnormalized path suffixes.',
    ],
    sections: [
      {
        id: 'cache-poisoning',
        heading: 'How unkeyed inputs poison shared responses',
        bodyParagraphs: [
          'CDNs and reverse proxy caches identify cached entries using a subset of request attributes called the cache key—typically the HTTP method, Host, and path. Any header, cookie, or stripped parameter NOT in the cache key is called an unkeyed input.',
          'If the origin application reflects an unkeyed header (such as X-Forwarded-Host, X-Original-URL, or X-Forwarded-Scheme) into a script URL, redirect, or HTML tag on a cacheable page, an attacker can store a poisoned response that the CDN subsequently delivers to thousands of legitimate visitors.',
        ],
        callout: {
          variant: 'warning',
          title: 'Disable unnecessary framework override headers',
          text: 'Headers like X-Forwarded-Host, X-Original-URL, and X-Rewrite-URL are frequent unkeyed cache-poisoning gadgets. Disable support for them unless strictly needed and keyed.',
        },
      },
      {
        id: 'cache-deception',
        heading: 'Stopping web cache deception and path parser mismatches',
        bodyParagraphs: [
          'Web cache deception targets the reverse problem: tricking a CDN into caching a victim’s private authenticated page so an attacker can later fetch it from the public cache. This typically exploits parser disagreements—for example, the origin routes /profile;v=1.css or /profile/nonexistent.js to the user’s profile handler, while the CDN sees the .css/.js suffix and caches it publicly.',
          'Always send explicit Cache-Control: private, no-store on every authenticated or user-specific response, and configure CDNs to honor origin Cache-Control directives rather than blindly overriding them based on file extensions.',
        ],
      },
      {
        id: 'strict-routing-and-vary',
        heading: 'Strict routing, Vary headers, and static asset separation',
        bodyParagraphs: [
          'Serve genuinely public immutable static assets from a dedicated path prefix (such as /_next/static/ or /assets/) with exact content-type verification, and reject unexpected trailing path segments or semicolon delimiters on dynamic routes with 404.',
          'Whenever a cached response legitimately varies on a request header (such as Accept-Language or Origin), declare it explicitly in the Vary header or include it in the CDN cache key.',
        ],
        callout: {
          variant: 'defense',
          title: 'Golden rule for caching dynamic apps',
          text: 'Authenticated responses MUST emit Cache-Control: private, no-store, and CDN caching rules must match explicit static prefixes + Content-Type—never raw URL extensions.',
        },
      },
    ],
    diagramType: 'api-gateway',
    diagramCaption:
      'Strict cache-key alignment, static prefix isolation, and private/no-store headers prevent both cache poisoning and cache deception.',
    codeDiff: {
      language: 'typescript',
      title: 'Setting explicit no-store headers on authenticated responses',
      vulnerableLabel: 'Anti-pattern: Missing Cache-Control + reflecting unkeyed header',
      secureLabel: 'Secure: Private no-store default + canonical asset URL',
      vulnerableCode: `app.get('/account/settings*', requireAuth, (req, res) => {
  const cdn = req.headers['x-forwarded-host'] ?? 'cdn.example.com';
  res.render('settings', { user: req.user, assetHost: cdn });
});`,
      secureCode: `const STATIC_ASSET_ORIGIN = 'https://static.example.com';

app.get('/account/settings', requireAuth, (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.render('settings', {
    user: req.user,
    assetHost: STATIC_ASSET_ORIGIN,
  });
});`,
      explanation:
        'Removing the wildcard route prevents path-suffix deception, Cache-Control: private, no-store instructs shared proxies never to store the response, and removing X-Forwarded-Host closes the unkeyed poisoning vector.',
    },
    quiz: [
      {
        id: 'cache-q1',
        question:
          'What is the fundamental difference between web cache poisoning and web cache deception?',
        options: [
          'Poisoning affects only images; deception affects only JSON.',
          'Poisoning stores attacker-influenced content in a shared cache for other users; deception tricks the cache into storing a victim’s private authenticated response.',
          'Poisoning happens only in browsers; deception happens only in DNS.',
          'There is no difference; they are synonyms.',
        ],
        correctIndex: 1,
        explanation:
          'Cache poisoning injects malicious output into a shared cached entry, whereas cache deception causes private victim data to be cached publicly.',
      },
      {
        id: 'cache-q2',
        question:
          'Which header guarantees that CDNs and shared proxies will not cache an authenticated API or profile response?',
        options: [
          'Cache-Control: public, max-age=3600',
          'Cache-Control: private, no-store',
          'ETag: "v1"',
          'X-Cache: MISS',
        ],
        correctIndex: 1,
        explanation:
          'private, no-store prevents shared intermediate caches from storing the response under any circumstances.',
      },
    ],
    defenseChecklist: [
      'Every authenticated or user-specific response sets Cache-Control: private, no-store.',
      'CDN rules never cache dynamic paths solely by file extension without verifying origin Cache-Control and Content-Type.',
      'Application routes enforce exact path matching and return 404 on unexpected trailing path segments or delimiters.',
      'Unkeyed override headers (X-Forwarded-Host, X-Original-URL) are disabled or ignored by the application.',
      'Static assets are isolated under dedicated prefixes (e.g., /static/) with content-hashed filenames.',
    ],
  },
  {
    slug: 'information-disclosure',
    title: 'Information disclosure',
    category: 'API & Modern Architecture',
    estimatedReadMinutes: 6,
    cweIds: ['CWE-200', 'CWE-209', 'CWE-538'],
    owaspRef: 'WSTG-ERRH · WSTG-INFO',
    summary:
      'Prevent leakage of stack traces, internal software versions, secrets, backups, and version control metadata through structured error boundaries and clean deployment packaging.',
    keyTakeaways: [
      'Return generic error messages with opaque correlation IDs to clients while writing rich diagnostic details strictly to internal server logs.',
      'Ensure production containers and static web roots exclude .git directories, .env files, source maps, and backup archives.',
      'Disable debug modes, verbose server banners, and unauthenticated diagnostic/metrics endpoints before deployment.',
    ],
    sections: [
      {
        id: 'error-hygiene',
        heading: 'Centralized error handling with opaque correlation IDs',
        bodyParagraphs: [
          'Unhandled exceptions often expose stack traces, SQL queries, filesystem paths, third-party library versions, and even configuration values when frameworks run in development mode. While individual details may seem minor, they provide a detailed map of internal dependencies and attack surfaces.',
          'Install a global error-handling middleware that logs the full exception internally alongside a generated x-request-id, and returns a clean JSON response containing only a safe message and that opaque correlation ID.',
        ],
        callout: {
          variant: 'info',
          title: 'Correlation IDs keep debugging fast without leaking internals',
          text: 'Users can report traceId: "req_9a8b..." to support so engineers find the exact stack trace in server telemetry without ever exposing code paths in HTTP responses.',
        },
      },
      {
        id: 'deployment-artifacts',
        heading: 'Blocking .git metadata, backups, and debug panels in production',
        bodyParagraphs: [
          'Deploying directly from a repository checkout without a clean build stage can accidentally expose .git/, .env, database dumps, or editor backup files under the web root. Always build immutable production artifacts via multi-stage Dockerfiles or dedicated build bundles that copy only compiled output.',
          'Configure reverse proxies to deny dotfiles (except /.well-known/) and place internal health/metrics/debug endpoints on a private management port unreachable from the public internet.',
        ],
      },
      {
        id: 'headers-and-logs',
        heading: 'Minimizing banner exposure and scrubbing logs',
        bodyParagraphs: [
          'Disable framework version banners (such as Express X-Powered-By) and ensure HTTP response headers do not disclose internal backend hostnames or software patch levels.',
          'Apply log redaction filters so Authorization headers, session cookies, API keys, and PII are never written to application logs or error-tracking services.',
        ],
        callout: {
          variant: 'defense',
          title: 'Automated CI checks for leaks',
          text: 'Include automated tests verifying production 500 responses never contain stack traces, SQL syntax, or filesystem paths.',
        },
      },
    ],
    diagramType: 'request-flow',
    diagramCaption:
      'A centralized error boundary routes full diagnostics to internal logs and returns only a safe message plus traceId to clients.',
    codeDiff: {
      language: 'typescript',
      title: 'Centralized production error boundary with correlation ID',
      vulnerableLabel: 'Anti-pattern: Returning raw Error stack and SQL details to client',
      secureLabel: 'Secure: Internal structured log + opaque traceId response',
      vulnerableCode: `app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(500).json({
    error: err.message,
    stack: err.stack,
  });
});`,
      secureCode: `app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  const traceId = req.header('x-request-id') ?? crypto.randomUUID();
  logger.error({ traceId, path: req.path, err }, 'Unhandled request error');
  res.setHeader('x-request-id', traceId);
  res.status(500).json({
    error: 'An unexpected server error occurred.',
    traceId,
  });
});`,
      explanation:
        'Logging the detailed exception internally keyed by traceId gives engineers full visibility while preventing stack traces, SQL snippets, or internal paths from leaking to external callers.',
    },
    quiz: [
      {
        id: 'info-q1',
        question:
          'How should a production API handle an unexpected database exception while still helping engineers debug issues?',
        options: [
          'Return the full stack trace and SQL string in the HTTP 500 JSON body.',
          'Log the full error internally with a unique traceId and return a generic error message + traceId to the client.',
          'Return HTTP 200 OK with an empty JSON object.',
          'Email the stack trace directly to the requesting user.',
        ],
        correctIndex: 1,
        explanation:
          'Correlation IDs preserve full operational debuggability inside private logs without disclosing internals to untrusted callers.',
      },
      {
        id: 'info-q2',
        question:
          'Why is exposing the /.git/ directory on a public web server high severity even if sensitive files were later deleted?',
        options: [
          'Git files slow down CSS rendering.',
          'Git commit objects and history retain previously committed secrets, credentials, and full source code.',
          'Browsers refuse to load pages if .git exists.',
          'It automatically enables directory listing on /etc.',
        ],
        correctIndex: 1,
        explanation:
          'Reconstructing Git history exposes source code, internal endpoints, and historical secrets even after they were removed in newer commits.',
      },
    ],
    defenseChecklist: [
      'Global error middleware logs full exceptions internally and returns only generic messages + traceId.',
      'Production artifacts exclude .git, .env, backup archives, and private source maps.',
      'Debug modes, verbose banners (X-Powered-By), and unauthenticated profiling panels are disabled in production.',
      'Reverse proxies block access to hidden dotfiles except /.well-known/.',
      'Secret scanners run in CI and logs scrub Authorization headers, cookies, and tokens.',
    ],
  },
];
