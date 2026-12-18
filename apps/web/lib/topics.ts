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

export const LAB_TOPIC_MAP: Record<
  string,
  { topic: string; difficulty: Difficulty; titleEn?: string; summary?: string }
> = {
  'ch01-orders-idor': {
    topic: 'access-control',
    difficulty: 'apprentice',
    titleEn: 'Insecure direct object reference on customer orders',
    summary:
      'Audit how order receipt lookups verify record ownership and identify missing horizontal authorization checks.',
  },
  'ch03-filter-scope': {
    topic: 'access-control',
    difficulty: 'apprentice',
    titleEn: 'Unchecked visibility filter exposing unpublished editorial drafts',
    summary:
      'Inspect how query-level visibility flags enforce audience boundaries on content listing APIs.',
  },
  'ch01-admin-access': {
    topic: 'access-control',
    difficulty: 'practitioner',
    titleEn: 'Unprotected administrative action behind hidden navigation',
    summary:
      'Verify server-side role enforcement on administrative routes that rely only on hidden client navigation.',
  },
  'ch01-capstone': {
    topic: 'access-control',
    difficulty: 'expert',
    titleEn: 'Chapter 1 Capstone Assessment: multi-control storefront audit',
    summary:
      'Combine object authorization, approval workflow review, and wallet state validation across an integrated storefront.',
  },
  'ch01-info-errors': {
    topic: 'information-disclosure',
    difficulty: 'apprentice',
    titleEn: 'Exposed diagnostics and configuration metadata',
    summary:
      'Identify verbose error traces and internal diagnostic endpoints that expose runtime metadata.',
  },
  'ch01-price-trust': {
    topic: 'business-logic',
    difficulty: 'apprentice',
    titleEn: 'Excessive trust in client-supplied item totals',
    summary:
      'Evaluate server-side price recalculation when checkout endpoints trust client-submitted line totals.',
  },
  'ch01-checkout-workflow': {
    topic: 'business-logic',
    difficulty: 'practitioner',
    titleEn: 'Skipping payment validation in a multi-step checkout',
    summary:
      'Assess server-side state machine transitions across multi-step order placement and fulfillment.',
  },
  'ch02-mfa-step': {
    topic: 'authentication',
    difficulty: 'practitioner',
    titleEn: 'Two-step verification state omitted on account vault route',
    summary:
      'Verify that secondary authentication factors are enforced consistently before granting vault access.',
  },
  'ch03-file-viewer': {
    topic: 'path-traversal',
    difficulty: 'apprentice',
    titleEn: 'Uncontained brochure file lookup in virtual storage',
    summary:
      'Examine virtual path normalization and root containment on a bookstore brochure download route.',
  },
  'ch04-cors-config': {
    topic: 'cors',
    difficulty: 'practitioner',
    titleEn: 'Overly permissive CORS origin reflection on credentialed export endpoint',
    summary:
      'Inspect Access-Control-Allow-Origin validation when credentialed cross-origin requests are enabled.',
  },
  'ch05-api-docs': {
    topic: 'api-testing',
    difficulty: 'apprentice',
    titleEn: 'Discovering undocumented routes via exposed OpenAPI specification',
    summary:
      'Review exposed OpenAPI metadata to identify administrative endpoints missing consistent authorization.',
  },
  'ch05-graphql-introspection': {
    topic: 'graphql',
    difficulty: 'apprentice',
    titleEn: 'GraphQL schema introspection exposes internal audit query',
    summary:
      'Review schema visibility controls and resolver authorization when production introspection reveals internal query fields.',
  },
  'ch05-graphql-batching': {
    topic: 'graphql',
    difficulty: 'practitioner',
    titleEn: 'Unthrottled GraphQL query aliasing bypasses loyalty lookup limit',
    summary:
      'Bypass HTTP-level request limits with aliased GraphQL query batching and enforce operation-cost budgets and alias ceilings.',
  },
  'ch05-hr-directory': {
    topic: 'access-control',
    difficulty: 'apprentice',
    titleEn: 'Department scope filter exposes restricted HR compliance records',
    summary:
      'Audit how HR directory query filters validate and authorize restricted department scopes server-side.',
  },
  'ch05-mcp-tool-scope': {
    topic: 'llm-security',
    difficulty: 'practitioner',
    titleEn: 'Unscoped MCP diagnostic tool exposed in support assistant registry',
    summary:
      'Inspect MCP tool discovery manifests and enforce server-side role authorization on every assistant tool invocation.',
  },
  'ch05-service-routing': {
    topic: 'ssrf',
    difficulty: 'practitioner',
    titleEn: 'Unvalidated partner feed URL reaches internal status endpoint',
    summary:
      'Audit how outbound partner feed fetchers validate URL schemes and host allowlists before routing across internal service networks.',
  },
  'ch05-cache-headers': {
    topic: 'web-cache',
    difficulty: 'practitioner',
    titleEn: 'Unkeyed proxy host header reflected in cached CDN catalog response',
    summary:
      'Inspect how edge cache manifests process X-Forwarded-Host headers and prevent unkeyed header reflection in cached responses.',
  },
  'ch05-rag-scope': {
    topic: 'llm-security',
    difficulty: 'expert',
    titleEn: 'Knowledge assistant RAG search omits document clearance filter',
    summary:
      'Audit retrieval-augmented generation (RAG) vector query handlers to enforce server-side document clearance and role authorization.',
  },
};

export const LIVE_PRACTICE_LAB_COUNT = Object.keys(LAB_TOPIC_MAP).length;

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
          'Verify why checking record existence without checking tenant ownership leaks sibling customer receipts.',
      },
      {
        id: 'ch03-filter-scope',
        title: 'Unchecked visibility filter exposing unpublished editorial drafts',
        difficulty: 'apprentice',
        summary:
          'Audit content listing query filters that accept arbitrary publication states without role checks.',
      },
      {
        id: 'ch05-hr-directory',
        title: 'Department scope filter exposes restricted HR compliance records',
        difficulty: 'apprentice',
        summary:
          'Audit HR directory API filters that allow callers to switch into restricted compliance scopes without admin checks.',
      },
      {
        id: 'ch01-admin-access',
        title: 'Unprotected administrative action behind hidden navigation',
        difficulty: 'practitioner',
        summary:
          'Evaluate vertical authorization gaps on management endpoints hidden only in frontend menus.',
      },
      {
        id: 'ch01-method-override-authz',
        title: 'Inconsistent authorization across HTTP verb overrides',
        difficulty: 'practitioner',
        summary:
          'Inspect route middleware that enforces role checks on standard verbs while overlooking override headers.',
      },
      {
        id: 'ch01-tenant-header-trust',
        title: 'Cross-tenant boundary flaw from trusting client workspace headers',
        difficulty: 'practitioner',
        summary:
          'Observe how relying on client-supplied organization headers instead of session claims weakens isolation.',
      },
      {
        id: 'ch01-bfla-export-job',
        title: 'Broken function-level authorization on background report exports',
        difficulty: 'expert',
        summary:
          'Trace asynchronous job creation and polling routes where initiation is restricted but status download is not.',
      },
      {
        id: 'ch01-capstone',
        title: 'Chapter 1 Capstone Assessment: multi-control storefront audit',
        difficulty: 'expert',
        summary:
          'Assess chained authorization, approval gates, and wallet consistency in a multi-module storefront.',
      },
    ],
  },
  {
    slug: 'sql-injection',
    title: 'SQL injection',
    standardRef: 'OWASP A03 · WSTG-INPV-05',
    summary:
      'Untrusted input concatenated into relational queries, from filter scope flaws and UNION queries to blind inference and parameterization.',
    roadmapLabs: [
      {
        id: 'ch03-sqli-filter',
        title: 'Unparameterized catalog filter exposing unpublished items',
        difficulty: 'apprentice',
        summary:
          'Analyze how string-concatenated WHERE clauses alter filter logic and why bound parameters prevent it.',
      },
      {
        id: 'ch03-sqli-login',
        title: 'Credential lookup flaw in dynamic SQL authentication',
        difficulty: 'apprentice',
        summary:
          'Review why dynamically interpolated login predicates fail to enforce password comparison.',
      },
      {
        id: 'ch03-sqli-order-by',
        title: 'Dynamic ORDER BY column selection without identifier allowlisting',
        difficulty: 'apprentice',
        summary:
          'Understand why sort columns cannot use value placeholders and require strict server-side allowlists.',
      },
      {
        id: 'ch03-sqli-union',
        title: 'Cross-table projection mismatch in concatenated reporting queries',
        difficulty: 'practitioner',
        summary:
          'Study column count alignment and least-privilege database roles in multi-table query designs.',
      },
      {
        id: 'ch03-sqli-blind-bool',
        title: 'Boolean-based blind inference from differential HTTP responses',
        difficulty: 'practitioner',
        summary:
          'Examine how subtle truthy/falsy response differences reveal query state even when rows are hidden.',
      },
      {
        id: 'ch03-sqli-error-cast',
        title: 'Verbose database type-conversion errors leaking query context',
        difficulty: 'practitioner',
        summary:
          'Inspect how unhandled SQL casting exceptions reveal schema details when error handling is missing.',
      },
      {
        id: 'ch03-sqli-second-order',
        title: 'Second-order query interpolation in deferred audit summaries',
        difficulty: 'expert',
        summary:
          'Trace stored user data written safely on insert but later concatenated unsafely into an admin query.',
      },
      {
        id: 'ch03-sqli-blind-time',
        title: 'Timing-channel inference under identical response templates',
        difficulty: 'expert',
        summary:
          'Evaluate query timeout policies, parameterized builders, and timing anomalies on silent endpoints.',
      },
    ],
  },
  {
    slug: 'xss',
    title: 'Cross-site scripting (XSS)',
    standardRef: 'OWASP A03 · WSTG-CLNT-01',
    summary:
      'Context-aware output encoding across HTML, attribute, JavaScript, and DOM sinks, plus strict CSP hardening.',
    roadmapLabs: [
      {
        id: 'ch04-xss-reflected',
        title: 'Reflected markup in an unescaped search results template',
        difficulty: 'apprentice',
        summary:
          'Examine why rendering raw query strings into HTML body context requires strict HTML entity encoding.',
      },
      {
        id: 'ch04-xss-stored',
        title: 'Stored HTML injection in product review comments',
        difficulty: 'apprentice',
        summary:
          'Assess persistent user-generated content rendering and server-side sanitization pipelines.',
      },
      {
        id: 'ch04-xss-attribute',
        title: 'Unquoted HTML attribute encoding flaw in profile links',
        difficulty: 'apprentice',
        summary:
          'Learn why attribute-context escaping and URL scheme allowlists differ from standard body encoding.',
      },
      {
        id: 'ch04-xss-dom',
        title: 'DOM-based rendering flaw via unsafe innerHTML sink',
        difficulty: 'practitioner',
        summary:
          'Trace client-side source-to-sink data flow and replace HTML sinks with safe textContent APIs.',
      },
      {
        id: 'ch04-xss-js-string',
        title: 'Improper escaping inside inline JSON bootstrap scripts',
        difficulty: 'practitioner',
        summary:
          'Audit server-rendered JSON embedded in script tags for tag-breakout and character encoding gaps.',
      },
      {
        id: 'ch04-xss-markdown',
        title: 'Sanitizer bypass in rich-text Markdown preview rendering',
        difficulty: 'practitioner',
        summary:
          'Review allowlist-based HTML sanitization after Markdown-to-HTML conversion for unsafe URI schemes.',
      },
      {
        id: 'ch04-xss-mutation',
        title: 'DOM parser differential causing mutation XSS (mXSS)',
        difficulty: 'expert',
        summary:
          'Explore how namespace discrepancies between sanitizers and browsers can reintroduce active markup.',
      },
      {
        id: 'ch04-xss-csp-bypass',
        title: 'Evaluating weak Content Security Policy script-src directives',
        difficulty: 'expert',
        summary:
          'Audit overly broad CSP allowlists, JSONP endpoints, and nonce reuse against strict-dynamic baselines.',
      },
    ],
  },
  {
    slug: 'csrf',
    title: 'Cross-site request forgery (CSRF)',
    standardRef: 'WSTG-SESS-05 · CWE-352',
    summary:
      'Protecting authenticated state-changing requests with session-bound synchronizer tokens, Origin checks, and SameSite cookies.',
    roadmapLabs: [
      {
        id: 'ch04-csrf-basic',
        title: 'State-changing account update without anti-CSRF verification',
        difficulty: 'apprentice',
        summary:
          'Understand why cookie-authenticated POST routes require explicit origin or token verification.',
      },
      {
        id: 'ch04-csrf-get-mutation',
        title: 'State modification exposed over an idempotent GET endpoint',
        difficulty: 'apprentice',
        summary:
          'Review why mutating actions on GET routes bypass standard form-level CSRF protections.',
      },
      {
        id: 'ch04-csrf-missing-token',
        title: 'Optional CSRF validation skipped when token field is omitted',
        difficulty: 'apprentice',
        summary:
          'Audit middleware logic that validates a token only when present instead of failing closed.',
      },
      {
        id: 'ch04-csrf-token-scope',
        title: 'CSRF token validated globally instead of bound to user session',
        difficulty: 'practitioner',
        summary:
          'Verify that anti-CSRF tokens are cryptographically tied to the active authenticated session.',
      },
      {
        id: 'ch04-csrf-samesite',
        title: 'SameSite Lax assumptions broken by HTTP method override',
        difficulty: 'practitioner',
        summary:
          'Analyze how top-level navigation combined with method override weakens cookie-only defenses.',
      },
      {
        id: 'ch04-csrf-content-type',
        title: 'JSON endpoint accepting simple text/plain form requests',
        difficulty: 'practitioner',
        summary:
          'Verify strict Content-Type enforcement so browsers cannot send un-preflighted cross-origin payloads.',
      },
      {
        id: 'ch04-csrf-referer-flaw',
        title: 'Substring-based Referer validation permitting lookalike hosts',
        difficulty: 'expert',
        summary:
          'Compare exact origin parsing against fragile substring matching on Referer and Origin headers.',
      },
      {
        id: 'ch04-csrf-double-submit',
        title: 'Unsigned double-submit cookie weakness under subdomain control',
        difficulty: 'expert',
        summary:
          'Examine why HMAC-signed session-bound double-submit tokens outperform naive cookie mirroring.',
      },
    ],
  },
  {
    slug: 'clickjacking',
    title: 'Clickjacking',
    standardRef: 'WSTG-CLNT-09 · CWE-1021',
    summary:
      'Preventing UI redressing across sensitive pages with CSP frame-ancestors, X-Frame-Options, and interaction confirmation.',
    roadmapLabs: [
      {
        id: 'ch04-clickjack-basic',
        title: 'Framing an account settings page lacking frame-ancestors',
        difficulty: 'apprentice',
        summary:
          'Inspect why CSRF tokens alone do not prevent third-party framing of authenticated action buttons.',
      },
      {
        id: 'ch04-clickjack-xfo-missing',
        title: 'Missing framing headers on single-click confirmation routes',
        difficulty: 'apprentice',
        summary:
          'Audit response headers across sub-routes where framing protection was applied only to the homepage.',
      },
      {
        id: 'ch04-clickjack-prefill',
        title: 'UI redressing combined with query-prefilled form values',
        difficulty: 'practitioner',
        summary:
          'Evaluate the risk of pre-populating sensitive form fields from untrusted URL query parameters.',
      },
      {
        id: 'ch04-clickjack-framebuster',
        title: 'Legacy JavaScript frame-buster disabled by iframe sandbox',
        difficulty: 'practitioner',
        summary:
          'Learn why HTTP framing headers supersede client-side top-window JavaScript checks.',
      },
      {
        id: 'ch04-clickjack-multistep',
        title: 'Multi-step modal confirmation framed without re-authentication',
        difficulty: 'practitioner',
        summary:
          'Analyze why sequential clicks inside a frame still require server-enforced framing restrictions.',
      },
      {
        id: 'ch04-clickjack-oauth-consent',
        title: 'OAuth consent screen exposed to cross-origin framing',
        difficulty: 'practitioner',
        summary:
          'Verify strict frame-ancestors none policies on identity provider consent and grant pages.',
      },
      {
        id: 'ch04-clickjack-csp-wildcard',
        title: 'Overly permissive frame-ancestors wildcard in partner embeds',
        difficulty: 'expert',
        summary:
          'Audit CSP frame-ancestors allowlists for tenant-scoped partner widgets and subdomains.',
      },
      {
        id: 'ch04-clickjack-dom-chain',
        title: 'Chaining UI redressing with a self-contained DOM input sink',
        difficulty: 'expert',
        summary:
          'Understand how missing frame restrictions can elevate otherwise non-triggerable client UI bugs.',
      },
    ],
  },
  {
    slug: 'dom-based',
    title: 'DOM-based vulnerabilities',
    standardRef: 'WSTG-CLNT-01..12',
    summary:
      'Client-side source-to-sink hygiene covering postMessage origin checks, safe redirects, storage trust, and DOM clobbering.',
    roadmapLabs: [
      {
        id: 'ch04-dom-open-redirect',
        title: 'DOM-based open redirection via unvalidated returnUrl parameter',
        difficulty: 'apprentice',
        summary:
          'Validate relative path enforcement before assigning user-controlled values to window.location.',
      },
      {
        id: 'ch04-dom-cookie-write',
        title: 'Client-side cookie tampering via unsanitized URL fragment',
        difficulty: 'apprentice',
        summary:
          'Inspect scripts that copy location.hash parameters directly into document.cookie preferences.',
      },
      {
        id: 'ch04-dom-postmessage',
        title: 'Missing origin check in window.postMessage event listener',
        difficulty: 'practitioner',
        summary:
          'Verify exact event.origin allowlisting and schema validation in cross-window message handlers.',
      },
      {
        id: 'ch04-dom-postmessage-regex',
        title: 'Unanchored origin regex in postMessage receiver',
        difficulty: 'practitioner',
        summary:
          'Identify why partial regular expressions on event.origin permit untrusted lookalike domains.',
      },
      {
        id: 'ch04-dom-storage-xss',
        title: 'Unsafe rendering of persisted localStorage draft entries',
        difficulty: 'practitioner',
        summary:
          'Trace untrusted values cached in browser storage and later injected into active DOM sinks.',
      },
      {
        id: 'ch04-dom-ajax-header',
        title: 'Client-side fetch URL construction allowing path manipulation',
        difficulty: 'practitioner',
        summary:
          'Encode path segments properly before assembling internal API URLs inside single-page apps.',
      },
      {
        id: 'ch04-dom-clobbering',
        title: 'DOM clobbering overriding fallback JavaScript configuration',
        difficulty: 'expert',
        summary:
          'Analyze how named HTML elements shadow global properties and how strict type checks prevent it.',
      },
      {
        id: 'ch04-dom-link-hijack',
        title: 'Client-side base-URL manipulation affecting relative script loads',
        difficulty: 'expert',
        summary:
          'Verify base-uri CSP directives and absolute asset references against relative-path hijacking.',
      },
    ],
  },
  {
    slug: 'cors',
    title: 'Cross-origin resource sharing (CORS)',
    standardRef: 'WSTG-CLNT-07 · CWE-942',
    summary:
      'Enforcing strict Access-Control-Allow-Origin allowlists so authenticated API responses remain protected across origins.',
    roadmapLabs: [
      {
        id: 'ch04-cors-reflect',
        title: 'Arbitrary Origin header reflection with credentials enabled',
        difficulty: 'apprentice',
        summary:
          'Inspect why echoing any incoming Origin alongside Access-Control-Allow-Credentials breaks SOP.',
      },
      {
        id: 'ch04-cors-wildcard-misconfig',
        title: 'Public API wildcard policy applied to private session endpoints',
        difficulty: 'apprentice',
        summary:
          'Separate public unauthenticated CORS routes from credentialed private endpoints in middleware.',
      },
      {
        id: 'ch04-cors-config',
        title: 'Overly permissive CORS origin reflection on credentialed export endpoint',
        difficulty: 'practitioner',
        summary:
          'Audit a credentialed storefront export API whose origin validator trusts unintended cross-origin callers.',
      },
      {
        id: 'ch04-cors-null',
        title: 'Trusted null origin misconfiguration in API gateway policy',
        difficulty: 'practitioner',
        summary:
          'Learn why allowlisting the literal null origin permits sandboxed cross-origin frames to read data.',
      },
      {
        id: 'ch04-cors-prefix-regex',
        title: 'Unanchored prefix match in trusted-domain CORS allowlist',
        difficulty: 'practitioner',
        summary:
          'Compare exact origin set membership against flawed startsWith and endsWith origin checks.',
      },
      {
        id: 'ch04-cors-vary-cache',
        title: 'Missing Vary: Origin header causing cross-origin cache leakage',
        difficulty: 'practitioner',
        summary:
          'Verify cache keying behavior when dynamic Access-Control-Allow-Origin headers are served via CDN.',
      },
      {
        id: 'ch04-cors-http-subdomain',
        title: 'Allowing plaintext HTTP subdomains in a credentialed CORS policy',
        difficulty: 'expert',
        summary:
          'Assess downgrade and subdomain-takeover risks when wildcard subdomain origins are trusted.',
      },
      {
        id: 'ch04-cors-preflight-drift',
        title: 'Discrepancy between OPTIONS preflight and actual request CORS checks',
        difficulty: 'expert',
        summary:
          'Audit reverse proxy versus application middleware policy drift on preflighted API methods.',
      },
    ],
  },
  {
    slug: 'authentication',
    title: 'Authentication & sessions',
    standardRef: 'OWASP A07 · WSTG-ATHN / SESS',
    summary:
      'Session lifecycle security, MFA state enforcement, brute-force controls, account enumeration prevention, and safe password recovery.',
    roadmapLabs: [
      {
        id: 'ch02-session-fixation',
        title: 'Session fixation without identifier rotation on login',
        difficulty: 'apprentice',
        summary:
          'Verify that authentication handlers always regenerate session identifiers upon privilege change.',
      },
      {
        id: 'ch02-user-enum-timing',
        title: 'Account enumeration via inconsistent login responses and timing',
        difficulty: 'apprentice',
        summary:
          'Normalize error messages and password hashing work across existing and non-existent accounts.',
      },
      {
        id: 'ch02-cookie-flags',
        title: 'Missing HttpOnly, Secure, and SameSite attributes on session cookies',
        difficulty: 'apprentice',
        summary:
          'Audit Set-Cookie directives to harden session tokens against script read and downgrade risks.',
      },
      {
        id: 'ch02-mfa-step',
        title: 'Two-step verification state omitted on account vault route',
        difficulty: 'practitioner',
        summary:
          'Audit multi-step authentication middleware where partial password sessions reach protected vault routes.',
      },
      {
        id: 'ch02-reset-logic',
        title: 'Broken password reset token binding to target account ID',
        difficulty: 'practitioner',
        summary:
          'Verify that single-use recovery tokens bind strictly to the requesting account and expire promptly.',
      },
      {
        id: 'ch02-rate-limit-header',
        title: 'Brute-force lockout bypassed by trusting X-Forwarded-For headers',
        difficulty: 'practitioner',
        summary:
          'Configure trusted proxy hops properly so login throttling cannot be reset by client headers.',
      },
      {
        id: 'ch02-logout-revocation',
        title: 'Server-side session still valid after client cookie clear',
        difficulty: 'expert',
        summary:
          'Implement server-side session revocation and password-change invalidation across all devices.',
      },
      {
        id: 'ch02-remember-me-token',
        title: 'Predictable persistent remember-me cookie construction',
        difficulty: 'expert',
        summary:
          'Replace reversible account-derived remember-me cookies with high-entropy hashed selector/validator pairs.',
      },
    ],
  },
  {
    slug: 'jwt',
    title: 'JWT & signed tokens',
    standardRef: 'WSTG-SESS-10 · RFC 8725',
    summary:
      'Token verification hygiene covering signature checks, algorithm pinning, key lifecycle, audience validation, and header safety.',
    roadmapLabs: [
      {
        id: 'ch02-jwt-unverified',
        title: 'JWT acceptance with unverified signature',
        difficulty: 'apprentice',
        summary:
          'Compare decode-only parsing against cryptographic signature verification before trusting token claims.',
      },
      {
        id: 'ch02-jwt-none-alg',
        title: 'Acceptance of unsigned alg: none tokens in verification middleware',
        difficulty: 'apprentice',
        summary:
          'Verify explicit algorithm allowlists so verification libraries reject unsigned tokens unconditionally.',
      },
      {
        id: 'ch02-jwt-exp-missing',
        title: 'Missing exp, nbf, and aud claim enforcement on API tokens',
        difficulty: 'apprentice',
        summary:
          'Audit token claim checks so expired or cross-service tokens are refused at API gateways.',
      },
      {
        id: 'ch02-jwt-weak-secret',
        title: 'Weak low-entropy HMAC signing secret on session tokens',
        difficulty: 'practitioner',
        summary:
          'Assess secret entropy requirements and key rotation practices for symmetric HS256 signing.',
      },
      {
        id: 'ch02-jwt-jwk-embed',
        title: 'Trusting caller-embedded jwk public keys in JWT headers',
        difficulty: 'practitioner',
        summary:
          'Ensure key resolution always selects pinned server keys instead of self-signed header parameters.',
      },
      {
        id: 'ch02-jwt-kid-lookup',
        title: 'Unsanitized kid header used for key store lookup',
        difficulty: 'practitioner',
        summary:
          'Validate JWT key identifiers against a strict map of known key IDs rather than raw paths or queries.',
      },
      {
        id: 'ch02-jwt-jku-ssrf',
        title: 'Unrestricted jku remote JWKS fetch during token verification',
        difficulty: 'expert',
        summary:
          'Pin trusted issuer JWKS endpoints instead of dynamically fetching URLs supplied inside token headers.',
      },
      {
        id: 'ch02-jwt-alg-confusion',
        title: 'JWT algorithm confusion between RS256 and HS256',
        difficulty: 'expert',
        summary:
          'Understand why binding each verification key to a single expected algorithm prevents key-type confusion.',
      },
    ],
  },
  {
    slug: 'oauth',
    title: 'OAuth 2.0 & OIDC',
    standardRef: 'RFC 9700 · WSTG-ATHN',
    summary:
      'Authorization code protection, state CSRF validation, PKCE enforcement, strict redirect_uri matching, and safe account linking.',
    roadmapLabs: [
      {
        id: 'ch02-oauth-state',
        title: 'Account linking CSRF via missing OAuth state parameter',
        difficulty: 'apprentice',
        summary:
          'Verify that OAuth callbacks require a session-bound, single-use state nonce before linking identities.',
      },
      {
        id: 'ch02-oauth-implicit-leak',
        title: 'Legacy implicit flow exposing access tokens in URL fragments',
        difficulty: 'apprentice',
        summary:
          'Compare deprecated implicit grants with Authorization Code + PKCE in modern browser clients.',
      },
      {
        id: 'ch02-oauth-redirect',
        title: 'Loose redirect_uri prefix matching on authorization server',
        difficulty: 'practitioner',
        summary:
          'Enforce exact byte-for-byte redirect_uri registration rather than wildcard or prefix matching.',
      },
      {
        id: 'ch02-oauth-pkce-downgrade',
        title: 'Optional PKCE code_verifier check permitting downgrade',
        difficulty: 'practitioner',
        summary:
          'Ensure token endpoints mandate S256 PKCE verification consistently for all public clients.',
      },
      {
        id: 'ch02-oauth-email-link',
        title: 'Automatic account merge on unverified third-party email claim',
        difficulty: 'practitioner',
        summary:
          'Require verified email confirmation and stable provider subject IDs before merging accounts.',
      },
      {
        id: 'ch02-oauth-scope-escalation',
        title: 'Insufficient scope validation on delegated API resource routes',
        difficulty: 'practitioner',
        summary:
          'Verify resource servers inspect both audience and granular scope claims on every API call.',
      },
      {
        id: 'ch02-oauth-token-replay',
        title: 'Cross-client OIDC ID token confusion missing azp/aud check',
        difficulty: 'expert',
        summary:
          'Confirm relying parties reject ID tokens issued for another OAuth client ID in multi-app suites.',
      },
      {
        id: 'ch02-oauth-dynamic-reg',
        title: 'Unvalidated metadata in OAuth dynamic client registration',
        difficulty: 'expert',
        summary:
          'Audit dynamic registration endpoints for untrusted redirect URIs, logo URIs, and client impersonation.',
      },
    ],
  },
  {
    slug: 'business-logic',
    title: 'Business logic vulnerabilities',
    standardRef: 'WSTG-BUSL · OWASP API6',
    summary:
      'Server-side pricing integrity, workflow state machines, numeric boundary validation, and domain invariant enforcement.',
    roadmapLabs: [
      {
        id: 'ch01-price-trust',
        title: 'Excessive trust in client-supplied item totals',
        difficulty: 'apprentice',
        summary:
          'Verify server-side catalog pricing lookups when checkout handlers accept client-calculated totals.',
      },
      {
        id: 'ch01-negative-quantity',
        title: 'Unvalidated negative cart quantities reducing order subtotals',
        difficulty: 'apprentice',
        summary:
          'Enforce strict positive integer bounds on line-item quantities before summing cart totals.',
      },
      {
        id: 'ch01-checkout-workflow',
        title: 'Skipping payment validation in a multi-step checkout',
        difficulty: 'practitioner',
        summary:
          'Audit server-side workflow state transitions so finalization requires verified payment completion.',
      },
      {
        id: 'ch01-coupon-loop',
        title: 'Infinite credit loop via inconsistent refund and discount rules',
        difficulty: 'practitioner',
        summary:
          'Reconcile net paid amounts against gross catalog prices when issuing partial or full refunds.',
      },
      {
        id: 'ch01-discount-stacking',
        title: 'Unbounded promotional code stacking across cart recalculations',
        difficulty: 'practitioner',
        summary:
          'Ensure promo engines enforce single-use exclusivity and floor totals at zero server-side.',
      },
      {
        id: 'ch01-currency-rounding',
        title: 'Floating-point rounding drift in multi-currency wallet transfers',
        difficulty: 'practitioner',
        summary:
          'Use integer minor units (cents) and deterministic rounding rules across currency conversions.',
      },
      {
        id: 'ch01-integer-overflow',
        title: 'Numeric boundary overflow in bulk inventory reservation logic',
        difficulty: 'expert',
        summary:
          'Enforce upper quantity ceilings and safe arithmetic checks before persisting order reservations.',
      },
      {
        id: 'ch01-approval-state-skip',
        title: 'Dual-control approval invariant bypassed via draft state replay',
        difficulty: 'expert',
        summary:
          'Lock approved payload hashes so modifying an approved request invalidates prior sign-offs.',
      },
    ],
  },
  {
    slug: 'race-conditions',
    title: 'Race conditions',
    standardRef: 'CWE-362 · WSTG-BUSL',
    summary:
      'Eliminating TOCTOU concurrency windows with atomic SQL transactions, unique constraints, and idempotency keys.',
    roadmapLabs: [
      {
        id: 'ch02-race-coupon',
        title: 'Single-use coupon redeemed multiple times via concurrency',
        difficulty: 'apprentice',
        summary:
          'Compare non-atomic check-then-update voucher redemption against atomic conditional UPDATE statements.',
      },
      {
        id: 'ch02-race-like-counter',
        title: 'Lost-update anomaly in unserialized reward balance increments',
        difficulty: 'apprentice',
        summary:
          'Observe read-modify-write anomalies under parallel requests and fix them with atomic ledger writes.',
      },
      {
        id: 'ch02-race-wallet-withdraw',
        title: 'Double-spend window on concurrent wallet withdrawal requests',
        difficulty: 'practitioner',
        summary:
          'Enforce serializable balance checks with database row locks and non-negative CHECK constraints.',
      },
      {
        id: 'ch02-race-multi-endpoint',
        title: 'Multi-endpoint cart mutation during checkout verification',
        difficulty: 'practitioner',
        summary:
          'Snapshot immutable order line items at checkout start so parallel cart edits cannot skew totals.',
      },
      {
        id: 'ch02-race-rate-limit',
        title: 'Concurrent burst bypassing non-atomic login rate counter',
        difficulty: 'practitioner',
        summary:
          'Replace check-then-increment memory counters with atomic token-bucket or sliding-window stores.',
      },
      {
        id: 'ch02-race-email-verify',
        title: 'Pending account email change race during token verification',
        difficulty: 'practitioner',
        summary:
          'Bind verification tokens to the exact target email address inside a single atomic transaction.',
      },
      {
        id: 'ch02-race-webhook-idempotency',
        title: 'Duplicate payment webhook delivery crediting account twice',
        difficulty: 'expert',
        summary:
          'Persist provider event IDs under a unique database constraint to guarantee idempotent fulfillment.',
      },
      {
        id: 'ch02-race-file-toctou',
        title: 'Temporary upload scan-then-move TOCTOU window',
        difficulty: 'expert',
        summary:
          'Isolate unverified uploads outside served roots and promote immutable content hashes atomically.',
      },
    ],
  },
  {
    slug: 'ssrf',
    title: 'Server-side request forgery (SSRF)',
    standardRef: 'OWASP A10 · API7',
    summary:
      'Hardening backend HTTP clients with egress allowlists, DNS resolution pinning, redirect controls, and metadata protection.',
    roadmapLabs: [
      {
        id: 'ch03-ssrf-localhost',
        title: 'Unrestricted stock-check URL reaching loopback admin service',
        difficulty: 'apprentice',
        summary:
          'Inspect why backend fetch helpers must validate scheme, host allowlist, and resolved IP ranges.',
      },
      {
        id: 'ch03-ssrf-private-cidr',
        title: 'Backend preview fetcher accessing RFC 1918 private subnets',
        difficulty: 'apprentice',
        summary:
          'Block link-local, loopback, and private IPv4/IPv6 ranges after DNS resolution before dialing sockets.',
      },
      {
        id: 'ch03-ssrf-filter-bypass',
        title: 'Alternative IP representations evading string-based blocklists',
        difficulty: 'practitioner',
        summary:
          'Understand why parsing canonical resolved IP addresses beats string-matching localhost blocklists.',
      },
      {
        id: 'ch03-ssrf-redirect',
        title: 'SSRF via unchecked HTTP 302 redirect from an allowed host',
        difficulty: 'practitioner',
        summary:
          'Disable automatic redirects or re-validate every redirect hop against the egress IP allowlist.',
      },
      {
        id: 'ch05-service-routing',
        title: 'Unvalidated partner feed URL reaches internal status endpoint',
        difficulty: 'practitioner',
        summary:
          'Audit outbound feed fetchers and enforce strict HTTPS scheme and hostname allowlists before routing requests.',
      },
      {
        id: 'ch03-ssrf-cloud-metadata',
        title: 'Cloud instance metadata exposure without IMDSv2 session headers',
        difficulty: 'practitioner',
        summary:
          'Require IMDSv2 hop limits and block 169.254.169.254 egress in application HTTP clients.',
      },
      {
        id: 'ch03-ssrf-dns-rebinding',
        title: 'Time-of-check DNS rebinding between URL validation and socket connect',
        difficulty: 'expert',
        summary:
          'Pin the validated IP address directly in the outbound transport agent to eliminate double DNS lookups.',
      },
      {
        id: 'ch03-ssrf-pdf-renderer',
        title: 'Server-side HTML-to-PDF renderer fetching untrusted subresources',
        difficulty: 'expert',
        summary:
          'Disable network access or route headless document renderers through a strict zero-egress sandbox.',
      },
    ],
  },
  {
    slug: 'ssti',
    title: 'Server-side template injection (SSTI)',
    standardRef: 'WSTG-INPV-18 · CWE-1336',
    summary:
      'Separating static template sources from untrusted runtime data and enforcing logic-less or sandboxed rendering.',
    roadmapLabs: [
      {
        id: 'ch03-ssti-basic',
        title: 'User input compiled directly as a server message template',
        difficulty: 'apprentice',
        summary:
          'Compare passing user strings as template context variables versus interpolating them into template source.',
      },
      {
        id: 'ch03-ssti-email-subject',
        title: 'Dynamic notification subject rendered through template engine',
        difficulty: 'apprentice',
        summary:
          'Audit transactional email builders so customer names remain plain data values rather than expressions.',
      },
      {
        id: 'ch03-ssti-error-page',
        title: 'Custom error banner interpolating raw URL path into layout',
        difficulty: 'practitioner',
        summary:
          'Ensure fallback 404/500 templates never re-compile request paths or query parameters.',
      },
      {
        id: 'ch03-ssti-doc-export',
        title: 'User-editable invoice template exposing global runtime helpers',
        difficulty: 'practitioner',
        summary:
          'Switch customizable user templates to logic-less placeholder engines with explicit variable allowlists.',
      },
      {
        id: 'ch03-ssti-blind-render',
        title: 'Deferred template evaluation inside background report worker',
        difficulty: 'practitioner',
        summary:
          'Trace asynchronous batch jobs that compile stored user strings outside interactive HTTP requests.',
      },
      {
        id: 'ch03-ssti-context-leak',
        title: 'Over-broad view context exposing application config objects',
        difficulty: 'practitioner',
        summary:
          'Minimize template view models to explicit DTO fields instead of passing request or process globals.',
      },
      {
        id: 'ch03-ssti-sandbox',
        title: 'Evaluating object-traversal gaps in restricted template sandboxes',
        difficulty: 'expert',
        summary:
          'Understand why template sandboxes are defense-in-depth rather than a substitute for logic-less data binding.',
      },
      {
        id: 'ch03-ssti-polyglot-engine',
        title: 'Identifying engine-specific expression syntax across microservices',
        difficulty: 'expert',
        summary:
          'Standardize safe rendering libraries and static linting rules across multi-language service fleets.',
      },
    ],
  },
  {
    slug: 'os-command-injection',
    title: 'OS command injection',
    standardRef: 'OWASP A03 · WSTG-INPV-12',
    summary:
      'Replacing shell string interpolation with argument-array process APIs, native libraries, and strict input allowlists.',
    roadmapLabs: [
      {
        id: 'ch03-cmdi-simple',
        title: 'Direct shell interpolation in a network diagnostics helper',
        difficulty: 'apprentice',
        summary:
          'Analyze why passing untrusted hostnames to a shell string breaks argument boundaries.',
      },
      {
        id: 'ch03-cmdi-filename',
        title: 'Unsanitized archive filename concatenated into CLI invocation',
        difficulty: 'apprentice',
        summary:
          'Replace shell-based file utilities with native language APIs or strict execFile argument arrays.',
      },
      {
        id: 'ch03-cmdi-argument-flag',
        title: 'Argument injection via leading-hyphen options without -- separator',
        difficulty: 'practitioner',
        summary:
          'Understand why even shell-free execFile calls need `--` option terminators and regex validation.',
      },
      {
        id: 'ch03-cmdi-blind',
        title: 'Blind command execution flaw in asynchronous export utility',
        difficulty: 'practitioner',
        summary:
          'Review silent background subprocess invocations where output is not returned to the HTTP caller.',
      },
      {
        id: 'ch03-cmdi-filter-bypass',
        title: 'Incomplete character denylist on diagnostic command parameters',
        difficulty: 'practitioner',
        summary:
          'Compare fragile character stripping against strict allowlist schemas and shell-less spawning.',
      },
      {
        id: 'ch03-cmdi-env-var',
        title: 'Untrusted user values forwarded into subprocess environment variables',
        difficulty: 'practitioner',
        summary:
          'Audit child-process env objects to avoid exposing loader or interpreter control variables.',
      },
      {
        id: 'ch03-cmdi-path-lookup',
        title: 'Unqualified binary resolution relying on mutable PATH entries',
        difficulty: 'expert',
        summary:
          'Pin absolute executable paths and minimal least-privilege container capabilities for worker jobs.',
      },
      {
        id: 'ch03-cmdi-pipeline-escape',
        title: 'Multi-stage document conversion pipeline shell wrapper hardening',
        difficulty: 'expert',
        summary:
          'Refactor chained shell pipelines into isolated non-root worker processes with strict seccomp profiles.',
      },
    ],
  },
  {
    slug: 'xxe',
    title: 'XML external entity (XXE)',
    standardRef: 'WSTG-INPV-07 · CWE-611',
    summary:
      'Disabling DTD processing and external entity resolution across XML, SVG, DOCX, and SOAP document parsers.',
    roadmapLabs: [
      {
        id: 'ch03-xxe-files',
        title: 'External DTD entity resolution enabled on product import API',
        difficulty: 'apprentice',
        summary:
          'Inspect default XML parser settings and verify disabling DOCTYPE declarations closes local file access.',
      },
      {
        id: 'ch03-xxe-ssrf',
        title: 'Outbound HTTP entity fetch triggered by XML parser defaults',
        difficulty: 'apprentice',
        summary:
          'Disable external general and parameter entities to prevent XML inputs from initiating backend requests.',
      },
      {
        id: 'ch03-xxe-svg-upload',
        title: 'Unsafe XML parsing during uploaded SVG image processing',
        difficulty: 'practitioner',
        summary:
          'Audit image conversion libraries that treat SVG uploads as full XML documents with entity support.',
      },
      {
        id: 'ch03-xxe-xinclude',
        title: 'XInclude processing enabled inside embedded XML fragments',
        difficulty: 'practitioner',
        summary:
          'Verify parsers disable XInclude resolution alongside DTDs when untrusted strings enter XML bodies.',
      },
      {
        id: 'ch03-xxe-billion-laughs',
        title: 'Entity expansion denial of service in unhardened XML endpoint',
        difficulty: 'practitioner',
        summary:
          'Configure strict entity expansion limits and body size caps to defend against XML bomb payloads.',
      },
      {
        id: 'ch03-xxe-content-type',
        title: 'JSON API silently parsing application/xml request bodies',
        difficulty: 'practitioner',
        summary:
          'Enforce explicit Content-Type allowlists so legacy XML body parsers are never reachable on JSON routes.',
      },
      {
        id: 'ch03-xxe-blind-oob',
        title: 'Parameter entity evaluation in silent XML validation service',
        difficulty: 'expert',
        summary:
          'Verify external DTD loading is disabled even when XML endpoints return only generic status codes.',
      },
      {
        id: 'ch03-xxe-office-archive',
        title: 'XML metadata parsing flaws inside uploaded OOXML spreadsheets',
        difficulty: 'expert',
        summary:
          'Harden zip-based office document importers against both unsafe XML entities and zip-slip entries.',
      },
    ],
  },
  {
    slug: 'path-traversal',
    title: 'Path traversal',
    standardRef: 'OWASP A01 · WSTG-ATHZ-01',
    summary:
      'Enforcing root containment via canonical path resolution, realpath checks, and opaque file identifiers.',
    roadmapLabs: [
      {
        id: 'ch03-file-viewer',
        title: 'Uncontained brochure file lookup in virtual storage',
        difficulty: 'apprentice',
        summary:
          'Examine why missing path normalization in a virtual file store permits escaping the public brochure folder.',
      },
      {
        id: 'ch05-path-simple',
        title: 'Relative segment escape on a product media endpoint',
        difficulty: 'apprentice',
        summary:
          'Verify canonical path containment against the configured public asset base directory.',
      },
      {
        id: 'ch05-path-absolute',
        title: 'Unchecked absolute path override in path.resolve call',
        difficulty: 'apprentice',
        summary:
          'Understand how passing a leading slash into path.resolve discards the intended base directory.',
      },
      {
        id: 'ch05-path-filter',
        title: 'Non-recursive traversal sequence stripping flaw',
        difficulty: 'practitioner',
        summary:
          'Compare single-pass string replacement against canonicalization followed by strict base-prefix checks.',
      },
      {
        id: 'ch05-path-double-encode',
        title: 'Double URL decoding mismatch between proxy and file handler',
        difficulty: 'practitioner',
        summary:
          'Decode request paths exactly once and validate the canonical resolved path after normalization.',
      },
      {
        id: 'ch05-path-prefix-boundary',
        title: 'Missing trailing path separator in startsWith containment check',
        difficulty: 'practitioner',
        summary:
          'Prevent sibling-directory access (e.g., /assets-private matching /assets) by checking path.sep boundaries.',
      },
      {
        id: 'ch05-path-zip-slip',
        title: 'Archive extraction path traversal (Zip Slip) in bulk importer',
        difficulty: 'expert',
        summary:
          'Validate every extracted archive entry path against the destination root before writing bytes.',
      },
      {
        id: 'ch05-path-symlink',
        title: 'Symlink resolution escaping containerized storage root',
        difficulty: 'expert',
        summary:
          'Resolve fs.realpath after rejecting symbolic links and map user downloads through opaque database IDs.',
      },
    ],
  },
  {
    slug: 'file-upload',
    title: 'File upload vulnerabilities',
    standardRef: 'WSTG-BUSL-08 · CWE-434',
    summary:
      'Validating file signatures, randomizing stored filenames, isolating media domains, and serving safe Content-Disposition headers.',
    roadmapLabs: [
      {
        id: 'ch05-upload-mime',
        title: 'Trusting client-supplied Content-Type header on avatar upload',
        difficulty: 'apprentice',
        summary:
          'Inspect why MIME headers are caller-controlled and verify magic bytes alongside strict allowlists.',
      },
      {
        id: 'ch05-upload-extension',
        title: 'Incomplete extension denylist permitting alternate active types',
        difficulty: 'apprentice',
        summary:
          'Replace extension blocklists with an explicit allowlist of safe static media formats.',
      },
      {
        id: 'ch05-upload-filename-path',
        title: 'Unsanitized original filename writing outside uploads folder',
        difficulty: 'practitioner',
        summary:
          'Generate random UUID storage keys instead of trusting client-provided multipart filenames.',
      },
      {
        id: 'ch05-upload-svg-xss',
        title: 'Uploaded SVG rendered inline on the primary application origin',
        difficulty: 'practitioner',
        summary:
          'Serve user uploads from a sandboxed origin with Content-Disposition: attachment and nosniff.',
      },
      {
        id: 'ch05-upload-polyglot',
        title: 'Magic-byte check without re-encoding image payload bytes',
        difficulty: 'practitioner',
        summary:
          'Re-encode uploaded images through a hardened image library to strip embedded metadata and trailing data.',
      },
      {
        id: 'ch05-upload-size-dos',
        title: 'Missing multipart size limits and decompression bomb protection',
        difficulty: 'practitioner',
        summary:
          'Enforce streaming byte caps, pixel-dimension limits, and per-tenant storage quotas.',
      },
      {
        id: 'ch05-upload-double-ext',
        title: 'Reverse-proxy static handler misinterpreting double extensions',
        difficulty: 'expert',
        summary:
          'Audit web-server handler precedence so uploaded files are never routed to script interpreters.',
      },
      {
        id: 'ch05-upload-presigned-url',
        title: 'Overly permissive cloud storage presigned upload policy',
        difficulty: 'expert',
        summary:
          'Constrain presigned S3/GCS policies with exact content-length ranges, key prefixes, and short expirations.',
      },
    ],
  },
  {
    slug: 'insecure-deserialization',
    title: 'Insecure deserialization',
    standardRef: 'OWASP A08 · CWE-502',
    summary:
      'Preferring strict schema-validated JSON over native object serialization and verifying integrity before decoding state.',
    roadmapLabs: [
      {
        id: 'ch03-deser-cookie',
        title: 'Privilege modification in unsigned serialized session cookie',
        difficulty: 'apprentice',
        summary:
          'Verify why client-stored session state must be cryptographically authenticated or kept server-side.',
      },
      {
        id: 'ch03-deser-json-schema',
        title: 'Unvalidated polymorphic JSON type field altering server logic',
        difficulty: 'apprentice',
        summary:
          'Validate incoming payloads with strict Zod schemas that reject unexpected discriminators and keys.',
      },
      {
        id: 'ch03-deser-type-juggle',
        title: 'Loose type coercion flaw in deserialized credential comparison',
        difficulty: 'practitioner',
        summary:
          'Enforce strict primitive types and constant-time equality checks on decoded authentication payloads.',
      },
      {
        id: 'ch03-deser-yaml-load',
        title: 'Unsafe YAML loader instantiating arbitrary runtime tags',
        difficulty: 'practitioner',
        summary:
          'Always use safe schema modes when parsing YAML configuration uploads from external users.',
      },
      {
        id: 'ch03-deser-cache-poison',
        title: 'Shared cache layer storing unverified serialized session graphs',
        difficulty: 'practitioner',
        summary:
          'Authenticate cached object blobs and migrate shared session stores to plain typed JSON structures.',
      },
      {
        id: 'ch03-deser-xml-binding',
        title: 'Unrestricted XML object binder instantiating unintended classes',
        difficulty: 'practitioner',
        summary:
          'Configure explicit class allowlists on legacy XML/SOAP serializers during incremental modernization.',
      },
      {
        id: 'ch03-deser-gadgets',
        title: 'Runtime gadget-chain risk in native binary deserializers',
        difficulty: 'expert',
        summary:
          'Analyze why runtime denylists fail against library gadget chains and design safe wire-format migrations.',
      },
      {
        id: 'ch03-deser-signed-key-drift',
        title: 'Integrity bypass from accepting legacy unsigned fallback cookies',
        difficulty: 'expert',
        summary:
          'Plan zero-downtime key rotations that retire legacy unauthenticated formats cleanly without fallback gaps.',
      },
    ],
  },
  {
    slug: 'nosql-injection',
    title: 'NoSQL injection',
    standardRef: 'OWASP A03 · WSTG-INPV-05',
    summary:
      'Preventing document-store operator injection by validating primitive field types and disallowing raw query objects.',
    roadmapLabs: [
      {
        id: 'ch03-nosql-auth',
        title: 'Document query operator accepted in JSON login handler',
        difficulty: 'apprentice',
        summary:
          'Ensure login handlers require primitive string inputs before building document database filters.',
      },
      {
        id: 'ch03-nosql-filter-param',
        title: 'Nested query-string bracket syntax injecting filter operators',
        difficulty: 'apprentice',
        summary:
          'Inspect how extended query parsers turn URL brackets into objects and enforce strict string coercion.',
      },
      {
        id: 'ch03-nosql-update-op',
        title: 'Untrusted update modifiers accepted in profile PATCH body',
        difficulty: 'practitioner',
        summary:
          'Construct explicit $set maps from allowlisted fields rather than passing raw request bodies to updateOne.',
      },
      {
        id: 'ch03-nosql-extract',
        title: 'Regex operator inference exposing hidden document attributes',
        difficulty: 'practitioner',
        summary:
          'Disable arbitrary regex query operators on user-supplied search strings and escape special characters.',
      },
      {
        id: 'ch03-nosql-redos',
        title: 'Catastrophic backtracking via user-supplied regex query filters',
        difficulty: 'practitioner',
        summary:
          'Replace raw regex matching with indexed prefix search or bounded text indexes with query timeouts.',
      },
      {
        id: 'ch03-nosql-projection',
        title: 'Caller-controlled field projection leaking internal metadata',
        difficulty: 'practitioner',
        summary:
          'Map public API view presets to server-owned field projections instead of accepting raw projection maps.',
      },
      {
        id: 'ch03-nosql-where-eval',
        title: 'Server-side JavaScript predicate evaluation in legacy $where query',
        difficulty: 'expert',
        summary:
          'Eliminate server-side script operators in favor of native aggregation stages and strict schema validation.',
      },
      {
        id: 'ch03-nosql-agg-pipeline',
        title: 'Untrusted aggregation stage injection in analytics endpoint',
        difficulty: 'expert',
        summary:
          'Compile analytics filters through typed DSL builders rather than merging user JSON into pipeline stages.',
      },
    ],
  },
  {
    slug: 'graphql',
    title: 'GraphQL API security',
    standardRef: 'OWASP API1 / API3 / API4',
    summary:
      'Enforcing resolver-level authorization, query depth/complexity budgets, persisted queries, and schema hygiene.',
    roadmapLabs: [
      {
        id: 'ch05-graphql-introspection',
        title: 'GraphQL schema introspection exposes internal audit query',
        difficulty: 'apprentice',
        summary:
          'Review schema visibility controls and understand why disabling introspection complements resolver-level authorization.',
      },
      {
        id: 'ch05-graphql-private',
        title: 'Missing field-level authorization on nested GraphQL resolvers',
        difficulty: 'apprentice',
        summary:
          'Verify authorization inside every domain resolver rather than only on top-level root queries.',
      },
      {
        id: 'ch05-graphql-suggestions',
        title: 'Schema field enumeration via verbose GraphQL did-you-mean hints',
        difficulty: 'practitioner',
        summary:
          'Audit error masking and disable field suggestion diagnostics on public production GraphQL gateways.',
      },
      {
        id: 'ch05-graphql-batching',
        title: 'Unthrottled GraphQL query aliasing bypasses loyalty lookup limit',
        difficulty: 'practitioner',
        summary:
          'Replace HTTP request counting with operation-cost budgeting and alias count ceilings.',
      },
      {
        id: 'ch05-graphql-depth-dos',
        title: 'Unbounded recursive relation depth exhausting resolver memory',
        difficulty: 'practitioner',
        summary:
          'Enforce static query depth limits, pagination caps, and complexity analyzers before execution.',
      },
      {
        id: 'ch05-graphql-csrf-get',
        title: 'Mutation accepted over GET or URL-encoded form content types',
        difficulty: 'practitioner',
        summary:
          'Restrict mutations to application/json POST requests with explicit CSRF header or token validation.',
      },
      {
        id: 'ch05-graphql-dataloader-leak',
        title: 'Cross-request DataLoader cache leaking records between tenants',
        difficulty: 'expert',
        summary:
          'Instantiate per-request DataLoader caches scoped cleanly to the authenticated caller context.',
      },
      {
        id: 'ch05-graphql-federation-authz',
        title: 'Subgraph entity resolver trusting unverified gateway headers',
        difficulty: 'expert',
        summary:
          'Authenticate internal federation traffic with mTLS or signed service tokens and enforce subgraph RBAC.',
      },
    ],
  },
  {
    slug: 'api-testing',
    title: 'REST API security',
    standardRef: 'OWASP API Security Top 10',
    summary:
      'Securing OpenAPI inventory, schema validation, pagination budgets, versioning hygiene, and internal parameter encoding.',
    roadmapLabs: [
      {
        id: 'ch05-api-docs',
        title: 'Discovering undocumented routes via exposed OpenAPI specification',
        difficulty: 'apprentice',
        summary:
          'Audit exposed API documentation and verify every documented and internal route enforces role checks.',
      },
      {
        id: 'ch05-api-excessive-data',
        title: 'Excessive data exposure returning full database entities to clients',
        difficulty: 'apprentice',
        summary:
          'Project explicit response DTOs so internal flags, hashes, and audit metadata never leave the server.',
      },
      {
        id: 'ch05-api-mass-assign',
        title: 'Unfiltered PATCH payload modifying read-only account tier fields',
        difficulty: 'apprentice',
        summary:
          'Define strict input schemas per endpoint and reject unknown fields rather than spreading req.body.',
      },
      {
        id: 'ch05-api-sspp',
        title: 'Server-side parameter pollution in internal microservice calls',
        difficulty: 'practitioner',
        summary:
          'Use structured URLSearchParams encoding when forwarding user input to downstream backend APIs.',
      },
      {
        id: 'ch05-api-version-drift',
        title: 'Deprecated v1 endpoint remaining active without v2 security fixes',
        difficulty: 'practitioner',
        summary:
          'Maintain a complete API inventory and decommission legacy versions once clients migrate.',
      },
      {
        id: 'ch05-api-pagination-dos',
        title: 'Unbounded limit parameter allowing full-table memory exhaustion',
        difficulty: 'practitioner',
        summary:
          'Clamp page sizes server-side and enforce cursor-based pagination with rate and payload ceilings.',
      },
      {
        id: 'ch05-api-content-negotiation',
        title: 'Content-Type parser mismatch bypassing API gateway validation',
        difficulty: 'expert',
        summary:
          'Align edge WAF/gateway JSON parsing rules with backend framework parser strictness.',
      },
      {
        id: 'ch05-api-webhook-replay',
        title: 'Unverified webhook signatures and missing timestamp replay windows',
        difficulty: 'expert',
        summary:
          'Verify HMAC signatures over raw request bytes and reject timestamps outside a bounded tolerance window.',
      },
    ],
  },
  {
    slug: 'request-smuggling',
    title: 'HTTP request smuggling',
    standardRef: 'WSTG-INPV-15 · CWE-444',
    summary:
      'Eliminating front-end/back-end HTTP framing discrepancies via end-to-end HTTP/2, strict RFC 9112 parsing, and connection isolation.',
    roadmapLabs: [
      {
        id: 'ch05-smuggle-ambiguous-hdr',
        title: 'Ambiguous Content-Length and Transfer-Encoding header handling',
        difficulty: 'apprentice',
        summary:
          'Learn why RFC 9112 requires rejecting requests carrying conflicting body-length framing headers.',
      },
      {
        id: 'ch05-smuggle-duplicate-cl',
        title: 'Duplicate Content-Length headers interpreted inconsistently by proxies',
        difficulty: 'apprentice',
        summary:
          'Verify reverse proxies reject duplicate or malformed Content-Length headers with HTTP 400.',
      },
      {
        id: 'ch05-smuggle-clte',
        title: 'Confirming a CL.TE framing discrepancy via differential responses',
        difficulty: 'practitioner',
        summary:
          'Analyze how front-end Content-Length and back-end chunked parsing cause request queue desynchronization.',
      },
      {
        id: 'ch05-smuggle-tecl',
        title: 'TE.CL desynchronization across legacy reverse-proxy pools',
        difficulty: 'practitioner',
        summary:
          'Inspect connection reuse risks when front-end proxies forward chunked bodies to length-based origins.',
      },
      {
        id: 'ch05-smuggle-te-obfuscation',
        title: 'Malformed Transfer-Encoding header normalization mismatch',
        difficulty: 'practitioner',
        summary:
          'Harden edge proxies to strictly normalize or reject non-standard Transfer-Encoding token values.',
      },
      {
        id: 'ch05-smuggle-client-desync',
        title: 'Browser-side connection reuse desynchronization on static routes',
        difficulty: 'practitioner',
        summary:
          'Ensure servers drain or close keep-alive connections cleanly when rejecting unexpected request bodies.',
      },
      {
        id: 'ch05-smuggle-h2',
        title: 'HTTP/2-to-HTTP/1.1 downgrade framing mismatch in edge gateways',
        difficulty: 'expert',
        summary:
          'Enable end-to-end HTTP/2 to upstreams and validate pseudo-headers strictly during protocol translation.',
      },
      {
        id: 'ch05-smuggle-h2-tunnel',
        title: 'Header CRLF validation during HTTP/2 request translation',
        difficulty: 'expert',
        summary:
          'Enforce strict header name and value validation across HTTP/2 binary frames before downstream proxying.',
      },
    ],
  },
  {
    slug: 'host-header',
    title: 'HTTP Host header attacks',
    standardRef: 'WSTG-CONF · CWE-644',
    summary:
      'Preventing password-reset poisoning, virtual-host routing confusion, and cache-key flaws by pinning canonical server origins.',
    roadmapLabs: [
      {
        id: 'ch05-host-reset',
        title: 'Password reset link built from untrusted request Host header',
        difficulty: 'apprentice',
        summary:
          'Generate absolute links from a pinned server configuration (WEB_ORIGIN) instead of req.headers.host.',
      },
      {
        id: 'ch05-host-x-forwarded',
        title: 'Unvalidated X-Forwarded-Host overriding canonical URLs',
        difficulty: 'apprentice',
        summary:
          'Ignore forwarding headers unless trustProxy is strictly scoped to verified edge load balancers.',
      },
      {
        id: 'ch05-host-absolute-uri',
        title: 'Absolute request-target URI conflicting with Host header',
        difficulty: 'practitioner',
        summary:
          'Ensure proxies and origin servers agree on host selection when HTTP/1.1 absolute-form URIs arrive.',
      },
      {
        id: 'ch05-host-routing',
        title: 'Ambiguous Host header routing traffic to internal virtual hosts',
        difficulty: 'practitioner',
        summary:
          'Configure an explicit default-deny virtual host at the reverse proxy for unrecognized Host values.',
      },
      {
        id: 'ch05-host-auth-bypass',
        title: 'Local-only admin middleware trusting Host: localhost header',
        difficulty: 'practitioner',
        summary:
          'Bind internal admin interfaces to loopback sockets and require strong auth instead of checking Host.',
      },
      {
        id: 'ch05-host-dangling-link',
        title: 'Email verification template injecting unvalidated Host port',
        difficulty: 'practitioner',
        summary:
          'Validate both hostname and port against a strict origin allowlist before composing outbound links.',
      },
      {
        id: 'ch05-host-cache-split',
        title: 'Host header discrepancy between CDN cache key and origin template',
        difficulty: 'expert',
        summary:
          'Align CDN host forwarding rules with origin canonical host configuration to prevent cached link drift.',
      },
      {
        id: 'ch05-host-multi-tenant',
        title: 'Subdomain tenant resolution flaw via duplicate Host headers',
        difficulty: 'expert',
        summary:
          'Reject requests with multiple Host headers and normalize tenant host lookup tables deterministically.',
      },
    ],
  },
  {
    slug: 'web-cache',
    title: 'Web cache poisoning & deception',
    standardRef: 'WSTG-CONF · CWE-525',
    summary:
      'Aligning CDN cache keys with origin rendering, enforcing private Cache-Control on authenticated routes, and normalizing path rules.',
    roadmapLabs: [
      {
        id: 'ch04-cache-private-hdr',
        title: 'Authenticated profile page missing Cache-Control: private, no-store',
        difficulty: 'apprentice',
        summary:
          'Verify strict cache headers on session-dependent responses so shared proxies never store user data.',
      },
      {
        id: 'ch04-cache-static-ext',
        title: 'CDN caching dynamic API output based solely on URL suffix',
        difficulty: 'apprentice',
        summary:
          'Base cache eligibility on origin Cache-Control headers and Content-Type rather than URL extensions.',
      },
      {
        id: 'ch05-cache-headers',
        title: 'Unkeyed proxy host header reflected in cached CDN catalog response',
        difficulty: 'practitioner',
        summary:
          'Ensure every forwarding header influencing cached CDN asset origins is ignored or keyed in Vary/cache keys.',
      },
      {
        id: 'ch04-cache-deception',
        title: 'Web cache deception via path delimiter discrepancy',
        difficulty: 'practitioner',
        summary:
          'Align router path-segment parsing between CDN edge rules and backend web frameworks.',
      },
      {
        id: 'ch04-cache-unkeyed-cookie',
        title: 'Unkeyed preference cookie reflected inside a cached HTML fragment',
        difficulty: 'practitioner',
        summary:
          'Audit cached layout templates to ensure personalized cookie values are rendered only client-side or uncached.',
      },
      {
        id: 'ch04-cache-query-cloaking',
        title: 'Parameter cloaking from inconsistent query delimiter parsing',
        difficulty: 'practitioner',
        summary:
          'Standardize query parameter parsing (e.g., rejecting semicolon separators) across edge and origin layers.',
      },
      {
        id: 'ch04-cache-fat-get',
        title: 'Origin framework reading request body on cached GET requests',
        difficulty: 'expert',
        summary:
          'Ignore message bodies on GET/HEAD handlers so unkeyed body parameters never alter cached responses.',
      },
      {
        id: 'ch04-cache-normalization',
        title: 'Dot-segment URL normalization mismatch between CDN and origin',
        difficulty: 'expert',
        summary:
          'Enforce canonical path normalization at the edge before applying cache storage and access policies.',
      },
    ],
  },
  {
    slug: 'prototype-pollution',
    title: 'Prototype pollution',
    standardRef: 'CWE-1321 · JS Security',
    summary:
      'Hardening recursive object merges, query parsers, and config loaders against __proto__, constructor, and prototype key tampering.',
    roadmapLabs: [
      {
        id: 'ch04-proto-merge-basic',
        title: 'Recursive deep-merge helper accepting __proto__ keys',
        difficulty: 'apprentice',
        summary:
          'Block __proto__, constructor, and prototype keys and prefer Object.create(null) maps for untrusted dictionaries.',
      },
      {
        id: 'ch04-proto-query-parse',
        title: 'Client-side URL query parser populating nested object paths',
        difficulty: 'apprentice',
        summary:
          'Use URLSearchParams or schema-validated flat keys instead of recursive dotted-key object hydration.',
      },
      {
        id: 'ch04-proto-client',
        title: 'Client-side prototype pollution reaching an unsafe DOM option sink',
        difficulty: 'practitioner',
        summary:
          'Trace how inherited fallback options flow into DOM widgets and enforce Object.hasOwn checks.',
      },
      {
        id: 'ch04-proto-json-patch',
        title: 'Unrestricted JSON Merge Patch modifying inherited config defaults',
        difficulty: 'practitioner',
        summary:
          'Validate patch target paths against an explicit allowlist of mutable schema properties.',
      },
      {
        id: 'ch04-proto-server-status',
        title: 'Server-side prototype pollution altering Express response defaults',
        difficulty: 'practitioner',
        summary:
          'Audit JSON body deserializers and recursive utilities on Node.js APIs for prototype-chain leakage.',
      },
      {
        id: 'ch04-proto-own-property',
        title: 'Authorization map lookup missing Object.hasOwn guard',
        difficulty: 'practitioner',
        summary:
          'Replace plain object lookup tables with ES6 Map instances for role and permission checks.',
      },
      {
        id: 'ch04-proto-server',
        title: 'Server-side prototype pollution influencing privileged feature flags',
        difficulty: 'expert',
        summary:
          'Combine strict Zod schemas, frozen Object.prototype hardening, and isolated flag evaluation contexts.',
      },
      {
        id: 'ch04-proto-child-env',
        title: 'Inherited options reaching Node.js child_process spawn configuration',
        difficulty: 'expert',
        summary:
          'Construct child-process option objects explicitly with null prototypes and zero dynamic spreading.',
      },
    ],
  },
  {
    slug: 'websockets',
    title: 'WebSockets security',
    standardRef: 'WSTG-CLNT-10',
    summary:
      'Validating WebSocket handshake Origin headers, authenticating per-message authorization, and enforcing frame rate/size budgets.',
    roadmapLabs: [
      {
        id: 'ch04-ws-message',
        title: 'Server trusting client-filtered chat frames on WebSocket channel',
        difficulty: 'apprentice',
        summary:
          'Apply full server-side schema validation and output encoding to every inbound WebSocket message.',
      },
      {
        id: 'ch04-ws-plaintext',
        title: 'Unencrypted ws:// fallback on an authenticated HTTPS portal',
        difficulty: 'apprentice',
        summary:
          'Enforce wss:// exclusively and apply HSTS + CSP connect-src allowlists for realtime sockets.',
      },
      {
        id: 'ch04-ws-cswsh',
        title: 'Cross-site WebSocket hijacking from missing Origin validation',
        difficulty: 'practitioner',
        summary:
          'Verify the Origin header strictly during the HTTP Upgrade handshake and bind one-time connection tickets.',
      },
      {
        id: 'ch04-ws-room-idor',
        title: 'Missing room membership check on subscribe WebSocket event',
        difficulty: 'practitioner',
        summary:
          'Authorize channel subscriptions and broadcasts against tenant membership on every socket event.',
      },
      {
        id: 'ch04-ws-token-query',
        title: 'Long-lived bearer token passed in WebSocket URL query string',
        difficulty: 'practitioner',
        summary:
          'Replace query-string session tokens with short-lived single-use handshake tickets to avoid log leakage.',
      },
      {
        id: 'ch04-ws-session-expiry',
        title: 'Long-lived WebSocket remaining active after user logout or ban',
        difficulty: 'practitioner',
        summary:
          'Revalidate session revocation state periodically and terminate active sockets on account sign-out.',
      },
      {
        id: 'ch04-ws-frame-flood',
        title: 'Missing maxPayload and per-socket message throttling controls',
        difficulty: 'expert',
        summary:
          'Configure strict frame byte ceilings, heartbeat timeouts, and sliding-window message quotas.',
      },
      {
        id: 'ch04-ws-binary-deser',
        title: 'Unvalidated binary RPC frame schema in realtime collaboration gateway',
        difficulty: 'expert',
        summary:
          'Enforce strict versioned schema decoders and per-opcode permission matrices on binary sockets.',
      },
    ],
  },
  {
    slug: 'information-disclosure',
    title: 'Information disclosure',
    standardRef: 'WSTG-ERRH · WSTG-INFO',
    summary:
      'Preventing exposure of stack traces, diagnostic panels, source maps, backup artifacts, and internal infrastructure metadata.',
    roadmapLabs: [
      {
        id: 'ch01-info-errors',
        title: 'Exposed diagnostics and configuration metadata',
        difficulty: 'apprentice',
        summary:
          'Audit unhandled exception responses and unauthenticated diagnostic routes that leak internal details.',
      },
      {
        id: 'ch01-info-debug-route',
        title: 'Development status page accidentally left enabled in production',
        difficulty: 'apprentice',
        summary:
          'Gate internal health endpoints strictly and separate liveness checks from verbose runtime metrics.',
      },
      {
        id: 'ch01-info-backup-file',
        title: 'Editor backup and archive artifacts served from public web root',
        difficulty: 'apprentice',
        summary:
          'Keep source builds outside the static web root and deploy only curated build artifacts.',
      },
      {
        id: 'ch01-info-vcs',
        title: 'Version control metadata exposed through static file serving',
        difficulty: 'practitioner',
        summary:
          'Block dotfiles at the web server and ensure container images omit .git directories entirely.',
      },
      {
        id: 'ch01-info-sourcemaps',
        title: 'Unrestricted frontend source maps exposing internal admin routes',
        difficulty: 'practitioner',
        summary:
          'Upload source maps privately to error tracking tools instead of publishing .map files publicly.',
      },
      {
        id: 'ch01-info-header-banner',
        title: 'Server version banners and internal proxy headers leaked to clients',
        difficulty: 'practitioner',
        summary:
          'Disable X-Powered-By and strip upstream infrastructure headers at the edge reverse proxy.',
      },
      {
        id: 'ch01-info-log-redaction',
        title: 'Structured error logs echoing bearer tokens and session cookies',
        difficulty: 'expert',
        summary:
          'Implement centralized secret redaction middleware across HTTP logs, traces, and crash reports.',
      },
      {
        id: 'ch01-info-timing-oracle',
        title: 'Cross-tenant record existence inferred from response metadata size',
        difficulty: 'expert',
        summary:
          'Return uniform 404/403 status codes and normalized error shapes for unauthorized resource lookups.',
      },
    ],
  },
  {
    slug: 'cryptography',
    title: 'Cryptography & secrets hygiene',
    standardRef: 'OWASP A02 · WSTG-CRYP',
    summary:
      'Using CSPRNGs, modern password KDFs, authenticated encryption, constant-time comparisons, and clean secret rotation.',
    roadmapLabs: [
      {
        id: 'ch02-crypto-weak-hash',
        title: 'Unsalted fast digest used for account password storage',
        difficulty: 'apprentice',
        summary:
          'Migrate password storage from fast hashes to memory-hard KDFs such as scrypt or Argon2id.',
      },
      {
        id: 'ch02-crypto-math-random',
        title: 'Session identifiers derived from non-cryptographic Math.random()',
        difficulty: 'apprentice',
        summary:
          'Generate all security tokens exclusively from crypto.randomBytes with at least 128 bits of entropy.',
      },
      {
        id: 'ch02-crypto-weak-token',
        title: 'Predictable password reset tokens generated from timestamp seed',
        difficulty: 'practitioner',
        summary:
          'Analyze deterministic token construction and replace it with opaque CSPRNG tokens stored hashed.',
      },
      {
        id: 'ch02-crypto-timing-mac',
        title: 'Non-constant-time string equality on HMAC webhook signatures',
        difficulty: 'practitioner',
        summary:
          'Use crypto.timingSafeEqual over fixed-length digests to prevent signature timing side channels.',
      },
      {
        id: 'ch02-crypto-ecb-mode',
        title: 'Unauthenticated ECB cipher mode revealing structured token blocks',
        difficulty: 'practitioner',
        summary:
          'Replace deterministic block modes with authenticated encryption (AES-256-GCM) and unique nonces.',
      },
      {
        id: 'ch02-crypto-nonce-reuse',
        title: 'Static IV/nonce reuse across AES-GCM encrypted cookie payloads',
        difficulty: 'practitioner',
        summary:
          'Generate fresh 96-bit random nonces per encryption operation and bind associated context (AAD).',
      },
      {
        id: 'ch02-crypto-padding-oracle',
        title: 'Distinct decryption error messages exposing a CBC padding oracle',
        difficulty: 'expert',
        summary:
          'Adopt AEAD ciphers (encrypt-then-MAC / AES-GCM) and return uniform opaque authentication errors.',
      },
      {
        id: 'ch02-crypto-key-rotation',
        title: 'Zero-downtime HMAC key rotation and domain-separated subkeys',
        difficulty: 'expert',
        summary:
          'Derive purpose-scoped subkeys with HKDF/HMAC and verify grace-window previous keys cleanly.',
      },
    ],
  },
  {
    slug: 'llm-security',
    title: 'Web LLM & AI agent attacks',
    standardRef: 'OWASP LLM Top 10 (2026)',
    summary:
      'Defending AI features against prompt injection, indirect untrusted context, excessive tool agency, and unsafe output rendering.',
    roadmapLabs: [
      {
        id: 'ch06-llm-agency',
        title: 'AI support assistant granted over-privileged internal account tools',
        difficulty: 'apprentice',
        summary:
          'Apply least-privilege tool scopes and explicit user confirmation before state-changing AI actions.',
      },
      {
        id: 'ch06-llm-system-leak',
        title: 'Confidential API keys placed inside model system instructions',
        difficulty: 'apprentice',
        summary:
          'Keep secrets strictly outside prompts and enforce all access boundaries in backend code.',
      },
      {
        id: 'ch06-llm-indirect',
        title: 'Indirect prompt injection embedded in untrusted product reviews',
        difficulty: 'practitioner',
        summary:
          'Treat retrieved documents as untrusted data and enforce server-side policy checks on every tool call.',
      },
      {
        id: 'ch06-llm-rag-acl',
        title: 'Cross-tenant document leakage in shared vector RAG index',
        difficulty: 'practitioner',
        summary:
          'Filter vector retrieval queries strictly by authenticated tenant and document ACL metadata.',
      },
      {
        id: 'ch05-mcp-tool-scope',
        title: 'Unscoped MCP diagnostic tool exposed in support assistant registry',
        difficulty: 'practitioner',
        summary:
          'Audit MCP tool registries and verify that internal-ops assistant tools enforce server-side role authorization.',
      },
      {
        id: 'ch06-llm-markdown-exfil',
        title: 'Untrusted external image links rendered inside AI chat responses',
        difficulty: 'practitioner',
        summary:
          'Sanitize Markdown image/link origins and apply strict CSP img-src rules on AI conversation UIs.',
      },
      {
        id: 'ch05-rag-scope',
        title: 'Knowledge assistant RAG search omits document clearance filter',
        difficulty: 'expert',
        summary:
          'Derive RAG document clearance filters strictly from authenticated server-side role claims before retrieving chunks.',
      },
      {
        id: 'ch06-llm-budget-dos',
        title: 'Unbounded recursive agent loops exhausting token and tool budgets',
        difficulty: 'expert',
        summary:
          'Enforce per-session turn caps, tool call ceilings, latency budgets, and circuit breakers.',
      },
    ],
  },
  {
    slug: 'mcp-security',
    title: 'MCP server vulnerabilities',
    standardRef: 'Agent & Tool Protocol Security',
    summary:
      'Hardening Model Context Protocol servers with per-tool RBAC, parameterized handlers, strict OAuth flows, and egress boundaries.',
    roadmapLabs: [
      {
        id: 'ch06-mcp-authz',
        title: 'Broken access control on an unlisted MCP server tool',
        difficulty: 'apprentice',
        summary:
          'Verify every registered MCP tool enforces server-side caller authorization regardless of discovery lists.',
      },
      {
        id: 'ch06-mcp-fail-open',
        title: 'Fail-open authentication when MCP bearer header is omitted',
        difficulty: 'apprentice',
        summary:
          'Ensure MCP transport middleware rejects unauthenticated requests by default across stdio and HTTP.',
      },
      {
        id: 'ch06-mcp-sqli',
        title: 'Unparameterized SQL query inside an MCP search tool handler',
        difficulty: 'practitioner',
        summary:
          'Apply parameterized queries and strict JSON Schema argument validation to all MCP tool inputs.',
      },
      {
        id: 'ch06-mcp-path-scope',
        title: 'Uncontained filesystem resource URI in MCP document reader',
        difficulty: 'practitioner',
        summary:
          'Canonicalize requested MCP resource URIs and confine reads strictly inside an allowlisted workspace root.',
      },
      {
        id: 'ch06-mcp-tool-poisoning',
        title: 'Untrusted third-party MCP tool descriptions steering agent behavior',
        difficulty: 'practitioner',
        summary:
          'Pin reviewed MCP server manifests, hash tool schemas, and isolate third-party tool outputs.',
      },
      {
        id: 'ch06-mcp-ssrf-fetch',
        title: 'MCP web-fetch tool lacking private-network egress restrictions',
        difficulty: 'practitioner',
        summary:
          'Route outbound MCP network tools through an SSRF-hardened egress client blocking private CIDRs.',
      },
      {
        id: 'ch06-mcp-cross-tenant',
        title: 'Shared MCP server caching user credentials across agent sessions',
        difficulty: 'expert',
        summary:
          'Isolate OAuth tokens and tool execution contexts strictly per authenticated user session.',
      },
      {
        id: 'ch06-mcp-oauth',
        title: 'MCP OAuth redirect validation flaws in dynamic client registration',
        difficulty: 'expert',
        summary:
          'Enforce PKCE, resource indicators (RFC 8707), and strict redirect URI verification on MCP OAuth.',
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
          difficulty: live.difficulty ?? item.difficulty,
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
