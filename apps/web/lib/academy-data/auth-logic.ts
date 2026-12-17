import type { AcademyTopicContent } from '../academy-types';

export const AUTH_LOGIC_TOPICS: AcademyTopicContent[] = [
  {
    slug: 'access-control',
    title: 'Access control',
    category: 'Authentication & Business Logic',
    estimatedReadMinutes: 9,
    cweIds: ['CWE-639', 'CWE-862', 'CWE-915'],
    owaspRef: 'OWASP A01 · API1 / API5',
    summary:
      'Enforce default-deny server-side authorization on every object, field, and HTTP verb to stop horizontal IDOR, vertical privilege escalation, and mass assignment.',
    keyTakeaways: [
      'Authentication proves who the caller is; authorization must still verify whether they own the record or hold the required role.',
      'Bind every tenant/object query to the authenticated userId from the server session—never trust client-supplied user IDs or hidden UI controls.',
      'Use explicit field allowlists (DTO schemas) on update endpoints so callers cannot overwrite role, balance, or approval flags.',
    ],
    sections: [
      {
        id: 'horizontal-and-vertical',
        heading: 'Horizontal ownership versus vertical role enforcement',
        bodyParagraphs: [
          'Broken access control consistently ranks #1 in OWASP Web and API Top 10 assessments. Horizontal flaws (such as IDOR) occur when an endpoint loads a record by ID—for example /api/orders/1042—without confirming that the record belongs to the authenticated session user.',
          'Vertical flaws occur when administrative actions rely on hidden UI links, client-side route guards, or incomplete HTTP method checks rather than server-side role verification.',
        ],
        callout: {
          variant: 'warning',
          title: 'UUIDs alone are not access control',
          text: 'Replacing sequential integers with UUIDs reduces guessability, but URLs still leak through logs, referrers, and shared views. Explicit ownership checks remain mandatory.',
        },
      },
      {
        id: 'mass-assignment',
        heading: 'Preventing mass assignment with strict DTO allowlists',
        bodyParagraphs: [
          'Mass assignment (CWE-915) happens when a controller merges req.body directly into a database model or ORM update call. If the underlying table includes columns like role, isAdmin, or credits, an API caller can supply those fields alongside displayName.',
          'Always parse incoming updates through an explicit allowlist schema containing only the exact fields the user is allowed to edit, and construct the database update object from those validated properties.',
        ],
      },
      {
        id: 'default-deny-architecture',
        heading: 'Centralized policy guards and verb-agnostic middleware',
        bodyParagraphs: [
          'Enforce authorization through reusable policy middleware or a centralized authorization layer (RBAC/ABAC) rather than scattering ad-hoc checks across handlers. Default to denying access whenever a rule is missing.',
          'Never tie access control rules to a single HTTP method if the framework routes multiple verbs or honors override headers; enforce role checks at the route/controller boundary regardless of verb.',
        ],
        callout: {
          variant: 'defense',
          title: 'Scope every database query by ownerId',
          text: 'Writing WHERE id = ? AND owner_id = ? makes horizontal access control an unbreakable database-level invariant.',
        },
      },
    ],
    diagramType: 'auth-boundary',
    diagramCaption:
      'Every request passes through session verification, role policy, field allowlisting, and owner-scoped queries.',
    codeDiff: {
      language: 'typescript',
      title: 'Order retrieval and profile update with ownership and allowlist checks',
      vulnerableLabel: 'Anti-pattern: Lookup by orderId alone + raw body spread',
      secureLabel: 'Secure: Owner-scoped query + strict Zod field allowlist',
      vulnerableCode: `app.get('/api/orders/:id', requireAuth, async (req, res) => {
  const order = await db.orders.findById(req.params.id);
  if (!order) return res.status(404).end();
  return res.json(order);
});

app.patch('/api/profile', requireAuth, async (req, res) => {
  await db.users.update(req.session.uid, req.body);
  return res.json({ ok: true });
});`,
      secureCode: `const ProfilePatchSchema = z.object({
  displayName: z.string().min(1).max(80),
  bio: z.string().max(300).optional(),
});

app.get('/api/orders/:id', requireAuth, async (req, res) => {
  const order = await db.orders.findByIdAndOwner(req.params.id, req.session.uid);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  return res.json(order);
});

app.patch('/api/profile', requireAuth, async (req, res) => {
  const parsed = ProfilePatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid profile fields' });
  await db.users.update(req.session.uid, {
    displayName: parsed.data.displayName,
    bio: parsed.data.bio,
  });
  return res.json({ ok: true });
});`,
      explanation:
        'Scoping the order lookup by req.session.uid stops horizontal IDOR, and parsing profile updates through an allowlist schema ensures privileged fields like role can never be modified.',
    },
    quiz: [
      {
        id: 'ac-q1',
        question:
          'Why is returning 404 from an owner-scoped query (WHERE id = ? AND owner_id = ?) good practice for private resources?',
        options: [
          'It disables HTTP caching automatically.',
          'It enforces horizontal authorization in the query itself without confirming whether another user’s record ID exists.',
          'It allows unauthenticated users to browse orders.',
          'It eliminates the need for session cookies.',
        ],
        correctIndex: 1,
        explanation:
          'Binding owner_id in the query prevents unauthorized disclosure and avoids leaking record existence across tenants.',
      },
      {
        id: 'ac-q2',
        question: 'What is the cleanest way to prevent mass assignment on PATCH /api/profile?',
        options: [
          'Remove the "role" input field from the React form.',
          'Validate req.body with an allowlist schema (Zod) and explicitly pick only editable fields for the database update.',
          'Check that req.body is valid JSON.',
          'Reject requests whose body is larger than 10KB.',
        ],
        correctIndex: 1,
        explanation:
          'Client UI fields do not constrain HTTP requests; server-side allowlist schemas strictly control which attributes can be mutated.',
      },
      {
        id: 'ac-q3',
        question:
          'Which approach best prevents vertical privilege escalation on /api/admin/* routes?',
        options: [
          'Hiding the Admin link from the navigation bar for students.',
          'Enforcing a server-side role middleware (requireRole("staff")) on the entire /api/admin router.',
          'Using a non-obvious path name like /api/internal-panel-99.',
          'Checking localStorage.getItem("role") in the browser.',
        ],
        correctIndex: 1,
        explanation:
          'UI obscurity is not a security control; every privileged route must enforce server-side role verification.',
      },
    ],
    defenseChecklist: [
      'All private resource lookups enforce owner/tenant scoping using the server-side session identity.',
      'Administrative routers apply centralized server-side role middleware (default-deny).',
      'Update endpoints validate payloads against explicit field allowlists (zero raw body spreading).',
      'Authorization checks apply uniformly across all HTTP verbs and GraphQL/RPC resolvers.',
      'Automated negative tests verify User A cannot read or mutate User B or Admin resources.',
    ],
  },
  {
    slug: 'authentication',
    title: 'Authentication & sessions',
    category: 'Authentication & Business Logic',
    estimatedReadMinutes: 9,
    cweIds: ['CWE-287', 'CWE-384', 'CWE-640'],
    owaspRef: 'OWASP A07 · WSTG-ATHN / SESS',
    summary:
      'Harden login, MFA, password recovery, and session lifecycle transitions against session fixation, premature MFA grants, brute force, and reset token flaws.',
    keyTakeaways: [
      'Always rotate session identifiers upon authentication, privilege elevation, and MFA completion to prevent session fixation.',
      'Do not grant full authenticated session privileges until every required factor (password + MFA) has been verified server-side.',
      'Bind password reset tokens to a single user account, hash them at rest, enforce short TTLs, and invalidate them on first use.',
    ],
    sections: [
      {
        id: 'session-lifecycle',
        heading: 'Session rotation, cookie attributes, and server revocation',
        bodyParagraphs: [
          'Sessions represent active user trust over stateless HTTP. Generate session identifiers with at least 128 bits of cryptographically secure randomness, store them in cookies marked HttpOnly, Secure, and SameSite=Lax/Strict, and immediately issue a fresh session ID after login or privilege changes so pre-login identifiers cannot be fixed.',
          'Maintain server-side session state (or a revocation table) so signing out, changing a password, or detecting suspicious activity immediately invalidates active sessions across devices.',
        ],
        callout: {
          variant: 'warning',
          title: 'Never grant full sessions before MFA finishes',
          text: 'Store a separate, narrowly scoped "pending_mfa" state that is ONLY accepted by the /api/mfa/verify endpoint—never by general authenticated API routes.',
        },
      },
      {
        id: 'password-and-bruteforce',
        heading: 'Credential storage, rate limiting, and enumeration resistance',
        bodyParagraphs: [
          'Hash passwords exclusively with memory-hard algorithms (Argon2id or scrypt/bcrypt with modern cost factors). Return uniform error messages and normalize response timing on login and password-reset endpoints to reduce account enumeration.',
          'Enforce layered rate limiting across both IP address and target account identifier so credential stuffing and OTP guessing are throttled without trivially locking out legitimate users.',
        ],
      },
      {
        id: 'recovery-binding',
        heading: 'Securing password reset and account recovery flows',
        bodyParagraphs: [
          'Password reset links must carry a high-entropy random token stored hashed in the database and strictly bound to the target user ID—never accept a separate userId field from the reset form body.',
          'Expire reset tokens quickly (e.g., 15–30 minutes), revoke them immediately after use, and invalidate all existing user sessions once a password is changed.',
        ],
        callout: {
          variant: 'defense',
          title: 'Treat recovery as high-assurance authentication',
          text: 'Derive the target account solely from the validated server-side reset token record and revoke active sessions after reset.',
        },
      },
    ],
    diagramType: 'auth-boundary',
    diagramCaption:
      'Multi-step authentication isolates pre-MFA state, rotates session IDs on completion, and enforces server-side revocation.',
    codeDiff: {
      language: 'typescript',
      title: 'Two-step login with isolated pre-MFA state and session rotation',
      vulnerableLabel: 'Anti-pattern: Full session cookie set before MFA completes',
      secureLabel: 'Secure: Scoped pending-MFA ticket rotated into full session after TOTP',
      vulnerableCode: `app.post('/api/login', async (req, res) => {
  const user = await verifyPassword(req.body.email, req.body.password);
  if (!user) return res.status(401).end();
  req.session.uid = user.id; // Full session granted prematurely!
  return res.json({ mfaRequired: user.mfaEnabled });
});`,
      secureCode: `app.post('/api/login', async (req, res) => {
  const user = await verifyPassword(req.body.email, req.body.password);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  await rotateSession(req);
  if (user.mfaEnabled) {
    req.session.pendingMfaUid = user.id;
    req.session.pendingMfaExp = Date.now() + 5 * 60_000;
    return res.json({ mfaRequired: true });
  }
  req.session.uid = user.id;
  req.session.authenticatedAt = Date.now();
  return res.json({ mfaRequired: false });
});

app.post('/api/mfa/verify', async (req, res) => {
  const uid = req.session.pendingMfaUid;
  if (!uid || (req.session.pendingMfaExp ?? 0) < Date.now()) {
    return res.status(401).json({ error: 'MFA challenge expired' });
  }
  if (!(await verifyTotp(uid, req.body.code))) {
    return res.status(401).json({ error: 'Invalid verification code' });
  }
  await rotateSession(req);
  req.session.uid = uid;
  return res.json({ ok: true });
});`,
      explanation:
        'Separating pendingMfaUid from uid ensures normal requireAuth middleware rejects half-authenticated sessions, and rotating the session identifier prevents fixation.',
    },
    quiz: [
      {
        id: 'auth-q1',
        question:
          'Why must applications regenerate the session identifier immediately after login?',
        options: [
          'To compress the cookie size.',
          'To prevent session fixation where an attacker pre-sets a known session ID before the victim authenticates.',
          'To bypass SameSite cookie rules.',
          'Because browsers expire session cookies on POST requests.',
        ],
        correctIndex: 1,
        explanation:
          'Regenerating the session ID invalidates any pre-authenticated identifier an attacker may have planted.',
      },
      {
        id: 'auth-q2',
        question:
          'During password reset confirmation (POST /api/reset-password), how should the server determine which account’s password to update?',
        options: [
          'Read the email field submitted in the POST body.',
          'Look up the userId strictly from the server-side record bound to the validated one-time reset token.',
          'Trust the Referer header.',
          'Read a hidden username input from the HTML form.',
        ],
        correctIndex: 1,
        explanation:
          'Trusting a client-supplied user identifier during reset allows resetting another user’s account using a valid token issued for oneself.',
      },
    ],
    defenseChecklist: [
      'Session IDs use >=128 bits CSPRNG entropy and rotate on login, MFA completion, and privilege change.',
      'Pre-MFA sessions are strictly isolated from authenticated session state.',
      'Passwords are hashed with Argon2id, scrypt, or bcrypt; plaintext secrets are never logged.',
      'Password reset tokens are single-use, short-lived, hashed in storage, and strictly bound to target uid.',
      'Login, MFA, and recovery endpoints enforce rate limiting and invalidate sessions on password reset.',
    ],
  },
  {
    slug: 'jwt',
    title: 'JWT & signed tokens',
    category: 'Authentication & Business Logic',
    estimatedReadMinutes: 8,
    cweIds: ['CWE-347', 'CWE-327'],
    owaspRef: 'WSTG-SESS-10 · RFC 8725',
    summary:
      'Eliminate JWT signature bypasses, weak secrets, algorithm confusion, and header injection by pinning allowed algorithms and validating every standard claim.',
    keyTakeaways: [
      'Always call jwt.verify()—never jwt.decode()—before trusting any token claim.',
      'Pin an explicit single algorithm on the server (e.g., algorithms: ["EdDSA"] or ["RS256"]) so untrusted token headers cannot select "none" or switch asymmetric keys to HS256.',
      'Ignore untrusted inline key headers (jwk, jku, x5u) and validate iss, aud, exp, and nbf claims strictly.',
    ],
    sections: [
      {
        id: 'verify-not-decode',
        heading: 'Signature verification and algorithm pinning',
        bodyParagraphs: [
          'A JSON Web Token consists of a Base64URL-encoded header, payload, and signature. Because the header itself is attacker-controlled prior to verification, trusting the header’s "alg" field dynamically is a classic failure mode—leading either to unsigned "alg: none" acceptance or RS256-to-HS256 algorithm confusion where a server inadvertently uses its public RSA key as an HMAC secret.',
          'RFC 8725 mandates configuring your verification library with an explicit, server-side allowlist of expected algorithms and matching key types.',
        ],
        callout: {
          variant: 'warning',
          title: 'Never fetch keys from untrusted jku/x5u URLs or inline jwk headers',
          text: 'Resolve signing keys exclusively from a hardcoded server-side key ring or pinned JWKS endpoint indexed by a validated kid allowlist.',
        },
      },
      {
        id: 'key-strength',
        heading: 'Secret entropy, asymmetric keys, and kid safety',
        bodyParagraphs: [
          'If using symmetric HMAC (HS256), generate at least 256 bits of high-entropy random key material via a CSPRNG—never human-readable passphrases or dictionary words susceptible to offline cracking.',
          'Treat the "kid" (Key ID) header strictly as an opaque dictionary key into a server-side Map of known keys—never pass kid into a SQL query or filesystem path.',
        ],
      },
      {
        id: 'claim-validation',
        heading: 'Validating audience, issuer, lifetime, and revocation',
        bodyParagraphs: [
          'Keep access token lifetimes short (5–15 minutes) and validate exp, nbf, iss, and aud on every verification call so tokens minted for one microservice cannot be replayed against another.',
          'Do not store sensitive secrets inside JWT payloads—standard JWS tokens are signed for integrity, not encrypted for confidentiality.',
        ],
        callout: {
          variant: 'defense',
          title: 'Pin algorithm + issuer + audience on every verify()',
          text: 'Centralize JWT verification in a single helper so no route ever calls jwt.decode() or omits algorithms/audience checks.',
        },
      },
    ],
    diagramType: 'auth-boundary',
    diagramCaption:
      'Server-pinned algorithms, local key lookup, and strict iss/aud/exp validation establish trustworthy JWT claims.',
    codeDiff: {
      language: 'typescript',
      title: 'Verifying incoming bearer JWTs according to RFC 8725',
      vulnerableLabel: 'Anti-pattern: Decoding without verifying or unpinned algorithm',
      secureLabel: 'Secure: Pinned RS256 algorithm + local key + iss/aud checks',
      vulnerableCode: `import jwt from 'jsonwebtoken';

export function parseAuthToken(token: string) {
  // Decodes Base64 payload without verifying cryptographic signature!
  return jwt.decode(token) as { sub: string; role: string } | null;
}`,
      secureCode: `import jwt from 'jsonwebtoken';

const PUBLIC_KEY = process.env.JWT_PUBLIC_KEY!;

export function verifyAuthToken(token: string) {
  const payload = jwt.verify(token, PUBLIC_KEY, {
    algorithms: ['RS256'],
    issuer: 'https://auth.example.com',
    audience: 'try2at-api',
    clockTolerance: 5,
  });
  if (typeof payload === 'string' || !payload.sub) {
    throw new Error('Invalid JWT subject');
  }
  return payload;
}`,
      explanation:
        'Pinning algorithms: ["RS256"] blocks "none" and HS256 confusion attacks, using jwt.verify enforces cryptographic integrity, and checking issuer/audience stops cross-service token replay.',
    },
    quiz: [
      {
        id: 'jwt-q1',
        question: 'How does JWT algorithm confusion (RS256 to HS256) happen?',
        options: [
          'The token expires before reaching the API.',
          'The server allows the token header to choose HS256 while passing its asymmetric public key as the verification secret.',
          'Base64URL encoding removes padding characters.',
          'The JWT payload contains nested JSON objects.',
        ],
        correctIndex: 1,
        explanation:
          'When algorithms are not pinned on the server, an asymmetric public key passed into a generic verify call can be treated as an HMAC shared secret.',
      },
      {
        id: 'jwt-q2',
        question: 'Why must JWT payloads never store sensitive secrets like passwords or API keys?',
        options: [
          'JWT headers cannot exceed 100 bytes.',
          'Standard signed JWTs (JWS) are only Base64URL-encoded, not encrypted, so anyone holding the token can read its claims.',
          'JSON does not support strings with special characters.',
          'Browsers delete JWTs containing numeric values.',
        ],
        correctIndex: 1,
        explanation:
          'JWS protects integrity and authenticity, not confidentiality. Use JWE or keep sensitive data server-side.',
      },
    ],
    defenseChecklist: [
      'Every token path uses cryptographic verification (jwt.verify); jwt.decode is never used for auth.',
      'Allowed algorithms are explicitly pinned server-side (never accepting "none" or mixed symmetric/asymmetric).',
      'Inline jwk and remote jku/x5u headers are ignored; kid maps strictly against a server-side key allowlist.',
      'Symmetric secrets use >=256 bits CSPRNG entropy; asymmetric keys are preferred for multi-service setups.',
      'exp, nbf, iss, and aud claims are verified on every request and access tokens are short-lived.',
    ],
  },
  {
    slug: 'oauth',
    title: 'OAuth 2.0 & OIDC',
    category: 'Authentication & Business Logic',
    estimatedReadMinutes: 9,
    cweIds: ['CWE-352', 'CWE-601', 'CWE-287'],
    owaspRef: 'RFC 9700 · WSTG-ATHN',
    summary:
      'Implement OAuth 2.0 and OpenID Connect securely with PKCE (S256), session-bound state/nonce parameters, exact redirect_uri matching, and verified identity claims.',
    keyTakeaways: [
      'Always use Authorization Code Flow with PKCE (S256) and retire the legacy Implicit grant.',
      'Bind the state parameter (and OIDC nonce) cryptographically to the user’s browser session to stop login CSRF and forced account linking.',
      'Enforce exact byte-for-byte redirect_uri allowlist matching on the authorization server—never prefix or wildcard matching.',
    ],
    sections: [
      {
        id: 'redirect-uri-and-pkce',
        heading: 'Protecting authorization codes with exact redirect_uri and PKCE',
        bodyParagraphs: [
          'In OAuth 2.0, the authorization server returns a short-lived authorization code to the client’s redirect_uri. If the authorization server validates redirect_uri loosely (using prefix matching, wildcard subdomains, or path normalization), an open redirect or sibling path can leak authorization codes to unintended destinations.',
          'RFC 9700 requires exact string matching for registered redirect URIs combined with PKCE (Proof Key for Code Exchange using S256), ensuring a stolen authorization code cannot be exchanged without the original client’s code_verifier.',
        ],
        callout: {
          variant: 'warning',
          title: 'Account linking needs strict CSRF state verification',
          text: 'Without a session-bound state token, an attacker can initiate an OAuth flow under their own identity and trick a logged-in victim’s browser into visiting the callback URL, silently linking the attacker’s social account to the victim’s profile.',
        },
      },
      {
        id: 'state-and-nonce',
        heading: 'Binding state and OIDC nonce to the initiating browser',
        bodyParagraphs: [
          'Before redirecting to the identity provider, generate a high-entropy random state value, store it in an HttpOnly SameSite=Lax cookie or server session, and verify it in constant time on callback—deleting it immediately to prevent replay.',
          'For OpenID Connect logins, also generate and verify a session-bound nonce inside the signed ID token, and verify the ID token signature, iss, aud, and exp claims.',
        ],
      },
      {
        id: 'identity-claims',
        heading: 'Safe account matching with sub vs unverified emails',
        bodyParagraphs: [
          'Identify returning OIDC users by the immutable pair (iss, sub), not solely by email address. Never auto-link a new social login to an existing password account based on an unverified email claim.',
          'Keep authorization codes single-use and short-lived (under 60 seconds), and never pass access tokens in URL query parameters or fragments.',
        ],
        callout: {
          variant: 'defense',
          title: 'Modern OAuth baseline (RFC 9700)',
          text: 'Authorization Code + PKCE (S256) + exact redirect_uri + session-bound state/nonce + (iss, sub) identity keys.',
        },
      },
    ],
    diagramType: 'auth-boundary',
    diagramCaption:
      'PKCE code_verifier, session-bound state, and exact redirect_uri matching secure the OAuth callback boundary.',
    codeDiff: {
      language: 'typescript',
      title: 'Validating OAuth callback state and PKCE verifier',
      vulnerableLabel: 'Anti-pattern: Ignoring state and exchanging code blindly',
      secureLabel: 'Secure: Constant-time state verification + PKCE verifier exchange',
      vulnerableCode: `app.get('/auth/callback', async (req, res) => {
  const code = String(req.query.code ?? '');
  const tokens = await exchangeOAuthCode({ code });
  await linkAccount(req.session.uid, tokens.idToken);
  res.redirect('/account');
});`,
      secureCode: `app.get('/auth/callback', async (req, res) => {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const expectedState = req.session.oauthState;
  const codeVerifier = req.session.oauthCodeVerifier;

  delete req.session.oauthState;
  delete req.session.oauthCodeVerifier;

  if (!code || !state || !expectedState || !codeVerifier || !safeEqual(state, expectedState)) {
    return res.status(400).json({ error: 'Invalid OAuth callback state' });
  }
  const tokens = await exchangeOAuthCode({
    code,
    codeVerifier,
    redirectUri: REGISTERED_CALLBACK_URI,
  });
  const claims = await verifyOidcIdToken(tokens.idToken, req.session.oauthNonce);
  await linkVerifiedIdentity(req.session.uid, claims.iss, claims.sub);
  return res.redirect('/account');
});`,
      explanation:
        'Consuming and verifying the session-bound state stops login CSRF and forced account linking, PKCE prevents code interception, and verifying OIDC claims binds the account to immutable (iss, sub).',
    },
    quiz: [
      {
        id: 'oauth-q1',
        question:
          'What vulnerability occurs when an OAuth callback omits state parameter validation?',
        options: [
          'SQL injection in the identity provider',
          'Login CSRF and forced account linking by feeding an attacker callback URL to a victim browser',
          'TLS downgrade to HTTP',
          'Buffer overflow in the token endpoint',
        ],
        correctIndex: 1,
        explanation:
          'Without state bound to the initiating session, an attacker can force a victim’s browser to complete the attacker’s OAuth authorization flow.',
      },
      {
        id: 'oauth-q2',
        question: 'How should an OAuth authorization server validate redirect_uri values?',
        options: [
          'Check that redirect_uri starts with the client domain prefix.',
          'Allow any URL containing the client’s brand name.',
          'Perform exact string matching against pre-registered redirect URIs.',
          'Accept any HTTPS URL.',
        ],
        correctIndex: 2,
        explanation:
          'RFC 9700 requires exact matching because prefix or wildcard matching enables path traversal and open-redirect chains that leak authorization codes.',
      },
    ],
    defenseChecklist: [
      'OAuth clients use Authorization Code Flow with PKCE (S256); Implicit grant is disabled.',
      'redirect_uri is validated via exact string matching against pre-registered values.',
      'High-entropy state (and OIDC nonce) are bound to the session, checked in constant time, and single-use.',
      'ID tokens are cryptographically verified (signature, iss, aud, exp, nonce).',
      'Accounts map to immutable (iss, sub) pairs and never auto-link on unverified email addresses.',
    ],
  },
  {
    slug: 'business-logic',
    title: 'Business logic vulnerabilities',
    category: 'Authentication & Business Logic',
    estimatedReadMinutes: 8,
    cweIds: ['CWE-840', 'CWE-472'],
    owaspRef: 'WSTG-BUSL · OWASP API6',
    summary:
      'Enforce authoritative server-side state machines, authoritative pricing calculations, and strict numeric invariants so workflows cannot be skipped or manipulated.',
    keyTakeaways: [
      'Never trust client-supplied prices, discounts, totals, or workflow step flags.',
      'Model multi-step flows (such as checkout or onboarding) as explicit server-side state machines that validate prerequisite transitions.',
      'Enforce strict numeric domain invariants (positive integer quantities, minor-unit integer currency, non-stackable discount bounds).',
    ],
    sections: [
      {
        id: 'authoritative-server-state',
        heading: 'Eliminating implicit trust in client-controlled workflow state',
        bodyParagraphs: [
          'Business logic flaws arise when an application assumes users will follow the intended UI sequence and supply reasonable values. Multi-step wizards often expose separate endpoints (/checkout/review, /checkout/pay, /checkout/complete) that must be protected by server-side state transitions.',
          'If /checkout/complete trusts a client flag like paid=true or skips verifying that a confirmed payment record exists in the database for that exact cart snapshot, callers can bypass payment completely.',
        ],
        callout: {
          variant: 'warning',
          title: 'Hidden form inputs are user-editable inputs',
          text: 'Price fields, discount percentages, and workflow step indicators sent from the browser can be modified before hitting your API. Always recompute authoritative values server-side from catalog records.',
        },
      },
      {
        id: 'numeric-invariants',
        heading: 'Enforcing numeric, currency, and refund invariants',
        bodyParagraphs: [
          'Represent monetary amounts in integer minor units (cents) rather than binary floating-point numbers, and validate that quantities are strictly bounded positive integers (1 <= qty <= MAX_QTY) to avoid negative totals or integer overflows.',
          'Ensure refund and cancellation logic is consistent with coupon and discount rules: refund only the exact net amount actually charged on the transaction record, never the undiscounted list price.',
        ],
      },
      {
        id: 'state-machine-design',
        heading: 'Explicit state-machine transitions',
        bodyParagraphs: [
          'Persist an explicit order status column (DRAFT -> PAYMENT_AUTHORIZED -> FULFILLED) and validate allowed transitions inside a database transaction. Bind the authorized payment amount to an immutable hash or snapshot of the cart items.',
          'Write abuse-case unit tests covering negative quantities, out-of-order endpoint calls, duplicate redemptions, and discount/refund combinations.',
        ],
        callout: {
          variant: 'defense',
          title: 'Verify state transitions inside transactions',
          text: 'Use conditional updates (WHERE id = ? AND status = "PAYMENT_AUTHORIZED") so each workflow step executes only from its valid predecessor state.',
        },
      },
    ],
    diagramType: 'auth-boundary',
    diagramCaption:
      'Authoritative server pricing and explicit database state transitions prevent step skipping and total manipulation.',
    codeDiff: {
      language: 'typescript',
      title: 'Server-side checkout pricing and state-machine enforcement',
      vulnerableLabel: 'Anti-pattern: Trusting client total and skipping payment state check',
      secureLabel: 'Secure: Catalog-computed integer total + strict state transition',
      vulnerableCode: `app.post('/api/checkout/complete', requireAuth, async (req, res) => {
  const { orderId, totalCents } = req.body;
  await db.orders.markCompleted(orderId, totalCents);
  return res.json({ status: 'completed' });
});`,
      secureCode: `app.post('/api/checkout/complete', requireAuth, async (req, res) => {
  const orderId = z.string().uuid().parse(req.body.orderId);
  const result = await db.transaction(async (tx) => {
    const order = await tx.orders.findByIdAndOwner(orderId, req.session.uid);
    if (!order || order.status !== 'PAYMENT_AUTHORIZED') {
      throw new HttpError(409, 'Order has not completed payment verification');
    }
    const authoritativeCents = await computeCatalogTotalCents(tx, order.items);
    if (order.paidCents !== authoritativeCents) {
      throw new HttpError(409, 'Authorized payment does not match current cart');
    }
    const updated = await tx.orders.transitionStatus(order.id, 'PAYMENT_AUTHORIZED', 'FULFILLED');
    if (updated === 0) throw new HttpError(409, 'Order already processed');
    return { status: 'FULFILLED', totalCents: authoritativeCents };
  });
  return res.json(result);
});`,
      explanation:
        'Recomputing the total from authoritative catalog prices, confirming paidCents matches, and executing a conditional status transition inside a transaction eliminate both price tampering and step skipping.',
    },
    quiz: [
      {
        id: 'logic-q1',
        question:
          'What is the core flaw when a multi-step checkout endpoint /api/checkout/complete accepts orders without checking prior server-side state?',
        options: [
          'Cross-site scripting',
          'Workflow step skipping because the server relies on UI order rather than enforcing a server-side state machine',
          'Missing TLS certificate pinning',
          'DNS cache poisoning',
        ],
        correctIndex: 1,
        explanation:
          'HTTP APIs can be invoked in any order; the backend must verify that every prerequisite state transition occurred server-side.',
      },
      {
        id: 'logic-q2',
        question:
          'How should an e-commerce backend prevent infinite store-credit loops involving coupons and refunds?',
        options: [
          'Disable refunds entirely.',
          'Refund strictly up to the actual net amount paid on the immutable payment ledger record, never the undiscounted price.',
          'Hide the coupon box on mobile devices.',
          'Store store credit in a browser cookie.',
        ],
        correctIndex: 1,
        explanation:
          'Tracking the exact net settled amount per line item ensures refunds can never exceed funds actually collected.',
      },
    ],
    defenseChecklist: [
      'Prices, taxes, discounts, and totals are always computed server-side from authoritative catalog records.',
      'Quantities and monetary amounts use bounded positive integers (minor currency units).',
      'Multi-step workflows enforce explicit server-side state machines with conditional state transitions.',
      'Refunds and credits are capped strictly at the actual net amount collected on the ledger.',
      'Automated tests cover abuse cases: out-of-order steps, negative numbers, and stacked discounts.',
    ],
  },
  {
    slug: 'race-conditions',
    title: 'Race conditions',
    category: 'Authentication & Business Logic',
    estimatedReadMinutes: 8,
    cweIds: ['CWE-362', 'CWE-367'],
    owaspRef: 'CWE-362 · WSTG-BUSL',
    summary:
      'Eliminate Time-of-Check to Time-of-Use (TOCTOU) limit overruns using atomic conditional updates, database transactions, unique constraints, and idempotency keys.',
    keyTakeaways: [
      'Reading a limit or balance in one query and updating it in a second query leaves a concurrency window exploitable by parallel HTTP requests.',
      'Replace check-then-act patterns with atomic single-statement conditional updates, database unique constraints, or serializable/row-locked transactions.',
      'Protect financial and voucher endpoints with idempotency keys and database-enforced invariants.',
    ],
    sections: [
      {
        id: 'toctou-windows',
        heading: 'Why check-then-act fails under concurrent traffic',
        bodyParagraphs: [
          'Web servers process dozens or thousands of requests concurrently across event loops, threads, and replicas. When an endpoint checks whether a single-use coupon is unused (SELECT used FROM coupons), pauses for application logic, and later updates it (UPDATE coupons SET used = 1), simultaneous requests can all observe used = 0 before any update commits.',
          'HTTP/2 multiplexing makes sending synchronized bursts of parallel requests trivial, turning millisecond TOCTOU windows into reliable double-spend, voucher-reuse, or rate-limit bypass vulnerabilities.',
        ],
        callout: {
          variant: 'warning',
          title: 'In-memory locks do not work across multiple server replicas',
          text: 'A JavaScript Map or local mutex only synchronizes requests inside one Node.js process. Enforce concurrency invariants inside the shared database or distributed lock store.',
        },
      },
      {
        id: 'atomic-db-primitives',
        heading: 'Atomic conditional updates and unique constraints',
        bodyParagraphs: [
          'The cleanest defense is pushing the invariant directly into the database engine. For single-use vouchers, either run a single atomic UPDATE coupons SET used = 1, used_by = ? WHERE code = ? AND used = 0 and check affectedRows === 1, or insert into a coupon_redemptions table with a UNIQUE(coupon_id) constraint.',
          'For wallet balances, execute UPDATE wallets SET balance = balance - ? WHERE uid = ? AND balance >= ? inside a transaction with a database CHECK (balance >= 0) constraint.',
        ],
      },
      {
        id: 'multi-endpoint-locking',
        heading: 'Preventing multi-endpoint collisions and enforcing idempotency',
        bodyParagraphs: [
          'Concurrency flaws can span two different endpoints—for example, adding expensive items to a cart while checkout is reading cart items and charging the card. Lock the order/cart row (SELECT ... FOR UPDATE) or transition the cart into an immutable LOCKED state before initiating payment.',
          'Require client-supplied Idempotency-Key headers on sensitive mutations so retries never duplicate charges or credits.',
        ],
        callout: {
          variant: 'defense',
          title: 'Let the database enforce the final invariant',
          text: 'Combine atomic WHERE predicates, UNIQUE indexes, and CHECK constraints so even concurrent replicas cannot violate business rules.',
        },
      },
    ],
    diagramType: 'auth-boundary',
    diagramCaption:
      'Atomic conditional SQL updates and unique constraints serialize concurrent requests inside the database transaction boundary.',
    codeDiff: {
      language: 'typescript',
      title: 'Atomic single-use voucher redemption without TOCTOU window',
      vulnerableLabel: 'Anti-pattern: Separate SELECT check then UPDATE',
      secureLabel: 'Secure: Single atomic conditional UPDATE inside transaction',
      vulnerableCode: `export async function redeemCoupon(db: Database, uid: string, code: string) {
  const coupon = db.prepare('SELECT id, amount, used FROM coupons WHERE code = ?').get(code);
  if (!coupon || coupon.used) throw new Error('Coupon unavailable');

  // Race window: parallel requests all pass the check above!
  db.prepare('UPDATE coupons SET used = 1 WHERE id = ?').run(coupon.id);
  db.prepare('UPDATE wallets SET balance = balance + ? WHERE uid = ?').run(coupon.amount, uid);
}`,
      secureCode: `export function redeemCoupon(db: Database, uid: string, code: string) {
  const tx = db.transaction(() => {
    const claim = db
      .prepare('UPDATE coupons SET used = 1, used_by = ? WHERE code = ? AND used = 0 RETURNING amount')
      .get(uid, code) as { amount: number } | undefined;

    if (!claim) {
      throw new Error('Coupon invalid or already redeemed');
    }
    db.prepare('UPDATE wallets SET balance = balance + ? WHERE uid = ?').run(claim.amount, uid);
    return claim.amount;
  });
  return tx();
}`,
      explanation:
        'Combining the used = 0 predicate and the state update in one atomic statement inside a transaction guarantees at most one concurrent caller receives a row back and credits the wallet.',
    },
    quiz: [
      {
        id: 'race-q1',
        question:
          'Why does a single atomic UPDATE ... WHERE code = ? AND used = 0 eliminate the voucher double-redemption race?',
        options: [
          'It disables HTTP/2 on the client.',
          'The database acquires row/write locking around the predicate and mutation together, so only one concurrent transaction sees affectedRows === 1.',
          'It caches the coupon in browser localStorage.',
          'It increases network latency between requests.',
        ],
        correctIndex: 1,
        explanation:
          'Merging the check and state transition into an atomic database write eliminates the TOCTOU gap between separate SELECT and UPDATE queries.',
      },
      {
        id: 'race-q2',
        question:
          'Why is an in-process JavaScript Set/mutex insufficient to guard wallet debits in a horizontally scaled cloud deployment?',
        options: [
          'JavaScript does not support Set.',
          'Each server replica has its own separate memory space, so concurrent requests routed to two replicas bypass local locks.',
          'Databases ignore SQL queries from multiple replicas.',
          'Mutexes only work over UDP.',
        ],
        correctIndex: 1,
        explanation:
          'Concurrency invariants must live in the shared database (via transactions, row locks, UNIQUE/CHECK constraints) or a distributed coordinator.',
      },
    ],
    defenseChecklist: [
      'One-time tokens, vouchers, and invites use atomic conditional UPDATEs or UNIQUE database constraints.',
      'Balance and inventory mutations enforce non-negative CHECK constraints and atomic WHERE balance >= ? predicates.',
      'Multi-step mutations lock or snapshot mutable parent records (e.g., cart) before external settlement.',
      'Financial and state-creating APIs enforce Idempotency-Key deduplication.',
      'Concurrency invariants are enforced in shared storage rather than single-instance memory.',
    ],
  },
];
