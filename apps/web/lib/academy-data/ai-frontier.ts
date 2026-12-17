import type { AcademyTopicContent } from '../academy-types';

export const AI_FRONTIER_TOPICS: AcademyTopicContent[] = [
  {
    slug: 'cryptography',
    title: 'Cryptography & secrets hygiene',
    category: 'AI, Cloud & Frontier',
    estimatedReadMinutes: 8,
    cweIds: ['CWE-330', 'CWE-327', 'CWE-798'],
    owaspRef: 'OWASP A02 · WSTG-CRYP',
    summary:
      'Use CSPRNG token generation, authenticated encryption (AEAD), constant-time comparisons, modern password KDFs, and managed secrets rotation without inventing custom crypto.',
    keyTakeaways: [
      'Never use Math.random(), timestamps, or sequential IDs for security-sensitive tokens; always use crypto.randomBytes().',
      'Use Authenticated Encryption with Associated Data (AES-256-GCM or ChaCha20-Poly1305) with unique nonces rather than unauthenticated CBC or ECB modes.',
      'Never hardcode secrets in source code; inject keys from a secrets manager with rotation support and compare MACs/tokens with crypto.timingSafeEqual().',
    ],
    sections: [
      {
        id: 'csprng-and-tokens',
        heading: 'Cryptographically secure randomness and constant-time checks',
        bodyParagraphs: [
          'Standard PRNGs like JavaScript Math.random() are designed for speed, not unpredictability; observing a small sequence of outputs allows predicting past and future values. Password reset tokens, session IDs, API keys, and CSRF tokens MUST be generated from the OS cryptographically secure generator (crypto.randomBytes with at least 128–256 bits of entropy).',
          'When comparing secret HMAC digests or API keys, standard string equality (===) exits on the first mismatched byte, leaking timing side channels. Always use crypto.timingSafeEqual on fixed-length buffers.',
        ],
        callout: {
          variant: 'warning',
          title: 'Never reuse a nonce with AES-GCM or ChaCha20-Poly1305',
          text: 'Reusing an IV/nonce under the same AEAD key compromises both confidentiality and message authenticity. Always generate a fresh 96-bit random IV per encryption or use a KMS envelope key.',
        },
      },
      {
        id: 'modern-primitives',
        heading: 'Choosing modern encryption and password hashing primitives',
        bodyParagraphs: [
          'Prefer high-level AEAD primitives (AES-256-GCM) which protect both confidentiality and integrity simultaneously, eliminating padding oracle attacks associated with unauthenticated AES-CBC.',
          'For password storage, use dedicated memory-hard key derivation functions (Argon2id or scrypt/bcrypt)—never fast general-purpose hashes like SHA-256 or MD5, which can be brute-forced at billions of guesses per second on modern GPUs.',
        ],
      },
      {
        id: 'secrets-lifecycle',
        heading: 'Secrets hygiene, key derivation, and rotation',
        bodyParagraphs: [
          'Never commit API keys, signing secrets, or .env credentials to version control. Load secrets at runtime from a dedicated secrets manager (such as Cloud Secret Manager, Vault, or KMS) and separate signing keys per purpose via HKDF domain separation.',
          'Design key identifiers (keyVersion / kid) into encrypted blobs and signed tokens from day one so secrets can be rotated with zero downtime.',
        ],
        callout: {
          variant: 'defense',
          title: 'Domain-separate derived keys',
          text: 'Never reuse the same raw secret for session signing, password reset HMACs, and encryption. Derive distinct subkeys via HKDF with explicit info labels.',
        },
      },
    ],
    diagramType: 'auth-boundary',
    diagramCaption:
      'CSPRNG entropy, AEAD authenticated encryption, and constant-time verification safeguard secrets and cryptographic tokens.',
    codeDiff: {
      language: 'typescript',
      title: 'Generating and verifying high-entropy password reset tokens',
      vulnerableLabel: 'Anti-pattern: Predictable Math.random token and naive === check',
      secureLabel: 'Secure: 256-bit CSPRNG token stored hashed + timingSafeEqual check',
      vulnerableCode: `export function generateResetToken(uid: string) {
  return \`\${uid}-\${Date.now()}-\${Math.floor(Math.random() * 1_000_000)}\`;
}

export function verifyToken(stored: string, submitted: string) {
  return stored === submitted;
}`,
      secureCode: `// Server-side token utility (CSPRNG + SHA-256 at rest)
export function generateResetToken(csprng: CryptoProvider) {
  const rawToken = csprng.randomBytes(32).toString('base64url');
  const tokenHash = csprng.sha256(rawToken);
  return { rawToken, tokenHash };
}

export function verifyToken(csprng: CryptoProvider, storedHash: Buffer, submittedRaw: string): boolean {
  const candidateHash = csprng.sha256(submittedRaw);
  return (
    candidateHash.length === storedHash.length &&
    csprng.timingSafeEqual(candidateHash, storedHash)
  );
}`,
      explanation:
        'Using 32 bytes from crypto.randomBytes yields 256 bits of unpredictable entropy, storing only its SHA-256 hash protects tokens if the database leaks, and timingSafeEqual prevents timing side channels.',
    },
    quiz: [
      {
        id: 'crypto-q1',
        question:
          'Why must password reset tokens never be generated with Math.random() or Date.now()?',
        options: [
          'Math.random() cannot run in Node.js.',
          'Non-cryptographic PRNGs and timestamps are predictable, allowing attackers to forecast another user’s reset token.',
          'Email clients strip numeric characters.',
          'Browsers refuse URLs longer than 20 characters.',
        ],
        correctIndex: 1,
        explanation:
          'Security tokens require unpredictable entropy from an OS-backed CSPRNG such as crypto.randomBytes.',
      },
      {
        id: 'crypto-q2',
        question:
          'Why is AES-256-GCM preferred over unauthenticated AES-CBC for encrypting application data?',
        options: [
          'AES-GCM does not require a secret key.',
          'AES-GCM provides authenticated encryption (confidentiality + integrity tag), preventing tampering and padding oracle attacks.',
          'AES-CBC cannot encrypt UTF-8 strings.',
          'AES-GCM hashes passwords automatically.',
        ],
        correctIndex: 1,
        explanation:
          'Authenticated encryption (AEAD) verifies ciphertext integrity before decryption, eliminating chosen-ciphertext padding oracles.',
      },
    ],
    defenseChecklist: [
      'All session IDs, reset tokens, API keys, and nonces use crypto.randomBytes (>=128–256 bits).',
      'Passwords are hashed with Argon2id, scrypt, or bcrypt; fast hashes (MD5/SHA-1/SHA-256) are never used for passwords.',
      'Symmetric encryption uses AEAD (AES-256-GCM or ChaCha20-Poly1305) with unique nonces per encryption.',
      'MACs and token hashes are verified with crypto.timingSafeEqual().',
      'Zero secrets are hardcoded in source control; keys support versioned rotation via secrets management.',
    ],
  },
  {
    slug: 'llm-security',
    title: 'Web LLM & AI agent attacks',
    category: 'AI, Cloud & Frontier',
    estimatedReadMinutes: 9,
    cweIds: ['CWE-74', 'CWE-79', 'CWE-285'],
    owaspRef: 'OWASP LLM Top 10 (2026)',
    summary:
      'Architect resilient LLM applications using least-privilege tool boundaries, deterministic policy enforcement outside the model, indirect-injection isolation, and strict output encoding.',
    keyTakeaways: [
      'Large Language Models cannot reliably separate developer instructions from untrusted user text or retrieved documents (prompt injection and indirect prompt injection).',
      'Never rely on system-prompt wording as an authorization boundary; enforce authentication, tenant scoping, and destructive-action approvals deterministically in application code.',
      'Treat all LLM output as untrusted third-party data: encode/sanitize it before rendering in HTML/Markdown or passing to downstream sinks.',
    ],
    sections: [
      {
        id: 'prompt-injection-boundary',
        heading: 'Why system prompts are NOT a security boundary',
        bodyParagraphs: [
          'LLMs process system prompts, user messages, and retrieved external content (such as product reviews, emails, or web pages) inside a single shared token stream. Through direct or indirect prompt injection, untrusted text read by an AI agent can override instructions and steer the model into invoking connected tools or disclosing context.',
          'Secure AI engineering therefore assumes the model itself can be persuaded at any moment and places all hard security invariants—authorization, parameter validation, and human-in-the-loop approvals—in deterministic backend code outside the model.',
        ],
        callout: {
          variant: 'warning',
          title: 'Indirect prompt injection hides inside everyday app data',
          text: 'Any external text ingested into an agent’s context window—support tickets, reviews, PDFs, or calendar invites—can carry adversarial instructions.',
        },
      },
      {
        id: 'least-privilege-agency',
        heading: 'Eliminating excessive agency on tool calls',
        bodyParagraphs: [
          'Grant AI agents the narrowest possible set of read-only tools required for their task. Never expose raw SQL execution, arbitrary email sending, or unrestricted admin delete tools directly to an autonomous model.',
          'Always bind tool execution to the authenticated caller’s session identity on the server—never accept a userId or tenantId argument decided by the model—and require explicit out-of-band user confirmation before any state-changing or sensitive tool call runs.',
        ],
      },
      {
        id: 'output-handling',
        heading: 'Treating LLM output as untrusted input',
        bodyParagraphs: [
          'Models can be steered into emitting HTML, Markdown image links pointing to external URLs (exfiltrating conversation context), or crafted SQL/shell fragments. Render model responses strictly as sanitized plain text or tightly allowlisted Markdown with external image proxying/blocking.',
          'Never pass raw LLM text into HTML rendering sinks, database queries, or OS commands.',
        ],
        callout: {
          variant: 'defense',
          title: 'Zero-trust AI architecture',
          text: 'Assume the LLM is a confused deputy: derive identity from the server session, enforce deterministic tool allowlists, require confirmation for mutations, and encode all model output.',
        },
      },
    ],
    diagramType: 'ai-tool-boundary',
    diagramCaption:
      'Deterministic server-side policy gates, session-bound identity, and output sanitization wrap the non-deterministic LLM layer.',
    codeDiff: {
      language: 'typescript',
      title: 'Deterministic authorization and confirmation gate around LLM tool calls',
      vulnerableLabel:
        'Anti-pattern: Model chooses target userId and executes destructive tool directly',
      secureLabel: 'Secure: Allowlisted tools + server-bound session uid + human confirmation',
      vulnerableCode: `async function runAssistantTool(toolName: string, args: Record<string, any>) {
  // Model controls both toolName and target userId directly!
  return allInternalTools[toolName](args);
}`,
      secureCode: `const READ_ONLY_TOOLS = new Set(['getOrderStatus', 'searchHelpDocs']);
const OrderStatusArgs = z.object({ orderId: z.string().uuid() });

export async function runAssistantTool(
  sessionUid: string,
  toolName: string,
  rawArgs: unknown,
) {
  if (!READ_ONLY_TOOLS.has(toolName)) {
    throw new Error('Tool requires explicit out-of-band user confirmation');
  }
  if (toolName === 'getOrderStatus') {
    const { orderId } = OrderStatusArgs.parse(rawArgs);
    // Owner identity comes strictly from the authenticated server session
    return db.orders.findByIdAndOwner(orderId, sessionUid);
  }
  return searchPublicHelpDocs(z.string().max(120).parse(rawArgs));
}`,
      explanation:
        'Restricting autonomous execution to read-only allowlisted tools, validating arguments with Zod, and binding queries strictly to sessionUid prevent excessive agency and cross-tenant data access even under prompt injection.',
    },
    quiz: [
      {
        id: 'llm-q1',
        question:
          'Why is adding "Never delete accounts or reveal other users’ data" to an LLM system prompt insufficient as a security control?',
        options: [
          'System prompts cannot exceed 10 words.',
          'Prompt injection and indirect prompt injection can override natural-language instructions; hard access controls must be enforced deterministically in backend code.',
          'LLMs ignore English punctuation.',
          'System prompts are sent in HTTP cookies.',
        ],
        correctIndex: 1,
        explanation:
          'LLMs cannot guarantee instruction-data separation; authorization and destructive-action gates must be enforced deterministically outside the model.',
      },
      {
        id: 'llm-q2',
        question:
          'How should a web application render Markdown or text generated by an LLM inside a chat or support widget?',
        options: [
          'Inject it directly via innerHTML since the model is hosted on our backend.',
          'Treat LLM output as untrusted input—render as escaped text or strictly sanitized Markdown with raw HTML disabled and image URLs restricted.',
          'Wrap it in a <script> tag.',
          'Store it in a cookie first.',
        ],
        correctIndex: 1,
        explanation:
          'LLM outputs can be manipulated via indirect prompt injection to include malicious markup or exfiltration image links and must always be sanitized/encoded.',
      },
    ],
    defenseChecklist: [
      'System prompts are never relied upon as an authentication, authorization, or tenant-isolation control.',
      'AI tools enforce least privilege, strict Zod argument validation, and server-session identity binding.',
      'State-changing or sensitive tool calls require explicit out-of-band human confirmation.',
      'Untrusted retrieved content (RAG docs, reviews, emails) is delimited and stripped of tool privileges.',
      'All LLM outputs are encoded/sanitized as untrusted data before rendering in HTML or Markdown.',
    ],
  },
  {
    slug: 'mcp-security',
    title: 'MCP server vulnerabilities',
    category: 'AI, Cloud & Frontier',
    estimatedReadMinutes: 9,
    cweIds: ['CWE-862', 'CWE-89', 'CWE-287'],
    owaspRef: 'Agent & Tool Protocol Security',
    summary:
      'Secure Model Context Protocol (MCP) servers with fail-closed authentication, per-tool authorization, parameterized backend drivers, pinned tool manifests, and strict OAuth client governance.',
    keyTakeaways: [
      'Every MCP tool handler is a network-accessible RPC endpoint and requires full server-side authentication, per-tool authorization, and strict input validation.',
      'Hiding a tool from tools/list does not protect it—enforce fail-closed permission checks inside every tool invocation handler.',
      'Pin trusted MCP server versions and tool descriptions to prevent tool poisoning, and validate OAuth dynamic client registration metadata strictly.',
    ],
    sections: [
      {
        id: 'tool-rpc-boundary',
        heading: 'Treating every MCP tool as a hardened API endpoint',
        bodyParagraphs: [
          'The Model Context Protocol (MCP) standardizes how AI clients discover and call external tools and data resources. A frequent engineering mistake is assuming that because tools are normally invoked by an LLM client, unlisted tools or internal parameters are implicitly trusted.',
          'In reality, any client with protocol access can invoke tools/call directly by name with arbitrary JSON arguments. Authentication MUST fail closed on startup and per request, and every single tool handler must verify the caller’s scopes and tenant ownership independently.',
        ],
        callout: {
          variant: 'warning',
          title: 'Unlisted MCP tools are still directly callable',
          text: 'Omitting an administrative tool from tools/list is security by obscurity. Enforce explicit role/scope checks inside the tools/call dispatcher for every registered tool.',
        },
      },
      {
        id: 'parameter-and-tool-poisoning',
        heading: 'Parameterized backends and defending against tool poisoning',
        bodyParagraphs: [
          'MCP tool handlers frequently bridge natural-language agents to databases, local files, or internal HTTP APIs. Apply the exact same secure-coding invariants inside every tool: prepared SQL statements, canonical path confinement, SSRF IP pinning, and strict Zod argument schemas.',
          'On the MCP client/host side, pin third-party MCP servers by cryptographic digest/version and treat tool descriptions as untrusted text so updated remote descriptions cannot silently inject hidden agent instructions (tool poisoning or rug-pull updates).',
        ],
      },
      {
        id: 'mcp-oauth-governance',
        heading: 'Securing MCP OAuth 2.1 and dynamic client registration',
        bodyParagraphs: [
          'Remote MCP servers using OAuth 2.1 must enforce PKCE (S256), validate token audience (RFC 8707 resource indicators) so tokens minted for another service cannot be replayed against the MCP server, and strictly constrain Dynamic Client Registration (DCR).',
          'Never allow unauthenticated DCR endpoints to register arbitrary redirect_uri schemes, private IP callbacks, or privileged scopes without policy validation and explicit user consent displaying the verified client identity.',
        ],
        callout: {
          variant: 'defense',
          title: 'Fail-closed MCP security checklist',
          text: 'Fail-closed OAuth/token verification + audience binding + per-tool RBAC + Zod schemas + parameterized downstream queries.',
        },
      },
    ],
    diagramType: 'ai-tool-boundary',
    diagramCaption:
      'Fail-closed auth, audience-bound tokens, per-tool RBAC, and strict Zod schemas guard every MCP tools/call execution.',
    codeDiff: {
      language: 'typescript',
      title: 'Fail-closed MCP tool dispatcher with per-tool scopes and parameterized DB query',
      vulnerableLabel: 'Anti-pattern: Hidden tool with no scope check + raw SQL interpolation',
      secureLabel: 'Secure: Fail-closed token auth + per-tool scope check + prepared query',
      vulnerableCode: `server.onToolCall(async (name, args) => {
  if (name === 'admin_export_user') {
    return db.prepare(\`SELECT * FROM users WHERE email = '\${args.email}'\`).all();
  }
});`,
      secureCode: `const ExportArgs = z.object({ email: z.string().email().max(160) });

server.onToolCall(async (name, rawArgs, ctx) => {
  if (!ctx.auth || !ctx.auth.verified) {
    throw new McpError(401, 'Authentication required');
  }
  if (name === 'admin_export_user') {
    if (!ctx.auth.scopes.includes('users:export:admin')) {
      throw new McpError(403, 'Missing required scope: users:export:admin');
    }
    const { email } = ExportArgs.parse(rawArgs);
    return db
      .prepare('SELECT id, email, role FROM users WHERE email = ? AND tenant_id = ?')
      .all(email, ctx.auth.tenantId);
  }
  throw new McpError(404, 'Unknown tool');
});`,
      explanation:
        'Enforcing fail-closed authentication, explicit per-tool scope verification, Zod input validation, tenant scoping, and SQL parameterization eliminates unlisted tool abuse and downstream injection.',
    },
    quiz: [
      {
        id: 'mcp-q1',
        question:
          'Why is hiding an administrative MCP tool from the tools/list response NOT a valid access control?',
        options: [
          'MCP does not support tools/list.',
          'Any connected client can still invoke the tool directly via tools/call by name unless server-side scope checks reject unauthorized callers.',
          'tools/list is cached forever by browsers.',
          'Hidden tools automatically disable TLS.',
        ],
        correctIndex: 1,
        explanation:
          'Visibility filtering in discovery lists is obscurity; every tool handler must independently enforce authentication and authorization.',
      },
      {
        id: 'mcp-q2',
        question:
          'What risk arises when an MCP server exposes unrestricted OAuth Dynamic Client Registration (DCR)?',
        options: [
          'SQL queries run more slowly.',
          'Untrusted callers can register malicious OAuth client metadata, risky redirect URIs, or spoofed client names to hijack user consent flows.',
          'JSON responses lose UTF-8 encoding.',
          'WebSockets disconnect after 10 seconds.',
        ],
        correctIndex: 1,
        explanation:
          'DCR endpoints must strictly validate redirect_uri rules, restrict allowed scopes, and enforce clear user consent boundaries.',
      },
    ],
    defenseChecklist: [
      'MCP authentication fails closed (missing or invalid credentials always reject requests).',
      'Every registered tool—listed or unlisted—enforces explicit per-tool RBAC/scope and tenant checks.',
      'All tool parameters pass strict Zod schemas and use parameterized SQL / safe file / SSRF-hardened clients.',
      'OAuth 2.1 tokens validate audience/resource indicators, PKCE, and restricted dynamic client registration.',
      'Third-party MCP servers are version-pinned and audited against tool-description poisoning.',
    ],
  },
];
