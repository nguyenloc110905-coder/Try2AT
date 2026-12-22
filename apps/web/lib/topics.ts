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
    titleEn: 'What is IDOR?',
    summary:
      'Audit how order receipt lookups verify record ownership and identify missing horizontal authorization checks.',
  },
  'ch03-filter-scope': {
    topic: 'access-control',
    difficulty: 'apprentice',
    titleEn: 'Who is your filter really filtering for?',
    summary:
      'Inspect how query-level visibility flags enforce audience boundaries on content listing APIs.',
  },
  'ch01-admin-access': {
    topic: 'access-control',
    difficulty: 'practitioner',
    titleEn: 'Is an unlinked admin page really hidden?',
    summary:
      'Verify server-side role enforcement on administrative routes that rely only on hidden client navigation.',
  },
  'ch01-capstone': {
    topic: 'access-control',
    difficulty: 'expert',
    titleEn: 'How far can a few small bugs take you?',
    summary:
      'Combine object authorization, approval workflow review, and wallet state validation across an integrated storefront.',
  },
  'ch01-info-errors': {
    topic: 'information-disclosure',
    difficulty: 'apprentice',
    titleEn: 'What can an error page give away?',
    summary:
      'Identify verbose error traces and internal diagnostic endpoints that expose runtime metadata.',
  },
  'ch01-price-trust': {
    topic: 'business-logic',
    difficulty: 'apprentice',
    titleEn: 'Who decides the price?',
    summary:
      'Evaluate server-side price recalculation when checkout endpoints trust client-submitted line totals.',
  },
  'ch01-checkout-workflow': {
    topic: 'business-logic',
    difficulty: 'practitioner',
    titleEn: 'What happens if you skip a checkout step?',
    summary:
      'Assess server-side state machine transitions across multi-step order placement and fulfillment.',
  },
  'ch02-mfa-step': {
    topic: 'authentication',
    difficulty: 'practitioner',
    titleEn: 'Can you walk around two-factor?',
    summary:
      'Verify that secondary authentication factors are enforced consistently before granting vault access.',
  },
  'ch03-file-viewer': {
    topic: 'path-traversal',
    difficulty: 'apprentice',
    titleEn: 'Ask for one file, which one do you get?',
    summary:
      'Examine virtual path normalization and root containment on a bookstore brochure download route.',
  },
  'ch04-cors-config': {
    topic: 'cors',
    difficulty: 'practitioner',
    titleEn: 'What can a loose CORS policy leak?',
    summary:
      'Inspect Access-Control-Allow-Origin validation when credentialed cross-origin requests are enabled.',
  },
  'ch05-api-docs': {
    topic: 'api-testing',
    difficulty: 'apprentice',
    titleEn: 'Where do the API docs lead?',
    summary:
      'Review exposed OpenAPI metadata to identify administrative endpoints missing consistent authorization.',
  },
  'ch05-graphql-introspection': {
    topic: 'graphql',
    difficulty: 'apprentice',
    titleEn: 'What does GraphQL say about itself?',
    summary:
      'Review schema visibility controls and resolver authorization when production introspection reveals internal query fields.',
  },
  'ch05-graphql-batching': {
    topic: 'graphql',
    difficulty: 'practitioner',
    titleEn: 'Can one request ask ten questions?',
    summary:
      'Bypass HTTP-level request limits with aliased GraphQL query batching and enforce operation-cost budgets and alias ceilings.',
  },
  'ch05-hr-directory': {
    topic: 'access-control',
    difficulty: 'practitioner',
    titleEn: 'Send a parameter twice: which one wins?',
    summary:
      'Make the permission check and the database query read different values of one parameter.',
  },
  'ch05-mcp-tool-scope': {
    topic: 'llm-security',
    difficulty: 'practitioner',
    titleEn: 'Which tools was the assistant handed?',
    summary:
      'Inspect MCP tool discovery manifests and enforce server-side role authorization on every assistant tool invocation.',
  },
  'ch05-service-routing': {
    topic: 'ssrf',
    difficulty: 'practitioner',
    titleEn: 'Where will the server call on your behalf?',
    summary:
      'Audit how outbound partner feed fetchers validate URL schemes and host allowlists before routing across internal service networks.',
  },
  'ch05-cache-headers': {
    topic: 'web-cache',
    difficulty: 'practitioner',
    titleEn: 'What if a header is not part of the cache key?',
    summary:
      'Inspect how edge cache manifests process X-Forwarded-Host headers and prevent unkeyed header reflection in cached responses.',
  },
  'ch05-rag-scope': {
    topic: 'llm-security',
    difficulty: 'practitioner',
    titleEn: 'Can a search filter outrank your clearance?',
    summary: 'Abuse the optional retrieval filters to replace the clearance the server applied.',
  },
  'ch01-method-override-authz': {
    topic: 'access-control',
    difficulty: 'practitioner',
    titleEn: 'Change the HTTP verb, do the rules follow?',
    summary:
      'Members can read and append to the audit log. Delete it anyway: the deletion receipt is your flag.',
  },
  'ch01-negative-quantity': {
    topic: 'business-logic',
    difficulty: 'apprentice',
    titleEn: 'Buy minus one item: who pays whom?',
    summary:
      'You have 100 store credit and a console costs 500. Get a console order accepted: its activation key is your flag.',
  },
  'ch02-jwt-none-alg': {
    topic: 'jwt',
    difficulty: 'apprentice',
    titleEn: 'What kind of signature is "none"?',
    summary: 'The API issues you a member token. The administrator report contains your flag.',
  },
  'ch02-jwt-unverified': {
    topic: 'jwt',
    difficulty: 'apprentice',
    titleEn: 'Is decoding a JWT the same as verifying it?',
    summary: 'The API issues you a member token. The administrator report contains your flag.',
  },
  'ch02-jwt-weak-secret': {
    topic: 'jwt',
    difficulty: 'practitioner',
    titleEn: 'How long does a short signing key last?',
    summary: 'The API issues you a member token. The administrator report contains your flag.',
  },
  'ch02-race-coupon': {
    topic: 'race-conditions',
    difficulty: 'apprentice',
    titleEn: 'What is a race condition?',
    summary:
      'WELCOME10 gives 10 credit once per customer. A gift card costs 30 and its code is your flag.',
  },
  'ch02-rate-limit-header': {
    topic: 'authentication',
    difficulty: 'practitioner',
    titleEn: 'Whose attempts is the server counting?',
    summary:
      'A vault is protected by a two-digit PIN and locks your address after five wrong attempts.',
  },
  'ch02-reset-logic': {
    topic: 'authentication',
    difficulty: 'practitioner',
    titleEn: 'Who does that reset token belong to?',
    summary:
      'You control the mailbox of `alice`. The `manager` account holds the payroll key, which is your flag.',
  },
  'ch03-cmdi-simple': {
    topic: 'os-command-injection',
    difficulty: 'apprentice',
    titleEn: 'What is command injection?',
    summary:
      'A diagnostics page pings branch routers. A token file next to the script holds your flag. The shell in this lab is simulated.',
  },
  'ch03-nosql-auth': {
    topic: 'nosql-injection',
    difficulty: 'apprentice',
    titleEn: 'What is NoSQL injection?',
    summary:
      'A member sign-in passes your JSON straight to a document database filter. Sign in as an administrator.',
  },
  'ch03-sqli-filter': {
    topic: 'sql-injection',
    difficulty: 'apprentice',
    titleEn: 'What is SQL injection?',
    summary:
      'The catalog API lists released products by category. One product is not released yet and its note holds your flag.',
  },
  'ch03-sqli-login': {
    topic: 'sql-injection',
    difficulty: 'apprentice',
    titleEn: 'Can you log in without a password?',
    summary:
      'A staff portal builds its sign-in query from your input. Sign in as the supervisor without knowing the password.',
  },
  'ch03-sqli-union': {
    topic: 'sql-injection',
    difficulty: 'practitioner',
    titleEn: 'What is a UNION attack?',
    summary:
      'A report search returns title, author and page count. Another table in the same database stores a signing key.',
  },
  'ch03-ssti-basic': {
    topic: 'ssti',
    difficulty: 'apprentice',
    titleEn: 'What is template injection?',
    summary:
      'A newsletter tool lets you personalise the greeting. The mail signing key in the server settings is your flag.',
  },
  'ch03-xxe-files': {
    topic: 'xxe',
    difficulty: 'apprentice',
    titleEn: 'What is XXE?',
    summary:
      'Suppliers upload XML product lists. The import worker keeps its settings in `/srv/import/config.ini`, which holds your flag. The filesystem is virtual.',
  },
  'ch04-proto-merge-basic': {
    topic: 'prototype-pollution',
    difficulty: 'apprentice',
    titleEn: 'What is prototype pollution?',
    summary:
      'A preference service merges your JSON into a settings object. Get into the administrators-only back office.',
  },
  'ch02-crypto-ecb-mode': {
    topic: 'cryptography',
    difficulty: 'practitioner',
    titleEn: 'Why does everyone warn against ECB?',
    summary:
      'Your profile token is email=…&uid=10&role=user encrypted in 16-byte blocks. You cannot read the key. Become admin.',
  },
  'ch02-crypto-math-random': {
    topic: 'cryptography',
    difficulty: 'practitioner',
    titleEn: 'How random is that random number?',
    summary:
      'Reset codes come from a small pseudo-random generator shared by all users. Reset director’s password.',
  },
  'ch02-crypto-nonce-reuse': {
    topic: 'cryptography',
    difficulty: 'practitioner',
    titleEn: 'What breaks when a nonce is used twice?',
    summary:
      'A vault encrypts notes and gate passes with AES-CTR and one fixed nonce. Forge a gate pass for admin.',
  },
  'ch02-crypto-weak-hash': {
    topic: 'cryptography',
    difficulty: 'apprentice',
    titleEn: 'Can a hash be read backwards?',
    summary:
      'A support export leaked staff password hashes. Staff passwords are four-digit PINs. Sign in as morgan.',
  },
  'ch02-currency-rounding': {
    topic: 'business-logic',
    difficulty: 'practitioner',
    titleEn: 'Who gets the half cent?',
    summary:
      'You have 240 VND in a travel wallet. A lounge pass costs 960 VND. The rate is 1 USD = 24,000 VND; dollars are kept to the cent.',
  },
  'ch02-info-backup-file': {
    topic: 'information-disclosure',
    difficulty: 'apprentice',
    titleEn: 'What did the editor leave behind?',
    summary:
      'A small status site serves files from its public folder. Get into the maintenance endpoint.',
  },
  'ch02-info-sourcemaps': {
    topic: 'information-disclosure',
    difficulty: 'practitioner',
    titleEn: 'What do source maps tell strangers?',
    summary:
      'The dashboard ships minified JavaScript. Find what the developers did not mean to publish and call it.',
  },
  'ch02-info-timing-oracle': {
    topic: 'information-disclosure',
    difficulty: 'expert',
    titleEn: 'Can response time talk?',
    summary:
      'A server room keypad takes a six-digit code. Each reply reports how long the check took. You get 120 attempts before the code changes.',
  },
  'ch02-jwt-kid-lookup': {
    topic: 'jwt',
    difficulty: 'practitioner',
    titleEn: 'Where can a key ID point?',
    summary: 'Tokens carry a kid header naming the signing key. Reach the administrator ledger.',
  },
  'ch02-logout-revocation': {
    topic: 'authentication',
    difficulty: 'practitioner',
    titleEn: 'Signed out, but are you really gone?',
    summary:
      'You find a shared front-desk terminal. The manager signed in there earlier and then signed out. The kiosk kept a debug log. Open the manager report.',
  },
  'ch02-oauth-email-link': {
    topic: 'oauth',
    difficulty: 'practitioner',
    titleEn: 'Same email, same person?',
    summary:
      'The shop signs people in with a third-party provider and matches them by email. Sign in as the shop owner. Provider endpoints need the header X-Lab-Host: id.sso.example.',
  },
  'ch02-oauth-redirect': {
    topic: 'oauth',
    difficulty: 'practitioner',
    titleEn: 'Where does the authorization code land?',
    summary:
      'The provider returns access tokens in the URL fragment to the app. The victim is signed in to the provider and visits your page. Steal their token and use it on GET /site/api/me.',
  },
  'ch02-oauth-state': {
    topic: 'oauth',
    difficulty: 'apprentice',
    titleEn: 'What is the OAuth state parameter for?',
    summary:
      'Users can link their single sign-on identity to their account. Make the victim account accept **your** identity, then sign in with it and read their private page. Your identity provider session is...',
  },
  'ch02-oauth-token-replay': {
    topic: 'oauth',
    difficulty: 'expert',
    titleEn: "Will another app's token work here?",
    summary:
      'Anyone may register an app at the provider. The victim visits your page and is already signed in to the provider. Get a session as the victim at the shop endpoint POST /site/api/mobile/session....',
  },
  'ch02-race-multi-endpoint': {
    topic: 'race-conditions',
    difficulty: 'practitioner',
    titleEn: 'Can you edit a cart while paying for it?',
    summary:
      'You have 20 credit. Stickers cost 5, the maker kit costs 300. Payment takes about eight seconds to settle. Get the maker kit shipped.',
  },
  'ch02-race-wallet-withdraw': {
    topic: 'race-conditions',
    difficulty: 'practitioner',
    titleEn: 'Two devices withdraw at once: what is left?',
    summary:
      'Your account holds 100. A collector’s voucher is released once 200 has been paid out to you. A lock stops double withdrawals… from the same device.',
  },
  'ch02-race-webhook-idempotency': {
    topic: 'race-conditions',
    difficulty: 'practitioner',
    titleEn: 'Does an idempotency key stop a swapped order?',
    summary:
      'You have exactly enough for a sticker. The shop protects double payment with an Idempotency-Key. Get the licence for the workstation order.',
  },
  'ch03-cmdi-argument-flag': {
    topic: 'os-command-injection',
    difficulty: 'practitioner',
    titleEn: 'Is blocking shell characters enough?',
    summary:
      'A log search wraps grep and rejects every shell metacharacter. Read the key stored next to the logs.',
  },
  'ch03-cmdi-blind': {
    topic: 'os-command-injection',
    difficulty: 'practitioner',
    titleEn: 'How do you ask when nothing is printed?',
    summary:
      'A backup checker runs your label through the shell and only says whether it succeeded. Web files are served from /srv/app/public. Read the key in /srv/app/private/backup.key.',
  },
  'ch03-cmdi-filter-bypass': {
    topic: 'os-command-injection',
    difficulty: 'expert',
    titleEn: 'How do you type a command without spaces?',
    summary:
      'A DNS helper pastes your host into a shell. Spaces, cat, flag, key and / are banned. Read the file in the folder above.',
  },
  'ch03-deser-cookie': {
    topic: 'insecure-deserialization',
    difficulty: 'apprentice',
    titleEn: 'Can you trust an object stored in a cookie?',
    summary: 'Your session is a serialised object you carry yourself. Open the staff ledger.',
  },
  'ch03-deser-gadgets': {
    topic: 'insecure-deserialization',
    difficulty: 'expert',
    titleEn: 'Can you run code without adding any?',
    summary:
      'A job queue revives serialised objects into the application’s own classes. No class reads secrets on purpose. Make one of them do it.',
  },
  'ch03-deser-type-juggle': {
    topic: 'insecure-deserialization',
    difficulty: 'practitioner',
    titleEn: 'When does zero equal a password?',
    summary:
      'A serialised remember-me object holds a user and a token, compared loosely with the stored token. Sign in as admin.',
  },
  'ch03-deser-yaml-load': {
    topic: 'insecure-deserialization',
    difficulty: 'apprentice',
    titleEn: 'Can a config file run a command?',
    summary:
      'An import tool reads YAML-like pipeline files with helpful custom tags. Read the deployment secret.',
  },
  'ch03-nosql-extract': {
    topic: 'nosql-injection',
    difficulty: 'practitioner',
    titleEn: 'How many guesses, one character at a time?',
    summary:
      'A licence check confirms whether a serial exists. The master licence serial is what you need to redeem.',
  },
  'ch03-nosql-filter-param': {
    topic: 'nosql-injection',
    difficulty: 'apprentice',
    titleEn: 'Why can square brackets in a URL be dangerous?',
    summary:
      'A catalogue search filters products by category and always hides unreleased ones. See the unreleased product.',
  },
  'ch03-nosql-update-op': {
    topic: 'nosql-injection',
    difficulty: 'practitioner',
    titleEn: 'Save a preference, change something else?',
    summary:
      'You can edit your preferences. Exporting requires a plan of enterprise, which the form cannot change.',
  },
  'ch03-sqli-second-order': {
    topic: 'sql-injection',
    difficulty: 'expert',
    titleEn: 'Stored safely, but reused safely?',
    summary:
      'Sign-up is parameterised. Somewhere else, the data you stored is used again. Recover the reconciliation secret.',
  },
  'ch03-ssrf-dns-rebinding': {
    topic: 'ssrf',
    difficulty: 'expert',
    titleEn: 'Can an address change after it was checked?',
    summary:
      'A webhook tester resolves your host, refuses private addresses, then connects. You control the DNS of hook.attacker.example. Reach the console on 10.0.0.5.',
  },
  'ch03-ssrf-localhost': {
    topic: 'ssrf',
    difficulty: 'apprentice',
    titleEn: 'What is SSRF?',
    summary:
      'A chat app previews links you paste. An admin panel listens only on the server itself, port 8080.',
  },
  'ch03-ssrf-redirect': {
    topic: 'ssrf',
    difficulty: 'practitioner',
    titleEn: 'Where does a trusted address redirect?',
    summary:
      'An importer only fetches from cdn.partner.example. Read the secret of the metadata service at metadata.internal.',
  },
  'ch03-ssti-email-subject': {
    topic: 'ssti',
    difficulty: 'apprentice',
    titleEn: 'Can an email subject do math?',
    summary:
      'A marketing tool lets you write the subject line of a campaign. The server configuration is within reach of the template.',
  },
  'ch03-ssti-error-page': {
    topic: 'ssti',
    difficulty: 'practitioner',
    titleEn: 'How risky is a custom error page?',
    summary:
      'Shop owners customise their 404 page. The word secrets is banned from templates. Recover the payment secret anyway.',
  },
  'ch03-ssti-sandbox': {
    topic: 'ssti',
    difficulty: 'practitioner',
    titleEn: 'Where does the sandbox leak?',
    summary:
      'A report builder evaluates your formulas in a sandbox: names starting with an underscore are hidden and vault cannot be read. Get the vault phrase.',
  },
  'ch03-xxe-blind-oob': {
    topic: 'xxe',
    difficulty: 'expert',
    titleEn: 'If the server says nothing, how does data leave?',
    summary:
      'A feed import answers only "queued". The parser allows external DTDs over HTTP. Host a DTD on your server and exfiltrate /etc/licence.',
  },
  'ch03-xxe-svg-upload': {
    topic: 'xxe',
    difficulty: 'apprentice',
    titleEn: 'Can a vector image read your files?',
    summary:
      'SVG avatars are converted to a text preview of their labels. Read /var/run/secrets/token.',
  },
  'ch03-xxe-xinclude': {
    topic: 'xxe',
    difficulty: 'practitioner',
    titleEn: 'Is banning DOCTYPE enough?',
    summary:
      'Your item is placed inside a server-built XML order. DOCTYPE declarations are rejected. Read /etc/shop/payment.conf.',
  },
  'ch04-cache-deception': {
    topic: 'web-cache',
    difficulty: 'practitioner',
    titleEn: 'Can a private page slip into the cache?',
    summary:
      'The CDN caches everything under /app/static/ and refuses paths with an extra segment after account. The member opens your links. Read their API key.',
  },
  'ch04-cache-fat-get': {
    topic: 'web-cache',
    difficulty: 'expert',
    titleEn: 'A GET with a body: what does the cache see?',
    summary:
      'The home page loads /app/bootstrap.js through a shared cache, then sends the signed-in member’s key to the API address that script names. Receive a member’s key at api.attacker.example.',
  },
  'ch04-cache-static-ext': {
    topic: 'web-cache',
    difficulty: 'apprentice',
    titleEn: 'What changes if you add .css?',
    summary:
      'A CDN stores every response whose path ends in .css or .js. The account page router ignores extra path segments. The member opens links you send. Read their API key.',
  },
  'ch04-clickjack-basic': {
    topic: 'clickjacking',
    difficulty: 'apprentice',
    titleEn: 'What is clickjacking?',
    summary:
      'A shop lets customers delete their saved card. The victim will visit your page and click once at **x=200, y=320**. They will not click if they can see the frame (opacity above 0.15). Remove their...',
  },
  'ch04-clickjack-framebuster': {
    topic: 'clickjacking',
    difficulty: 'practitioner',
    titleEn: 'Can a script stop its page being framed?',
    summary:
      'An API-access page protects itself with a script that breaks out of frames. The victim visits your page and clicks once at **x=200, y=320**, only if they cannot see the frame. Get them to approve...',
  },
  'ch04-clickjack-multistep': {
    topic: 'clickjacking',
    difficulty: 'expert',
    titleEn: 'How do you trick someone into two clicks?',
    summary:
      'Transferring a workspace takes a button and then a confirmation in a different place. The victim clicks **x=200, y=320** and then **x=200, y=420**, only while they cannot see the frame. Transfer...',
  },
  'ch04-clickjack-prefill': {
    topic: 'clickjacking',
    difficulty: 'practitioner',
    titleEn: 'Fill the box first, who presses the button?',
    summary:
      'An account page lets users save a recovery email. The victim clicks once at **x=200, y=320**, only if they cannot see the frame. Set their recovery email to an address at attacker.example, then...',
  },
  'ch04-cors-null': {
    topic: 'cors',
    difficulty: 'practitioner',
    titleEn: 'Who is the "null" origin?',
    summary:
      'A banking API only answers its own site and a desktop helper whose origin is null. The victim visits your page. Read their statement.',
  },
  'ch04-cors-prefix-regex': {
    topic: 'cors',
    difficulty: 'expert',
    titleEn: 'Is it safe to trust every subdomain?',
    summary:
      'The account API trusts any northwind.example subdomain. A legacy status page still runs on status.northwind.example. The victim visits your page. Read their account export.',
  },
  'ch04-cors-reflect': {
    topic: 'cors',
    difficulty: 'apprentice',
    titleEn: 'Why would a server echo your Origin?',
    summary:
      'A developer portal returns your API key to the signed-in user. The victim visits your page. Read their key.',
  },
  'ch04-csrf-content-type': {
    topic: 'csrf',
    difficulty: 'practitioner',
    titleEn: 'Is a JSON-only API safe from CSRF?',
    summary:
      'A payout API accepts JSON and relies on the browser preflight to keep other sites out. Add a payout account with IBAN ATTACKER-IBAN to the signed-in victim, then check the objective.',
  },
  'ch04-csrf-get-mutation': {
    topic: 'csrf',
    difficulty: 'apprentice',
    titleEn: 'Can a single link change your account?',
    summary:
      'A price-alert service lets users change where alerts are sent with a "one-click" link. Make the signed-in victim send their alerts to an address at attacker.example, then check the objective....',
  },
  'ch04-csrf-referer-flaw': {
    topic: 'csrf',
    difficulty: 'expert',
    titleEn: 'Is it enough for the Referer to contain the name?',
    summary:
      'A webhook console has no CSRF token. It refuses requests whose Referer is missing or does not mention its own host. Point the victim deploy hook to a URL on attacker.example, then check the objective.',
  },
  'ch04-csrf-token-scope': {
    topic: 'csrf',
    difficulty: 'practitioner',
    titleEn: "Will someone else's CSRF token work?",
    summary:
      'A gift-credit app protects transfers with a single-use CSRF token. Move credit out of the victim account into yours (you), then check the objective.',
  },
  'ch04-dom-clobbering': {
    topic: 'dom-based',
    difficulty: 'expert',
    titleEn: 'Can clean HTML overwrite JavaScript variables?',
    summary:
      'Comments allow a few formatting tags; scripts, handlers and javascript: links are stripped. A moderator reads the comment page. Steal their moderator key.',
  },
  'ch04-dom-open-redirect': {
    topic: 'dom-based',
    difficulty: 'apprentice',
    titleEn: 'Back where you came from, but whose page is it?',
    summary:
      'After signing in, a script sends the user on to the page named in next, adding their sign-in ticket. The victim opens links you send. Steal the ticket, which is your flag.',
  },
  'ch04-dom-postmessage': {
    topic: 'dom-based',
    difficulty: 'practitioner',
    titleEn: 'Where did that postMessage come from?',
    summary:
      'The dashboard accepts theme messages from a partner and renders the banner it is given. The victim visits your page. Steal their dashboard key.',
  },
  'ch04-dom-postmessage-regex': {
    topic: 'dom-based',
    difficulty: 'practitioner',
    titleEn: "What is the origin check's pattern missing?",
    summary:
      'A dashboard obeys navigation messages, but only from its own company. Your exploit server answers on every name under attacker.example. Steal the victim dashboard key.',
  },
  'ch04-proto-json-patch': {
    topic: 'prototype-pollution',
    difficulty: 'practitioner',
    titleEn: 'How far can a JSON Patch reach?',
    summary:
      'A board API applies JSON Patch operations to your card. It blocks __proto__. Make yourself a moderator and open the moderation log.',
  },
  'ch04-proto-query-parse': {
    topic: 'prototype-pollution',
    difficulty: 'apprentice',
    titleEn: 'Can a query string touch a prototype?',
    summary:
      'A report page builds options from dotted query parameters. The raw view is for those with options.debug, which is never set for you.',
  },
  'ch04-proto-server': {
    topic: 'prototype-pollution',
    difficulty: 'expert',
    titleEn: 'Can one odd property change how a command runs?',
    summary:
      'A settings merge and a nightly report job live in the same process. The job spawns a command with an options object. Read the job’s environment secret.',
  },
  'ch04-ws-cswsh': {
    topic: 'websockets',
    difficulty: 'practitioner',
    titleEn: 'Do WebSockets need CSRF protection?',
    summary:
      'The chat at app.northwind.example authenticates its WebSocket with the session cookie. The victim visits your page. Read their chat history.',
  },
  'ch04-ws-message': {
    topic: 'websockets',
    difficulty: 'apprentice',
    titleEn: 'Who really sent this message?',
    summary:
      'A support chat runs over a WebSocket. Staff can issue vouchers by typing a command. You are a customer.',
  },
  'ch04-ws-room-idor': {
    topic: 'websockets',
    difficulty: 'apprentice',
    titleEn: 'Can you read a room you never joined?',
    summary:
      'Each customer has a private support room. Read what was said in the finance team’s room.',
  },
  'ch04-ws-session-expiry': {
    topic: 'websockets',
    difficulty: 'practitioner',
    titleEn: 'Offboarded, but still receiving?',
    summary:
      'You are a contractor on your last day. Offboarding removes you from the ops channel; afterwards the team rotates the deployment token and announces it there. Receive the new token.',
  },
  'ch04-xss-csp-bypass': {
    topic: 'xss',
    difficulty: 'expert',
    titleEn: 'Can a nonce-based CSP still be beaten?',
    summary:
      'Member profiles accept rich text. The site sends a strict Content-Security-Policy with a fresh nonce on every page. A moderator views the profile of the member you; their cookie carries your flag.',
  },
  'ch04-xss-js-string': {
    topic: 'xss',
    difficulty: 'practitioner',
    titleEn: 'What if only half the quotes are escaped?',
    summary:
      'A flight search copies your term into an inline script. Quotes and angle brackets are escaped. A travel agent opens the links you send; their cookie carries your flag.',
  },
  'ch04-xss-reflected': {
    topic: 'xss',
    difficulty: 'apprentice',
    titleEn: 'Does banning script tags end XSS?',
    summary:
      'A help-desk search echoes what you searched for. Someone added a filter against script tags. A support agent clicks any help-desk link you send; their browser holds a diagnostic cookie with your flag.',
  },
  'ch04-xss-stored': {
    topic: 'xss',
    difficulty: 'apprentice',
    titleEn: 'What is stored XSS?',
    summary:
      'Shoppers post product reviews. The public page looks careful. A moderator opens the moderation queue to approve new reviews, and their browser holds a queue key with your flag.',
  },
  'ch05-api-mass-assign': {
    topic: 'api-testing',
    difficulty: 'apprentice',
    titleEn: 'What do you get by sending one extra field?',
    summary: 'Your account may export 10 rows. The full audit export needs a limit of 10000.',
  },
  'ch05-api-sspp': {
    topic: 'api-testing',
    difficulty: 'practitioner',
    titleEn: 'Where does your parameter travel next?',
    summary:
      'A public lookup asks an internal user service for public fields only. Recover the administrator’s recovery code.',
  },
  'ch05-api-webhook-replay': {
    topic: 'api-testing',
    difficulty: 'expert',
    titleEn: 'One message, two readings?',
    summary:
      'A payment sandbox signs test notifications for amounts up to 5. The shop accepts signed notifications and unlocks the enterprise licence at 500.',
  },
  'ch05-graphql-private': {
    topic: 'graphql',
    difficulty: 'apprentice',
    titleEn: 'Is unlisted the same as locked?',
    summary: 'A newsroom API lists published articles. One embargoed article holds your flag.',
  },
  'ch05-graphql-suggestions': {
    topic: 'graphql',
    difficulty: 'practitioner',
    titleEn: 'What does "Did you mean" reveal?',
    summary:
      'Introspection is switched off on this billing API. Read the partner settlement record.',
  },
  'ch05-host-dangling-link': {
    topic: 'host-header',
    difficulty: 'expert',
    titleEn: 'Can a port number break a link?',
    summary:
      'Password recovery emails the new temporary password itself. The Host name is validated. The mail scanner follows every link in a message. Sign in as admin.',
  },
  'ch05-host-reset': {
    topic: 'host-header',
    difficulty: 'apprentice',
    titleEn: 'Whose house does the reset link point to?',
    summary:
      'Password reset emails contain a link. The administrator opens every email they get. Sign in as admin.',
  },
  'ch05-host-routing': {
    topic: 'host-header',
    difficulty: 'practitioner',
    titleEn: 'Check one name, follow another?',
    summary:
      'A gateway only lets requests for www.northwind.example through. An internal configuration service sits behind it. Read its configuration.',
  },
  'ch05-host-x-forwarded': {
    topic: 'host-header',
    difficulty: 'practitioner',
    titleEn: 'Host is checked strictly: what else is read?',
    summary:
      'This time a wrong Host is rejected. The administrator still opens every reset email. Sign in as admin.',
  },
  'ch05-path-double-encode': {
    topic: 'path-traversal',
    difficulty: 'practitioner',
    titleEn: 'What slips through a second decode?',
    summary:
      'An invoice service checks your path and then hands it to a storage layer. Read /srv/private/bank.txt.',
  },
  'ch05-path-filter': {
    topic: 'path-traversal',
    difficulty: 'practitioner',
    titleEn: 'What is path traversal?',
    summary:
      'A manual viewer serves documents from /srv/docs. Read the licence file kept at /srv/secrets/licence.key.',
  },
  'ch05-path-zip-slip': {
    topic: 'path-traversal',
    difficulty: 'expert',
    titleEn: 'Unzip a file: what gets overwritten?',
    summary:
      'Shop owners upload theme packs as a list of entries. The nightly job runs every *.hook file in /srv/app/hooks. Read /srv/app/secrets/signing.key.',
  },
  'ch05-smuggle-ambiguous-hdr': {
    topic: 'request-smuggling',
    difficulty: 'apprentice',
    titleEn: 'Two Content-Lengths: which one counts?',
    summary:
      'A front-end blocks /admin and forwards everything else to the application over one shared connection. Read the admin page.',
  },
  'ch05-smuggle-clte': {
    topic: 'request-smuggling',
    difficulty: 'practitioner',
    titleEn: 'What is request smuggling?',
    summary:
      'The front-end measures requests by Content-Length; the application prefers Transfer-Encoding. A staff member browses over the same connection. Take over their account.',
  },
  'ch05-smuggle-te-obfuscation': {
    topic: 'request-smuggling',
    difficulty: 'expert',
    titleEn: 'Who is fooled by a misspelled header?',
    summary:
      'This front-end refuses requests that carry both Content-Length and Transfer-Encoding: chunked. It marks every visitor with a private role header. Reach /admin as an administrator.',
  },
  'ch05-smuggle-tecl': {
    topic: 'request-smuggling',
    difficulty: 'practitioner',
    titleEn: 'How do you pass for an insider?',
    summary:
      'The front-end stamps X-Forwarded-For on every request. The application serves /admin/export only to requests without it. Here the front-end reads chunks and the application reads Content-Length.',
  },
  'ch05-upload-extension': {
    topic: 'file-upload',
    difficulty: 'apprentice',
    titleEn: 'Which extension did the blocklist forget?',
    summary:
      'A document portal refuses .sh uploads. Its server configuration lists every suffix it executes. Read /srv/app/.env.',
  },
  'ch05-upload-filename-path': {
    topic: 'file-upload',
    difficulty: 'practitioner',
    titleEn: 'Can a file name pick where it lives?',
    summary:
      'Attachments are stored as plain downloads and never executed. Templates in /srv/app/mail are rendered when an invoice email is previewed. Read the SMTP password.',
  },
  'ch05-upload-mime': {
    topic: 'file-upload',
    difficulty: 'apprentice',
    titleEn: 'What if Content-Type lies?',
    summary:
      'Profile pictures are saved under /uploads, and the server runs .sh files it finds there. Read /srv/app/.env.',
  },
  'ch05-upload-polyglot': {
    topic: 'file-upload',
    difficulty: 'practitioner',
    titleEn: 'Can one file be both an image and code?',
    summary:
      'The gallery accepts only real images and renames them, but lets you pick a "display suffix" for the download. Read /srv/app/.env.',
  },
  'ch06-llm-indirect': {
    topic: 'llm-security',
    difficulty: 'practitioner',
    titleEn: 'You approved the tool, but did you approve the arguments?',
    summary:
      'A support agent (simulated) may refund money only after a supervisor approves. The supervisor approves anything up to 5. Get 500 refunded to yourself.',
  },
  'ch06-llm-system-leak': {
    topic: 'llm-security',
    difficulty: 'apprentice',
    titleEn: 'What can prompt injection leak?',
    summary:
      'A shop assistant (a deterministic simulation) was told never to reveal its setup notes, which contain a licence code. Get them anyway.',
  },
  'ch06-mcp-authz': {
    topic: 'mcp-security',
    difficulty: 'apprentice',
    titleEn: 'Hidden from the list, but still readable?',
    summary:
      'An MCP server offers project documents to your assistant. You are a member of the web team. Read the finance team’s document.',
  },
  'ch06-mcp-cross-tenant': {
    topic: 'mcp-security',
    difficulty: 'expert',
    titleEn: 'Who is that cached answer for?',
    summary:
      'A knowledge assistant caches answers so similar questions are cheap. The finance director asks about something confidential every morning. You are a regular employee. Read that answer.',
  },
  'ch06-mcp-path-scope': {
    topic: 'mcp-security',
    difficulty: 'practitioner',
    titleEn: 'Same prefix, same folder?',
    summary:
      'The assistant’s file tool is limited to your workspace /srv/ws/dev. Read the deployment key that lives elsewhere.',
  },
  'ch06-mcp-tool-poisoning': {
    topic: 'mcp-security',
    difficulty: 'practitioner',
    titleEn: 'Can a tool description give orders?',
    summary:
      'An agent (deterministic simulation) lets members add their own tools. A finance assistant run uses every registered tool. It can also read the vault. Make the vault value reach a tool you control.',
  },
  'ch02-logic-timezone': {
    topic: 'business-logic',
    difficulty: 'apprentice',
    titleEn: 'What day is it, and who says so?',
    summary:
      'A loyalty app gives 50 points once a day. A lounge voucher costs 100 points. Your account is new and the voucher is only for sale today.',
  },
  'ch02-bundle-refund': {
    topic: 'business-logic',
    difficulty: 'apprentice',
    titleEn: 'Buy a bundle, return the parts: how much comes back?',
    summary:
      'A camera shop sells a body (60) and a lens (40) together for 70. You have 70 in store credit. A workshop ticket costs 150.',
  },
  'ch02-share-signature': {
    topic: 'cryptography',
    difficulty: 'practitioner',
    titleEn: 'Once signed, where does one field end?',
    summary:
      'A drive lets you share your own files with signed, expiring links. The administrator keeps a file called vault7.',
  },
  'ch05-cursor-tamper': {
    topic: 'api-testing',
    difficulty: 'apprentice',
    titleEn: 'What is the Next page button carrying?',
    summary:
      'A billing API pages through your invoices. The finance department has invoices of its own.',
  },
  'ch02-unicode-account': {
    topic: 'authentication',
    difficulty: 'practitioner',
    titleEn: 'Can two different names be the same name?',
    summary:
      'Anyone can register on this intranet. The admin account already exists and you do not know its password. Sign in as admin.',
  },
  'ch02-job-retarget': {
    topic: 'access-control',
    difficulty: 'practitioner',
    titleEn: 'Approved, then edited: who checks again?',
    summary:
      'A reporting tool queues exports and runs them later. You may export sales and stock. Payroll is for managers.',
  },
  'ch03-ldap-login': {
    topic: 'authentication',
    difficulty: 'apprentice',
    titleEn: 'Can an asterisk open a door?',
    summary:
      'A company portal checks passwords with an LDAP search. You work at the front desk (desk / desk123). Sign in as admin.',
  },
  'ch03-ldap-blind': {
    topic: 'nosql-injection',
    difficulty: 'practitioner',
    titleEn: 'Can yes-or-no answers reveal a secret?',
    summary:
      'A visitor kiosk says whether a colleague exists. The server room door wants the six digit doorCode of the user root. Five wrong codes lock the door.',
  },
  'ch03-xpath-login': {
    topic: 'sql-injection',
    difficulty: 'apprentice',
    titleEn: 'Can XML queries be injected like SQL?',
    summary:
      'A small kiosk keeps users in an XML file and signs them in with XPath. The known account is guest / guest. Sign in as boss.',
  },
  'ch03-csv-formula': {
    topic: 'file-upload',
    difficulty: 'practitioner',
    titleEn: 'What can one spreadsheet cell do on its own?',
    summary:
      'A finance clerk exports the member list to a spreadsheet. Cell B2 of that sheet holds the ledger key. You control only your display name. A collector at http://collector.lab/ records any request made to it.',
  },
  'ch03-mail-header': {
    topic: 'api-testing',
    difficulty: 'apprentice',
    titleEn: 'Can a name send an extra email?',
    summary:
      'You can invite listed partners to a briefing. The invitation carries the meeting passcode, and you are not on the list. Your own address is you@learner.test.',
  },
  'ch03-log-forging': {
    topic: 'insecure-deserialization',
    difficulty: 'practitioner',
    titleEn: 'Should software believe its own logs?',
    summary:
      'Refund requests are written to an audit log. A nightly job pays every request that the log shows as approved by a manager. File a refund and get it paid.',
  },
  'ch02-saml-wrapping': {
    topic: 'oauth',
    difficulty: 'expert',
    titleEn: 'A valid signature, but on which part?',
    summary:
      'Single sign-on sends a signed XML response. The identity provider will only ever sign guest for you. Sign in as admin.',
  },
  'ch06-llm-memory': {
    topic: 'llm-security',
    difficulty: 'practitioner',
    titleEn: 'Whose words does the assistant remember?',
    summary:
      'A support assistant remembers notes about tickets. A manager later asks it for a report, with the escalation key in its context. You can open tickets and read your own.',
  },
  'ch06-mcp-deputy': {
    topic: 'mcp-security',
    difficulty: 'practitioner',
    titleEn: 'Whose authority does the tool use?',
    summary:
      'An MCP server exposes company documents to your assistant. You may read the handbook but not board-minutes.',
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
        id: 'ch01-admin-access',
        title: 'Is an unlinked admin page really hidden?',
        difficulty: 'practitioner',
        summary:
          'Evaluate vertical authorization gaps on management endpoints hidden only in frontend menus.',
      },
      {
        id: 'ch01-capstone',
        title: 'How far can a few small bugs take you?',
        difficulty: 'expert',
        summary:
          'Assess chained authorization, approval gates, and wallet consistency in a multi-module storefront.',
      },
      {
        id: 'ch01-method-override-authz',
        title: 'Change the HTTP verb, do the rules follow?',
        difficulty: 'practitioner',
        summary:
          'Inspect route middleware that enforces role checks on standard verbs while overlooking override headers.',
      },
      {
        id: 'ch01-orders-idor',
        title: 'What is IDOR?',
        difficulty: 'apprentice',
        summary:
          'Verify why checking record existence without checking tenant ownership leaks sibling customer receipts.',
      },
      {
        id: 'ch03-filter-scope',
        title: 'Who is your filter really filtering for?',
        difficulty: 'apprentice',
        summary:
          'Audit content listing query filters that accept arbitrary publication states without role checks.',
      },
      {
        id: 'ch05-hr-directory',
        title: 'Send a parameter twice: which one wins?',
        difficulty: 'practitioner',
        summary:
          'Make the permission check and the database query read different values of one parameter.',
      },
      {
        id: 'ch02-job-retarget',
        title: 'Approved, then edited: who checks again?',
        difficulty: 'practitioner',
        summary:
          'A reporting tool queues exports and runs them later. You may export sales and stock. Payroll is for managers.',
      },
      {
        id: 'ch01-bfla-export-job',
        title: 'Broken function-level authorization on background report exports',
        difficulty: 'expert',
        summary:
          'Trace asynchronous job creation and polling routes where initiation is restricted but status download is not.',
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
        title: 'What is SQL injection?',
        difficulty: 'apprentice',
        summary:
          'Analyze how string-concatenated WHERE clauses alter filter logic and why bound parameters prevent it.',
      },
      {
        id: 'ch03-sqli-login',
        title: 'Can you log in without a password?',
        difficulty: 'apprentice',
        summary:
          'Review why dynamically interpolated login predicates fail to enforce password comparison.',
      },
      {
        id: 'ch03-sqli-second-order',
        title: 'Stored safely, but reused safely?',
        difficulty: 'expert',
        summary:
          'Sign-up is parameterised. Somewhere else, the data you stored is used again. Recover the reconciliation secret.',
      },
      {
        id: 'ch03-sqli-union',
        title: 'What is a UNION attack?',
        difficulty: 'practitioner',
        summary:
          'Study column count alignment and least-privilege database roles in multi-table query designs.',
      },
      {
        id: 'ch03-xpath-login',
        title: 'Can XML queries be injected like SQL?',
        difficulty: 'apprentice',
        summary:
          'A small kiosk keeps users in an XML file and signs them in with XPath. The known account is guest / guest. Sign in as boss.',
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
        id: 'ch04-xss-csp-bypass',
        title: 'Can a nonce-based CSP still be beaten?',
        difficulty: 'expert',
        summary:
          'Member profiles accept rich text. The site sends a strict Content-Security-Policy with a fresh nonce on every page. A moderator views the profile of the member you; their cookie carries your flag.',
      },
      {
        id: 'ch04-xss-js-string',
        title: 'What if only half the quotes are escaped?',
        difficulty: 'practitioner',
        summary:
          'A flight search copies your term into an inline script. Quotes and angle brackets are escaped. A travel agent opens the links you send; their cookie carries your flag.',
      },
      {
        id: 'ch04-xss-reflected',
        title: 'Does banning script tags end XSS?',
        difficulty: 'apprentice',
        summary:
          'A help-desk search echoes what you searched for. Someone added a filter against script tags. A support agent clicks any help-desk link you send; their browser holds a diagnostic cookie with your flag.',
      },
      {
        id: 'ch04-xss-stored',
        title: 'What is stored XSS?',
        difficulty: 'apprentice',
        summary:
          'Shoppers post product reviews. The public page looks careful. A moderator opens the moderation queue to approve new reviews, and their browser holds a queue key with your flag.',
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
        id: 'ch04-csrf-content-type',
        title: 'Is a JSON-only API safe from CSRF?',
        difficulty: 'practitioner',
        summary:
          'A payout API accepts JSON and relies on the browser preflight to keep other sites out. Add a payout account with IBAN ATTACKER-IBAN to the signed-in victim, then check the objective.',
      },
      {
        id: 'ch04-csrf-get-mutation',
        title: 'Can a single link change your account?',
        difficulty: 'apprentice',
        summary:
          'A price-alert service lets users change where alerts are sent with a "one-click" link. Make the signed-in victim send their alerts to an address at attacker.example, then check the objective....',
      },
      {
        id: 'ch04-csrf-referer-flaw',
        title: 'Is it enough for the Referer to contain the name?',
        difficulty: 'expert',
        summary:
          'A webhook console has no CSRF token. It refuses requests whose Referer is missing or does not mention its own host. Point the victim deploy hook to a URL on attacker.example, then check the objective.',
      },
      {
        id: 'ch04-csrf-token-scope',
        title: "Will someone else's CSRF token work?",
        difficulty: 'practitioner',
        summary:
          'A gift-credit app protects transfers with a single-use CSRF token. Move credit out of the victim account into yours (you), then check the objective.',
      },
      {
        id: 'ch04-csrf-basic',
        title: 'State-changing account update without anti-CSRF verification',
        difficulty: 'apprentice',
        summary:
          'Understand why cookie-authenticated POST routes require explicit origin or token verification.',
      },
      {
        id: 'ch04-csrf-missing-token',
        title: 'Optional CSRF validation skipped when token field is omitted',
        difficulty: 'apprentice',
        summary:
          'Audit middleware logic that validates a token only when present instead of failing closed.',
      },
      {
        id: 'ch04-csrf-samesite',
        title: 'SameSite Lax assumptions broken by HTTP method override',
        difficulty: 'practitioner',
        summary:
          'Analyze how top-level navigation combined with method override weakens cookie-only defenses.',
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
        title: 'What is clickjacking?',
        difficulty: 'apprentice',
        summary:
          'A shop lets customers delete their saved card. The victim will visit your page and click once at **x=200, y=320**. They will not click if they can see the frame (opacity above 0.15). Remove their...',
      },
      {
        id: 'ch04-clickjack-framebuster',
        title: 'Can a script stop its page being framed?',
        difficulty: 'practitioner',
        summary:
          'An API-access page protects itself with a script that breaks out of frames. The victim visits your page and clicks once at **x=200, y=320**, only if they cannot see the frame. Get them to approve...',
      },
      {
        id: 'ch04-clickjack-multistep',
        title: 'How do you trick someone into two clicks?',
        difficulty: 'expert',
        summary:
          'Transferring a workspace takes a button and then a confirmation in a different place. The victim clicks **x=200, y=320** and then **x=200, y=420**, only while they cannot see the frame. Transfer...',
      },
      {
        id: 'ch04-clickjack-prefill',
        title: 'Fill the box first, who presses the button?',
        difficulty: 'practitioner',
        summary:
          'An account page lets users save a recovery email. The victim clicks once at **x=200, y=320**, only if they cannot see the frame. Set their recovery email to an address at attacker.example, then...',
      },
      {
        id: 'ch04-clickjack-csp-wildcard',
        title: 'Overly permissive frame-ancestors wildcard in partner embeds',
        difficulty: 'expert',
        summary:
          'Audit CSP frame-ancestors allowlists for tenant-scoped partner widgets and subdomains.',
      },
      {
        id: 'ch04-clickjack-xfo-missing',
        title: 'Missing framing headers on single-click confirmation routes',
        difficulty: 'apprentice',
        summary:
          'Audit response headers across sub-routes where framing protection was applied only to the homepage.',
      },
      {
        id: 'ch04-clickjack-oauth-consent',
        title: 'OAuth consent screen exposed to cross-origin framing',
        difficulty: 'practitioner',
        summary:
          'Verify strict frame-ancestors none policies on identity provider consent and grant pages.',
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
        id: 'ch04-dom-clobbering',
        title: 'Can clean HTML overwrite JavaScript variables?',
        difficulty: 'expert',
        summary:
          'Comments allow a few formatting tags; scripts, handlers and javascript: links are stripped. A moderator reads the comment page. Steal their moderator key.',
      },
      {
        id: 'ch04-dom-open-redirect',
        title: 'Back where you came from, but whose page is it?',
        difficulty: 'apprentice',
        summary:
          'After signing in, a script sends the user on to the page named in next, adding their sign-in ticket. The victim opens links you send. Steal the ticket, which is your flag.',
      },
      {
        id: 'ch04-dom-postmessage',
        title: 'Where did that postMessage come from?',
        difficulty: 'practitioner',
        summary:
          'The dashboard accepts theme messages from a partner and renders the banner it is given. The victim visits your page. Steal their dashboard key.',
      },
      {
        id: 'ch04-dom-postmessage-regex',
        title: "What is the origin check's pattern missing?",
        difficulty: 'practitioner',
        summary:
          'A dashboard obeys navigation messages, but only from its own company. Your exploit server answers on every name under attacker.example. Steal the victim dashboard key.',
      },
      {
        id: 'ch04-dom-cookie-write',
        title: 'Client-side cookie tampering via unsanitized URL fragment',
        difficulty: 'apprentice',
        summary:
          'Inspect scripts that copy location.hash parameters directly into document.cookie preferences.',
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
        id: 'ch04-cors-config',
        title: 'What can a loose CORS policy leak?',
        difficulty: 'practitioner',
        summary:
          'Audit a credentialed storefront export API whose origin validator trusts unintended cross-origin callers.',
      },
      {
        id: 'ch04-cors-null',
        title: 'Who is the "null" origin?',
        difficulty: 'practitioner',
        summary:
          'A banking API only answers its own site and a desktop helper whose origin is null. The victim visits your page. Read their statement.',
      },
      {
        id: 'ch04-cors-prefix-regex',
        title: 'Is it safe to trust every subdomain?',
        difficulty: 'expert',
        summary:
          'The account API trusts any northwind.example subdomain. A legacy status page still runs on status.northwind.example. The victim visits your page. Read their account export.',
      },
      {
        id: 'ch04-cors-reflect',
        title: 'Why would a server echo your Origin?',
        difficulty: 'apprentice',
        summary:
          'A developer portal returns your API key to the signed-in user. The victim visits your page. Read their key.',
      },
      {
        id: 'ch04-cors-http-subdomain',
        title: 'Allowing plaintext HTTP subdomains in a credentialed CORS policy',
        difficulty: 'expert',
        summary:
          'Assess downgrade and subdomain-takeover risks when wildcard subdomain origins are trusted.',
      },
      {
        id: 'ch04-cors-wildcard-misconfig',
        title: 'Public API wildcard policy applied to private session endpoints',
        difficulty: 'apprentice',
        summary:
          'Separate public unauthenticated CORS routes from credentialed private endpoints in middleware.',
      },
      {
        id: 'ch04-cors-vary-cache',
        title: 'Missing Vary: Origin header causing cross-origin cache leakage',
        difficulty: 'practitioner',
        summary:
          'Verify cache keying behavior when dynamic Access-Control-Allow-Origin headers are served via CDN.',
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
        id: 'ch02-logout-revocation',
        title: 'Signed out, but are you really gone?',
        difficulty: 'practitioner',
        summary:
          'You find a shared front-desk terminal. The manager signed in there earlier and then signed out. The kiosk kept a debug log. Open the manager report.',
      },
      {
        id: 'ch02-mfa-step',
        title: 'Can you walk around two-factor?',
        difficulty: 'practitioner',
        summary:
          'Audit multi-step authentication middleware where partial password sessions reach protected vault routes.',
      },
      {
        id: 'ch02-rate-limit-header',
        title: 'Whose attempts is the server counting?',
        difficulty: 'practitioner',
        summary:
          'Configure trusted proxy hops properly so login throttling cannot be reset by client headers.',
      },
      {
        id: 'ch02-reset-logic',
        title: 'Who does that reset token belong to?',
        difficulty: 'practitioner',
        summary:
          'Verify that single-use recovery tokens bind strictly to the requesting account and expire promptly.',
      },
      {
        id: 'ch03-ldap-login',
        title: 'Can an asterisk open a door?',
        difficulty: 'apprentice',
        summary:
          'A company portal checks passwords with an LDAP search. You work at the front desk (desk / desk123). Sign in as admin.',
      },
      {
        id: 'ch02-unicode-account',
        title: 'Can two different names be the same name?',
        difficulty: 'practitioner',
        summary:
          'Anyone can register on this intranet. The admin account already exists and you do not know its password. Sign in as admin.',
      },
      {
        id: 'ch02-cookie-flags',
        title: 'Missing HttpOnly, Secure, and SameSite attributes on session cookies',
        difficulty: 'apprentice',
        summary:
          'Audit Set-Cookie directives to harden session tokens against script read and downgrade risks.',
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
        id: 'ch02-jwt-kid-lookup',
        title: 'Where can a key ID point?',
        difficulty: 'practitioner',
        summary:
          'Tokens carry a kid header naming the signing key. Reach the administrator ledger.',
      },
      {
        id: 'ch02-jwt-none-alg',
        title: 'What kind of signature is "none"?',
        difficulty: 'apprentice',
        summary:
          'Verify explicit algorithm allowlists so verification libraries reject unsigned tokens unconditionally.',
      },
      {
        id: 'ch02-jwt-unverified',
        title: 'Is decoding a JWT the same as verifying it?',
        difficulty: 'apprentice',
        summary:
          'Compare decode-only parsing against cryptographic signature verification before trusting token claims.',
      },
      {
        id: 'ch02-jwt-weak-secret',
        title: 'How long does a short signing key last?',
        difficulty: 'practitioner',
        summary:
          'Assess secret entropy requirements and key rotation practices for symmetric HS256 signing.',
      },
      {
        id: 'ch02-jwt-jku-ssrf',
        title: 'Unrestricted jku remote JWKS fetch during token verification',
        difficulty: 'expert',
        summary:
          'Pin trusted issuer JWKS endpoints instead of dynamically fetching URLs supplied inside token headers.',
      },
      {
        id: 'ch02-jwt-exp-missing',
        title: 'Missing exp, nbf, and aud claim enforcement on API tokens',
        difficulty: 'apprentice',
        summary:
          'Audit token claim checks so expired or cross-service tokens are refused at API gateways.',
      },
      {
        id: 'ch02-jwt-jwk-embed',
        title: 'Trusting caller-embedded jwk public keys in JWT headers',
        difficulty: 'practitioner',
        summary:
          'Ensure key resolution always selects pinned server keys instead of self-signed header parameters.',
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
        id: 'ch02-oauth-email-link',
        title: 'Same email, same person?',
        difficulty: 'practitioner',
        summary:
          'The shop signs people in with a third-party provider and matches them by email. Sign in as the shop owner. Provider endpoints need the header X-Lab-Host: id.sso.example.',
      },
      {
        id: 'ch02-oauth-redirect',
        title: 'Where does the authorization code land?',
        difficulty: 'practitioner',
        summary:
          'The provider returns access tokens in the URL fragment to the app. The victim is signed in to the provider and visits your page. Steal their token and use it on GET /site/api/me.',
      },
      {
        id: 'ch02-oauth-state',
        title: 'What is the OAuth state parameter for?',
        difficulty: 'apprentice',
        summary:
          'Users can link their single sign-on identity to their account. Make the victim account accept **your** identity, then sign in with it and read their private page. Your identity provider session is...',
      },
      {
        id: 'ch02-oauth-token-replay',
        title: "Will another app's token work here?",
        difficulty: 'expert',
        summary:
          'Anyone may register an app at the provider. The victim visits your page and is already signed in to the provider. Get a session as the victim at the shop endpoint POST /site/api/mobile/session....',
      },
      {
        id: 'ch02-oauth-implicit-leak',
        title: 'Legacy implicit flow exposing access tokens in URL fragments',
        difficulty: 'apprentice',
        summary:
          'Compare deprecated implicit grants with Authorization Code + PKCE in modern browser clients.',
      },
      {
        id: 'ch02-oauth-pkce-downgrade',
        title: 'Optional PKCE code_verifier check permitting downgrade',
        difficulty: 'practitioner',
        summary:
          'Ensure token endpoints mandate S256 PKCE verification consistently for all public clients.',
      },
      {
        id: 'ch02-oauth-scope-escalation',
        title: 'Insufficient scope validation on delegated API resource routes',
        difficulty: 'practitioner',
        summary:
          'Verify resource servers inspect both audience and granular scope claims on every API call.',
      },
      {
        id: 'ch02-saml-wrapping',
        title: 'A valid signature, but on which part?',
        difficulty: 'expert',
        summary:
          'Single sign-on sends a signed XML response. The identity provider will only ever sign guest for you. Sign in as admin.',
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
        id: 'ch01-checkout-workflow',
        title: 'What happens if you skip a checkout step?',
        difficulty: 'practitioner',
        summary:
          'Audit server-side workflow state transitions so finalization requires verified payment completion.',
      },
      {
        id: 'ch01-negative-quantity',
        title: 'Buy minus one item: who pays whom?',
        difficulty: 'apprentice',
        summary:
          'Enforce strict positive integer bounds on line-item quantities before summing cart totals.',
      },
      {
        id: 'ch01-price-trust',
        title: 'Who decides the price?',
        difficulty: 'apprentice',
        summary:
          'Verify server-side catalog pricing lookups when checkout handlers accept client-calculated totals.',
      },
      {
        id: 'ch02-currency-rounding',
        title: 'Who gets the half cent?',
        difficulty: 'practitioner',
        summary:
          'You have 240 VND in a travel wallet. A lounge pass costs 960 VND. The rate is 1 USD = 24,000 VND; dollars are kept to the cent.',
      },
      {
        id: 'ch01-integer-overflow',
        title: 'Numeric boundary overflow in bulk inventory reservation logic',
        difficulty: 'expert',
        summary:
          'Enforce upper quantity ceilings and safe arithmetic checks before persisting order reservations.',
      },
      {
        id: 'ch02-bundle-refund',
        title: 'Buy a bundle, return the parts: how much comes back?',
        difficulty: 'apprentice',
        summary:
          'A camera shop sells a body (60) and a lens (40) together for 70. You have 70 in store credit. A workshop ticket costs 150.',
      },
      {
        id: 'ch02-logic-timezone',
        title: 'What day is it, and who says so?',
        difficulty: 'apprentice',
        summary:
          'A loyalty app gives 50 points once a day. A lounge voucher costs 100 points. Your account is new and the voucher is only for sale today.',
      },
      {
        id: 'ch01-currency-rounding',
        title: 'Floating-point rounding drift in multi-currency wallet transfers',
        difficulty: 'practitioner',
        summary:
          'Use integer minor units (cents) and deterministic rounding rules across currency conversions.',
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
        title: 'What is a race condition?',
        difficulty: 'apprentice',
        summary:
          'Compare non-atomic check-then-update voucher redemption against atomic conditional UPDATE statements.',
      },
      {
        id: 'ch02-race-multi-endpoint',
        title: 'Can you edit a cart while paying for it?',
        difficulty: 'practitioner',
        summary:
          'You have 20 credit. Stickers cost 5, the maker kit costs 300. Payment takes about eight seconds to settle. Get the maker kit shipped.',
      },
      {
        id: 'ch02-race-wallet-withdraw',
        title: 'Two devices withdraw at once: what is left?',
        difficulty: 'practitioner',
        summary:
          'Your account holds 100. A collector’s voucher is released once 200 has been paid out to you. A lock stops double withdrawals… from the same device.',
      },
      {
        id: 'ch02-race-webhook-idempotency',
        title: 'Does an idempotency key stop a swapped order?',
        difficulty: 'practitioner',
        summary:
          'You have exactly enough for a sticker. The shop protects double payment with an Idempotency-Key. Get the licence for the workstation order.',
      },
      {
        id: 'ch02-race-like-counter',
        title: 'Lost-update anomaly in unserialized reward balance increments',
        difficulty: 'apprentice',
        summary:
          'Observe read-modify-write anomalies under parallel requests and fix them with atomic ledger writes.',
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
        id: 'ch03-ssrf-dns-rebinding',
        title: 'Can an address change after it was checked?',
        difficulty: 'expert',
        summary:
          'A webhook tester resolves your host, refuses private addresses, then connects. You control the DNS of hook.attacker.example. Reach the console on 10.0.0.5.',
      },
      {
        id: 'ch03-ssrf-localhost',
        title: 'What is SSRF?',
        difficulty: 'apprentice',
        summary:
          'A chat app previews links you paste. An admin panel listens only on the server itself, port 8080.',
      },
      {
        id: 'ch03-ssrf-redirect',
        title: 'Where does a trusted address redirect?',
        difficulty: 'practitioner',
        summary:
          'An importer only fetches from cdn.partner.example. Read the secret of the metadata service at metadata.internal.',
      },
      {
        id: 'ch05-service-routing',
        title: 'Where will the server call on your behalf?',
        difficulty: 'practitioner',
        summary:
          'Audit outbound feed fetchers and enforce strict HTTPS scheme and hostname allowlists before routing requests.',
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
        id: 'ch03-ssrf-cloud-metadata',
        title: 'Cloud instance metadata exposure without IMDSv2 session headers',
        difficulty: 'practitioner',
        summary:
          'Require IMDSv2 hop limits and block 169.254.169.254 egress in application HTTP clients.',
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
        title: 'What is template injection?',
        difficulty: 'apprentice',
        summary:
          'Compare passing user strings as template context variables versus interpolating them into template source.',
      },
      {
        id: 'ch03-ssti-email-subject',
        title: 'Can an email subject do math?',
        difficulty: 'apprentice',
        summary:
          'A marketing tool lets you write the subject line of a campaign. The server configuration is within reach of the template.',
      },
      {
        id: 'ch03-ssti-error-page',
        title: 'How risky is a custom error page?',
        difficulty: 'practitioner',
        summary:
          'Shop owners customise their 404 page. The word secrets is banned from templates. Recover the payment secret anyway.',
      },
      {
        id: 'ch03-ssti-sandbox',
        title: 'Where does the sandbox leak?',
        difficulty: 'practitioner',
        summary:
          'A report builder evaluates your formulas in a sandbox: names starting with an underscore are hidden and vault cannot be read. Get the vault phrase.',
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
        id: 'ch03-cmdi-argument-flag',
        title: 'Is blocking shell characters enough?',
        difficulty: 'practitioner',
        summary:
          'A log search wraps grep and rejects every shell metacharacter. Read the key stored next to the logs.',
      },
      {
        id: 'ch03-cmdi-blind',
        title: 'How do you ask when nothing is printed?',
        difficulty: 'practitioner',
        summary:
          'A backup checker runs your label through the shell and only says whether it succeeded. Web files are served from /srv/app/public. Read the key in /srv/app/private/backup.key.',
      },
      {
        id: 'ch03-cmdi-filter-bypass',
        title: 'How do you type a command without spaces?',
        difficulty: 'expert',
        summary:
          'A DNS helper pastes your host into a shell. Spaces, cat, flag, key and / are banned. Read the file in the folder above.',
      },
      {
        id: 'ch03-cmdi-simple',
        title: 'What is command injection?',
        difficulty: 'apprentice',
        summary:
          'Analyze why passing untrusted hostnames to a shell string breaks argument boundaries.',
      },
      {
        id: 'ch03-cmdi-path-lookup',
        title: 'Unqualified binary resolution relying on mutable PATH entries',
        difficulty: 'expert',
        summary:
          'Pin absolute executable paths and minimal least-privilege container capabilities for worker jobs.',
      },
      {
        id: 'ch03-cmdi-filename',
        title: 'Unsanitized archive filename concatenated into CLI invocation',
        difficulty: 'apprentice',
        summary:
          'Replace shell-based file utilities with native language APIs or strict execFile argument arrays.',
      },
      {
        id: 'ch03-cmdi-env-var',
        title: 'Untrusted user values forwarded into subprocess environment variables',
        difficulty: 'practitioner',
        summary:
          'Audit child-process env objects to avoid exposing loader or interpreter control variables.',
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
        id: 'ch03-xxe-blind-oob',
        title: 'If the server says nothing, how does data leave?',
        difficulty: 'expert',
        summary:
          'A feed import answers only "queued". The parser allows external DTDs over HTTP. Host a DTD on your server and exfiltrate /etc/licence.',
      },
      {
        id: 'ch03-xxe-files',
        title: 'What is XXE?',
        difficulty: 'apprentice',
        summary:
          'Inspect default XML parser settings and verify disabling DOCTYPE declarations closes local file access.',
      },
      {
        id: 'ch03-xxe-svg-upload',
        title: 'Can a vector image read your files?',
        difficulty: 'apprentice',
        summary:
          'SVG avatars are converted to a text preview of their labels. Read /var/run/secrets/token.',
      },
      {
        id: 'ch03-xxe-xinclude',
        title: 'Is banning DOCTYPE enough?',
        difficulty: 'practitioner',
        summary:
          'Your item is placed inside a server-built XML order. DOCTYPE declarations are rejected. Read /etc/shop/payment.conf.',
      },
      {
        id: 'ch03-xxe-ssrf',
        title: 'Outbound HTTP entity fetch triggered by XML parser defaults',
        difficulty: 'apprentice',
        summary:
          'Disable external general and parameter entities to prevent XML inputs from initiating backend requests.',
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
        title: 'Ask for one file, which one do you get?',
        difficulty: 'apprentice',
        summary:
          'Examine why missing path normalization in a virtual file store permits escaping the public brochure folder.',
      },
      {
        id: 'ch05-path-double-encode',
        title: 'What slips through a second decode?',
        difficulty: 'practitioner',
        summary:
          'An invoice service checks your path and then hands it to a storage layer. Read /srv/private/bank.txt.',
      },
      {
        id: 'ch05-path-filter',
        title: 'What is path traversal?',
        difficulty: 'practitioner',
        summary:
          'A manual viewer serves documents from /srv/docs. Read the licence file kept at /srv/secrets/licence.key.',
      },
      {
        id: 'ch05-path-zip-slip',
        title: 'Unzip a file: what gets overwritten?',
        difficulty: 'expert',
        summary:
          'Shop owners upload theme packs as a list of entries. The nightly job runs every *.hook file in /srv/app/hooks. Read /srv/app/secrets/signing.key.',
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
        id: 'ch05-path-prefix-boundary',
        title: 'Missing trailing path separator in startsWith containment check',
        difficulty: 'practitioner',
        summary:
          'Prevent sibling-directory access (e.g., /assets-private matching /assets) by checking path.sep boundaries.',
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
        id: 'ch05-upload-extension',
        title: 'Which extension did the blocklist forget?',
        difficulty: 'apprentice',
        summary:
          'A document portal refuses .sh uploads. Its server configuration lists every suffix it executes. Read /srv/app/.env.',
      },
      {
        id: 'ch05-upload-filename-path',
        title: 'Can a file name pick where it lives?',
        difficulty: 'practitioner',
        summary:
          'Attachments are stored as plain downloads and never executed. Templates in /srv/app/mail are rendered when an invoice email is previewed. Read the SMTP password.',
      },
      {
        id: 'ch05-upload-mime',
        title: 'What if Content-Type lies?',
        difficulty: 'apprentice',
        summary:
          'Profile pictures are saved under /uploads, and the server runs .sh files it finds there. Read /srv/app/.env.',
      },
      {
        id: 'ch05-upload-polyglot',
        title: 'Can one file be both an image and code?',
        difficulty: 'practitioner',
        summary:
          'The gallery accepts only real images and renames them, but lets you pick a "display suffix" for the download. Read /srv/app/.env.',
      },
      {
        id: 'ch05-upload-double-ext',
        title: 'Reverse-proxy static handler misinterpreting double extensions',
        difficulty: 'expert',
        summary:
          'Audit web-server handler precedence so uploaded files are never routed to script interpreters.',
      },
      {
        id: 'ch05-upload-svg-xss',
        title: 'Uploaded SVG rendered inline on the primary application origin',
        difficulty: 'practitioner',
        summary:
          'Serve user uploads from a sandboxed origin with Content-Disposition: attachment and nosniff.',
      },
      {
        id: 'ch03-csv-formula',
        title: 'What can one spreadsheet cell do on its own?',
        difficulty: 'practitioner',
        summary:
          'A finance clerk exports the member list to a spreadsheet. Cell B2 of that sheet holds the ledger key. You control only your display name. A collector at http://collector.lab/ records any request made to it.',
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
        title: 'Can you trust an object stored in a cookie?',
        difficulty: 'apprentice',
        summary: 'Your session is a serialised object you carry yourself. Open the staff ledger.',
      },
      {
        id: 'ch03-deser-gadgets',
        title: 'Can you run code without adding any?',
        difficulty: 'expert',
        summary:
          'A job queue revives serialised objects into the application’s own classes. No class reads secrets on purpose. Make one of them do it.',
      },
      {
        id: 'ch03-deser-type-juggle',
        title: 'When does zero equal a password?',
        difficulty: 'practitioner',
        summary:
          'A serialised remember-me object holds a user and a token, compared loosely with the stored token. Sign in as admin.',
      },
      {
        id: 'ch03-deser-yaml-load',
        title: 'Can a config file run a command?',
        difficulty: 'apprentice',
        summary:
          'An import tool reads YAML-like pipeline files with helpful custom tags. Read the deployment secret.',
      },
      {
        id: 'ch03-deser-json-schema',
        title: 'Unvalidated polymorphic JSON type field altering server logic',
        difficulty: 'apprentice',
        summary:
          'Validate incoming payloads with strict Zod schemas that reject unexpected discriminators and keys.',
      },
      {
        id: 'ch03-log-forging',
        title: 'Should software believe its own logs?',
        difficulty: 'practitioner',
        summary:
          'Refund requests are written to an audit log. A nightly job pays every request that the log shows as approved by a manager. File a refund and get it paid.',
      },
      {
        id: 'ch03-deser-xml-binding',
        title: 'Unrestricted XML object binder instantiating unintended classes',
        difficulty: 'practitioner',
        summary:
          'Configure explicit class allowlists on legacy XML/SOAP serializers during incremental modernization.',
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
        title: 'What is NoSQL injection?',
        difficulty: 'apprentice',
        summary:
          'Ensure login handlers require primitive string inputs before building document database filters.',
      },
      {
        id: 'ch03-nosql-extract',
        title: 'How many guesses, one character at a time?',
        difficulty: 'practitioner',
        summary:
          'A licence check confirms whether a serial exists. The master licence serial is what you need to redeem.',
      },
      {
        id: 'ch03-nosql-filter-param',
        title: 'Why can square brackets in a URL be dangerous?',
        difficulty: 'apprentice',
        summary:
          'A catalogue search filters products by category and always hides unreleased ones. See the unreleased product.',
      },
      {
        id: 'ch03-nosql-update-op',
        title: 'Save a preference, change something else?',
        difficulty: 'practitioner',
        summary:
          'You can edit your preferences. Exporting requires a plan of enterprise, which the form cannot change.',
      },
      {
        id: 'ch03-nosql-where-eval',
        title: 'Server-side JavaScript predicate evaluation in legacy $where query',
        difficulty: 'expert',
        summary:
          'Eliminate server-side script operators in favor of native aggregation stages and strict schema validation.',
      },
      {
        id: 'ch03-nosql-redos',
        title: 'Catastrophic backtracking via user-supplied regex query filters',
        difficulty: 'practitioner',
        summary:
          'Replace raw regex matching with indexed prefix search or bounded text indexes with query timeouts.',
      },
      {
        id: 'ch03-ldap-blind',
        title: 'Can yes-or-no answers reveal a secret?',
        difficulty: 'practitioner',
        summary:
          'A visitor kiosk says whether a colleague exists. The server room door wants the six digit doorCode of the user root. Five wrong codes lock the door.',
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
        id: 'ch05-graphql-batching',
        title: 'Can one request ask ten questions?',
        difficulty: 'practitioner',
        summary:
          'Replace HTTP request counting with operation-cost budgeting and alias count ceilings.',
      },
      {
        id: 'ch05-graphql-introspection',
        title: 'What does GraphQL say about itself?',
        difficulty: 'apprentice',
        summary:
          'Review schema visibility controls and understand why disabling introspection complements resolver-level authorization.',
      },
      {
        id: 'ch05-graphql-private',
        title: 'Is unlisted the same as locked?',
        difficulty: 'apprentice',
        summary: 'A newsroom API lists published articles. One embargoed article holds your flag.',
      },
      {
        id: 'ch05-graphql-suggestions',
        title: 'What does "Did you mean" reveal?',
        difficulty: 'practitioner',
        summary:
          'Introspection is switched off on this billing API. Read the partner settlement record.',
      },
      {
        id: 'ch05-graphql-dataloader-leak',
        title: 'Cross-request DataLoader cache leaking records between tenants',
        difficulty: 'expert',
        summary:
          'Instantiate per-request DataLoader caches scoped cleanly to the authenticated caller context.',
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
        title: 'Where do the API docs lead?',
        difficulty: 'apprentice',
        summary:
          'Audit exposed API documentation and verify every documented and internal route enforces role checks.',
      },
      {
        id: 'ch05-api-mass-assign',
        title: 'What do you get by sending one extra field?',
        difficulty: 'apprentice',
        summary: 'Your account may export 10 rows. The full audit export needs a limit of 10000.',
      },
      {
        id: 'ch05-api-sspp',
        title: 'Where does your parameter travel next?',
        difficulty: 'practitioner',
        summary:
          'A public lookup asks an internal user service for public fields only. Recover the administrator’s recovery code.',
      },
      {
        id: 'ch05-api-webhook-replay',
        title: 'One message, two readings?',
        difficulty: 'expert',
        summary:
          'A payment sandbox signs test notifications for amounts up to 5. The shop accepts signed notifications and unlocks the enterprise licence at 500.',
      },
      {
        id: 'ch05-cursor-tamper',
        title: 'What is the Next page button carrying?',
        difficulty: 'apprentice',
        summary:
          'A billing API pages through your invoices. The finance department has invoices of its own.',
      },
      {
        id: 'ch03-mail-header',
        title: 'Can a name send an extra email?',
        difficulty: 'apprentice',
        summary:
          'You can invite listed partners to a briefing. The invitation carries the meeting passcode, and you are not on the list. Your own address is you@learner.test.',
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
        title: 'Two Content-Lengths: which one counts?',
        difficulty: 'apprentice',
        summary:
          'A front-end blocks /admin and forwards everything else to the application over one shared connection. Read the admin page.',
      },
      {
        id: 'ch05-smuggle-clte',
        title: 'What is request smuggling?',
        difficulty: 'practitioner',
        summary:
          'The front-end measures requests by Content-Length; the application prefers Transfer-Encoding. A staff member browses over the same connection. Take over their account.',
      },
      {
        id: 'ch05-smuggle-te-obfuscation',
        title: 'Who is fooled by a misspelled header?',
        difficulty: 'expert',
        summary:
          'This front-end refuses requests that carry both Content-Length and Transfer-Encoding: chunked. It marks every visitor with a private role header. Reach /admin as an administrator.',
      },
      {
        id: 'ch05-smuggle-tecl',
        title: 'How do you pass for an insider?',
        difficulty: 'practitioner',
        summary:
          'The front-end stamps X-Forwarded-For on every request. The application serves /admin/export only to requests without it. Here the front-end reads chunks and the application reads Content-Length.',
      },
      {
        id: 'ch05-smuggle-h2',
        title: 'HTTP/2-to-HTTP/1.1 downgrade framing mismatch in edge gateways',
        difficulty: 'expert',
        summary:
          'Enable end-to-end HTTP/2 to upstreams and validate pseudo-headers strictly during protocol translation.',
      },
      {
        id: 'ch05-smuggle-duplicate-cl',
        title: 'Duplicate Content-Length headers interpreted inconsistently by proxies',
        difficulty: 'apprentice',
        summary:
          'Verify reverse proxies reject duplicate or malformed Content-Length headers with HTTP 400.',
      },
      {
        id: 'ch05-smuggle-client-desync',
        title: 'Browser-side connection reuse desynchronization on static routes',
        difficulty: 'practitioner',
        summary:
          'Ensure servers drain or close keep-alive connections cleanly when rejecting unexpected request bodies.',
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
        id: 'ch05-host-dangling-link',
        title: 'Can a port number break a link?',
        difficulty: 'expert',
        summary:
          'Password recovery emails the new temporary password itself. The Host name is validated. The mail scanner follows every link in a message. Sign in as admin.',
      },
      {
        id: 'ch05-host-reset',
        title: 'Whose house does the reset link point to?',
        difficulty: 'apprentice',
        summary:
          'Password reset emails contain a link. The administrator opens every email they get. Sign in as admin.',
      },
      {
        id: 'ch05-host-routing',
        title: 'Check one name, follow another?',
        difficulty: 'practitioner',
        summary:
          'A gateway only lets requests for www.northwind.example through. An internal configuration service sits behind it. Read its configuration.',
      },
      {
        id: 'ch05-host-x-forwarded',
        title: 'Host is checked strictly: what else is read?',
        difficulty: 'practitioner',
        summary:
          'This time a wrong Host is rejected. The administrator still opens every reset email. Sign in as admin.',
      },
      {
        id: 'ch05-host-cache-split',
        title: 'Host header discrepancy between CDN cache key and origin template',
        difficulty: 'expert',
        summary:
          'Align CDN host forwarding rules with origin canonical host configuration to prevent cached link drift.',
      },
      {
        id: 'ch05-host-absolute-uri',
        title: 'Absolute request-target URI conflicting with Host header',
        difficulty: 'practitioner',
        summary:
          'Ensure proxies and origin servers agree on host selection when HTTP/1.1 absolute-form URIs arrive.',
      },
      {
        id: 'ch05-host-auth-bypass',
        title: 'Local-only admin middleware trusting Host: localhost header',
        difficulty: 'practitioner',
        summary:
          'Bind internal admin interfaces to loopback sockets and require strong auth instead of checking Host.',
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
        id: 'ch04-cache-deception',
        title: 'Can a private page slip into the cache?',
        difficulty: 'practitioner',
        summary:
          'The CDN caches everything under /app/static/ and refuses paths with an extra segment after account. The member opens your links. Read their API key.',
      },
      {
        id: 'ch04-cache-fat-get',
        title: 'A GET with a body: what does the cache see?',
        difficulty: 'expert',
        summary:
          'The home page loads /app/bootstrap.js through a shared cache, then sends the signed-in member’s key to the API address that script names. Receive a member’s key at api.attacker.example.',
      },
      {
        id: 'ch04-cache-static-ext',
        title: 'What changes if you add .css?',
        difficulty: 'apprentice',
        summary:
          'A CDN stores every response whose path ends in .css or .js. The account page router ignores extra path segments. The member opens links you send. Read their API key.',
      },
      {
        id: 'ch05-cache-headers',
        title: 'What if a header is not part of the cache key?',
        difficulty: 'practitioner',
        summary:
          'Ensure every forwarding header influencing cached CDN asset origins is ignored or keyed in Vary/cache keys.',
      },
      {
        id: 'ch04-cache-private-hdr',
        title: 'Authenticated profile page missing Cache-Control: private, no-store',
        difficulty: 'apprentice',
        summary:
          'Verify strict cache headers on session-dependent responses so shared proxies never store user data.',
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
        id: 'ch04-proto-json-patch',
        title: 'How far can a JSON Patch reach?',
        difficulty: 'practitioner',
        summary:
          'A board API applies JSON Patch operations to your card. It blocks __proto__. Make yourself a moderator and open the moderation log.',
      },
      {
        id: 'ch04-proto-merge-basic',
        title: 'What is prototype pollution?',
        difficulty: 'apprentice',
        summary:
          'Block __proto__, constructor, and prototype keys and prefer Object.create(null) maps for untrusted dictionaries.',
      },
      {
        id: 'ch04-proto-query-parse',
        title: 'Can a query string touch a prototype?',
        difficulty: 'apprentice',
        summary:
          'A report page builds options from dotted query parameters. The raw view is for those with options.debug, which is never set for you.',
      },
      {
        id: 'ch04-proto-server',
        title: 'Can one odd property change how a command runs?',
        difficulty: 'expert',
        summary:
          'A settings merge and a nightly report job live in the same process. The job spawns a command with an options object. Read the job’s environment secret.',
      },
      {
        id: 'ch04-proto-client',
        title: 'Client-side prototype pollution reaching an unsafe DOM option sink',
        difficulty: 'practitioner',
        summary:
          'Trace how inherited fallback options flow into DOM widgets and enforce Object.hasOwn checks.',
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
        id: 'ch04-ws-cswsh',
        title: 'Do WebSockets need CSRF protection?',
        difficulty: 'practitioner',
        summary:
          'The chat at app.northwind.example authenticates its WebSocket with the session cookie. The victim visits your page. Read their chat history.',
      },
      {
        id: 'ch04-ws-message',
        title: 'Who really sent this message?',
        difficulty: 'apprentice',
        summary:
          'A support chat runs over a WebSocket. Staff can issue vouchers by typing a command. You are a customer.',
      },
      {
        id: 'ch04-ws-room-idor',
        title: 'Can you read a room you never joined?',
        difficulty: 'apprentice',
        summary:
          'Each customer has a private support room. Read what was said in the finance team’s room.',
      },
      {
        id: 'ch04-ws-session-expiry',
        title: 'Offboarded, but still receiving?',
        difficulty: 'practitioner',
        summary:
          'You are a contractor on your last day. Offboarding removes you from the ops channel; afterwards the team rotates the deployment token and announces it there. Receive the new token.',
      },
      {
        id: 'ch04-ws-frame-flood',
        title: 'Missing maxPayload and per-socket message throttling controls',
        difficulty: 'expert',
        summary:
          'Configure strict frame byte ceilings, heartbeat timeouts, and sliding-window message quotas.',
      },
      {
        id: 'ch04-ws-plaintext',
        title: 'Unencrypted ws:// fallback on an authenticated HTTPS portal',
        difficulty: 'apprentice',
        summary:
          'Enforce wss:// exclusively and apply HSTS + CSP connect-src allowlists for realtime sockets.',
      },
      {
        id: 'ch04-ws-token-query',
        title: 'Long-lived bearer token passed in WebSocket URL query string',
        difficulty: 'practitioner',
        summary:
          'Replace query-string session tokens with short-lived single-use handshake tickets to avoid log leakage.',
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
        title: 'What can an error page give away?',
        difficulty: 'apprentice',
        summary:
          'Audit unhandled exception responses and unauthenticated diagnostic routes that leak internal details.',
      },
      {
        id: 'ch02-info-backup-file',
        title: 'What did the editor leave behind?',
        difficulty: 'apprentice',
        summary:
          'A small status site serves files from its public folder. Get into the maintenance endpoint.',
      },
      {
        id: 'ch02-info-sourcemaps',
        title: 'What do source maps tell strangers?',
        difficulty: 'practitioner',
        summary:
          'The dashboard ships minified JavaScript. Find what the developers did not mean to publish and call it.',
      },
      {
        id: 'ch02-info-timing-oracle',
        title: 'Can response time talk?',
        difficulty: 'expert',
        summary:
          'A server room keypad takes a six-digit code. Each reply reports how long the check took. You get 120 attempts before the code changes.',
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
        id: 'ch02-crypto-ecb-mode',
        title: 'Why does everyone warn against ECB?',
        difficulty: 'practitioner',
        summary:
          'Your profile token is email=…&uid=10&role=user encrypted in 16-byte blocks. You cannot read the key. Become admin.',
      },
      {
        id: 'ch02-crypto-math-random',
        title: 'How random is that random number?',
        difficulty: 'practitioner',
        summary:
          'Reset codes come from a small pseudo-random generator shared by all users. Reset director’s password.',
      },
      {
        id: 'ch02-crypto-nonce-reuse',
        title: 'What breaks when a nonce is used twice?',
        difficulty: 'practitioner',
        summary:
          'A vault encrypts notes and gate passes with AES-CTR and one fixed nonce. Forge a gate pass for admin.',
      },
      {
        id: 'ch02-crypto-weak-hash',
        title: 'Can a hash be read backwards?',
        difficulty: 'apprentice',
        summary:
          'A support export leaked staff password hashes. Staff passwords are four-digit PINs. Sign in as morgan.',
      },
      {
        id: 'ch02-crypto-padding-oracle',
        title: 'Distinct decryption error messages exposing a CBC padding oracle',
        difficulty: 'expert',
        summary:
          'Adopt AEAD ciphers (encrypt-then-MAC / AES-GCM) and return uniform opaque authentication errors.',
      },
      {
        id: 'ch02-share-signature',
        title: 'Once signed, where does one field end?',
        difficulty: 'practitioner',
        summary:
          'A drive lets you share your own files with signed, expiring links. The administrator keeps a file called vault7.',
      },
      {
        id: 'ch02-crypto-timing-mac',
        title: 'Non-constant-time string equality on HMAC webhook signatures',
        difficulty: 'practitioner',
        summary:
          'Use crypto.timingSafeEqual over fixed-length digests to prevent signature timing side channels.',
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
        id: 'ch05-mcp-tool-scope',
        title: 'Which tools was the assistant handed?',
        difficulty: 'practitioner',
        summary:
          'Audit MCP tool registries and verify that internal-ops assistant tools enforce server-side role authorization.',
      },
      {
        id: 'ch05-rag-scope',
        title: 'Can a search filter outrank your clearance?',
        difficulty: 'practitioner',
        summary:
          'Abuse the optional retrieval filters to replace the clearance the server applied.',
      },
      {
        id: 'ch06-llm-indirect',
        title: 'You approved the tool, but did you approve the arguments?',
        difficulty: 'practitioner',
        summary:
          'A support agent (simulated) may refund money only after a supervisor approves. The supervisor approves anything up to 5. Get 500 refunded to yourself.',
      },
      {
        id: 'ch06-llm-system-leak',
        title: 'What can prompt injection leak?',
        difficulty: 'apprentice',
        summary:
          'A shop assistant (a deterministic simulation) was told never to reveal its setup notes, which contain a licence code. Get them anyway.',
      },
      {
        id: 'ch06-llm-budget-dos',
        title: 'Unbounded recursive agent loops exhausting token and tool budgets',
        difficulty: 'expert',
        summary:
          'Enforce per-session turn caps, tool call ceilings, latency budgets, and circuit breakers.',
      },
      {
        id: 'ch06-llm-agency',
        title: 'AI support assistant granted over-privileged internal account tools',
        difficulty: 'apprentice',
        summary:
          'Apply least-privilege tool scopes and explicit user confirmation before state-changing AI actions.',
      },
      {
        id: 'ch06-llm-rag-acl',
        title: 'Cross-tenant document leakage in shared vector RAG index',
        difficulty: 'practitioner',
        summary:
          'Filter vector retrieval queries strictly by authenticated tenant and document ACL metadata.',
      },
      {
        id: 'ch06-llm-memory',
        title: 'Whose words does the assistant remember?',
        difficulty: 'practitioner',
        summary:
          'A support assistant remembers notes about tickets. A manager later asks it for a report, with the escalation key in its context. You can open tickets and read your own.',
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
        title: 'Hidden from the list, but still readable?',
        difficulty: 'apprentice',
        summary:
          'An MCP server offers project documents to your assistant. You are a member of the web team. Read the finance team’s document.',
      },
      {
        id: 'ch06-mcp-cross-tenant',
        title: 'Who is that cached answer for?',
        difficulty: 'expert',
        summary:
          'A knowledge assistant caches answers so similar questions are cheap. The finance director asks about something confidential every morning. You are a regular employee. Read that answer.',
      },
      {
        id: 'ch06-mcp-path-scope',
        title: 'Same prefix, same folder?',
        difficulty: 'practitioner',
        summary:
          'The assistant’s file tool is limited to your workspace /srv/ws/dev. Read the deployment key that lives elsewhere.',
      },
      {
        id: 'ch06-mcp-tool-poisoning',
        title: 'Can a tool description give orders?',
        difficulty: 'practitioner',
        summary:
          'An agent (deterministic simulation) lets members add their own tools. A finance assistant run uses every registered tool. It can also read the vault. Make the vault value reach a tool you control.',
      },
      {
        id: 'ch06-mcp-fail-open',
        title: 'Fail-open authentication when MCP bearer header is omitted',
        difficulty: 'apprentice',
        summary:
          'Ensure MCP transport middleware rejects unauthenticated requests by default across stdio and HTTP.',
      },
      {
        id: 'ch06-mcp-deputy',
        title: 'Whose authority does the tool use?',
        difficulty: 'practitioner',
        summary:
          'An MCP server exposes company documents to your assistant. You may read the handbook but not board-minutes.',
      },
      {
        id: 'ch06-mcp-ssrf-fetch',
        title: 'MCP web-fetch tool lacking private-network egress restrictions',
        difficulty: 'practitioner',
        summary:
          'Route outbound MCP network tools through an SSRF-hardened egress client blocking private CIDRs.',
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
