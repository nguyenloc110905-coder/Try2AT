import type { AcademyTopicContent } from '../academy-types';

export const SERVER_SIDE_TOPICS: AcademyTopicContent[] = [
  {
    slug: 'sql-injection',
    title: 'SQL injection',
    category: 'Server-Side Vulnerabilities',
    estimatedReadMinutes: 9,
    cweIds: ['CWE-89', 'CWE-564'],
    owaspRef: 'OWASP A03 · WSTG-INPV-05',
    summary:
      'Learn how mixing untrusted strings with SQL grammar breaks query intent, and how prepared statements, typed ORM builders, and identifier allowlists eliminate the defect permanently.',
    keyTakeaways: [
      'SQL injection is a data-versus-code boundary failure, not a missing blocklist problem.',
      'Parameterized queries compile the SQL execution plan before binding user values as strict literals.',
      'Dynamic identifiers such as ORDER BY columns or table names cannot be bound as values and must be mapped through an explicit allowlist.',
    ],
    sections: [
      {
        id: 'root-cause',
        heading: 'Why string interpolation breaks query boundaries',
        bodyParagraphs: [
          'Relational database engines parse SQL statements into an abstract syntax tree before executing them. When an application builds a query by concatenating request parameters directly into the SQL string, the parser can no longer distinguish application-authored clauses from user-supplied data.',
          'Even in non-verbose endpoints where database errors are suppressed, subtle differences in HTTP status codes, row counts, or response latency can leak information across tables if the query structure itself is mutable.',
        ],
        callout: {
          variant: 'warning',
          title: 'Blocklists and regex filters fail reliably',
          text: 'Stripping keywords or quotes leaves encoding edge cases, numeric contexts, and ORM raw clauses vulnerable. Always separate query structure from data binding at the driver level.',
        },
      },
      {
        id: 'parameterized-binding',
        heading: 'Enforcing separation with prepared statements',
        bodyParagraphs: [
          'Prepared statements send the SQL template to the database driver with typed placeholders. The database compiles the execution plan exclusively from the static template and treats bound parameters strictly as scalar values.',
          'When using an ORM or query builder, verify that every filter uses bound helpers rather than raw string interpolation methods. Pay particular attention to legacy search endpoints, reporting queries, and bulk filters.',
        ],
      },
      {
        id: 'dynamic-identifiers',
        heading: 'Handling dynamic sort keys and least privilege',
        bodyParagraphs: [
          'Bind parameters only represent data literals, not column names, table names, or sort directions. To support user-selected sorting safely, map incoming keys against a static TypeScript dictionary that resolves to hardcoded column expressions.',
          'Combine parameterized queries with least-privilege database credentials so the application role only holds SELECT, INSERT, or UPDATE permissions on its required schema and cannot invoke administrative database functions.',
        ],
        callout: {
          variant: 'defense',
          title: 'Defense in depth for data access',
          text: 'Pair prepared statements with strict schema validation, read-only database roles for search endpoints, and centralized query wrappers monitored in code review.',
        },
      },
    ],
    diagramType: 'query-binding',
    diagramCaption:
      'Prepared statements freeze the SQL syntax tree before untrusted input is bound as typed data.',
    codeDiff: {
      language: 'typescript',
      title: 'Product catalog lookup with dynamic sort column',
      vulnerableLabel: 'Anti-pattern: String-interpolated SQL',
      secureLabel: 'Secure: Bound parameters + sort allowlist',
      vulnerableCode: `export function listProducts(db: Database, category: string, sort: string) {
  const sql =
    "SELECT id, name, price FROM products " +
    "WHERE category = '" + category + "' " +
    "ORDER BY " + sort;
  return db.prepare(sql).all();
}`,
      secureCode: `const SORT_COLUMNS: Record<string, string> = {
  newest: 'created_at DESC',
  price_asc: 'price ASC',
  price_desc: 'price DESC',
};

export function listProducts(db: Database, category: string, sort: string) {
  const orderClause = SORT_COLUMNS[sort] ?? SORT_COLUMNS.newest;
  const stmt = db.prepare(
    \`SELECT id, name, price FROM products WHERE category = ? ORDER BY \${orderClause}\`,
  );
  return stmt.all(category);
}`,
      explanation:
        'The category filter is bound via a positional placeholder (?) so the SQL parser treats it strictly as data, while the dynamic ORDER BY clause is resolved exclusively from a hardcoded allowlist map.',
    },
    quiz: [
      {
        id: 'sqli-q1',
        question:
          'Why do parameterized queries prevent SQL injection even when user input contains quotes or SQL keywords?',
        options: [
          'The driver strips SQL keywords before sending the string to the database.',
          'The SQL structure is parsed and compiled separately from bound parameter values.',
          'Prepared statements encrypt the query text in transit over TLS.',
          'Databases automatically reject strings longer than 64 characters in prepared mode.',
        ],
        correctIndex: 1,
        explanation:
          'Prepared statements establish a strict boundary between SQL grammar and data values so bound parameters are never interpreted as syntax.',
      },
      {
        id: 'sqli-q2',
        question:
          'An API endpoint accepts a ?sortBy= query parameter to choose the ORDER BY column. What is the safest implementation?',
        options: [
          'Bind the column name using a ? placeholder in the ORDER BY clause.',
          'Remove spaces and semicolons from sortBy with a regex before interpolating.',
          'Look up sortBy in a hardcoded allowlist dictionary mapping keys to fixed column names.',
          'Escape single quotes in sortBy before concatenating it into the SQL string.',
        ],
        correctIndex: 2,
        explanation:
          'SQL placeholders cannot bind identifiers such as column names. Mapping user keys through a strict static allowlist ensures only approved columns reach the query.',
      },
      {
        id: 'sqli-q3',
        question:
          'Which code-review signal most strongly indicates a hidden SQL injection risk in an ORM-based codebase?',
        options: [
          'Using TypeScript interfaces for query return types.',
          'Passing template literals into raw query helpers such as db.raw() or sequelize.literal().',
          'Enabling connection pooling on the database client.',
          'Paginating results with integer LIMIT and OFFSET values.',
        ],
        correctIndex: 1,
        explanation:
          'Raw escape hatches bypass the ORM parameterization layer and reintroduce string interpolation risks.',
      },
    ],
    defenseChecklist: [
      'Every database query uses parameterized placeholders or typed ORM filter expressions.',
      'Dynamic identifiers (ORDER BY, GROUP BY, table names) are mapped via static allowlists.',
      'Raw SQL helper usage is banned by lint rules unless explicitly reviewed and parameterized.',
      'Application database roles follow least privilege with no administrative or filesystem rights.',
      'Database error traces are logged internally and never returned verbatim to HTTP clients.',
    ],
  },
  {
    slug: 'nosql-injection',
    title: 'NoSQL injection',
    category: 'Server-Side Vulnerabilities',
    estimatedReadMinutes: 7,
    cweIds: ['CWE-943', 'CWE-20'],
    owaspRef: 'OWASP A03 · WSTG-INPV-05',
    summary:
      'Understand how document-store query objects interpret nested operator keys from JSON bodies, and how strict runtime schema validation enforces primitive types.',
    keyTakeaways: [
      'Document databases accept structured objects where keys beginning with special prefixes act as query operators.',
      'Passing req.body fields directly into findOne() or find() allows callers to supply objects instead of strings.',
      'Strict schema validation (such as Zod) that rejects non-primitive types prevents operator injection completely.',
    ],
    sections: [
      {
        id: 'operator-confusion',
        heading: 'How JSON objects become query operators',
        bodyParagraphs: [
          'Unlike relational SQL strings, document databases such as MongoDB represent filters as structured objects. In Express or Node.js services that parse JSON and extended query strings automatically, a request field expected to be a string can arrive as a nested object or array.',
          'When a handler forwards that untrusted object directly into a collection filter, query operators embedded as keys alter comparison semantics, potentially matching unintended documents or bypassing lookup constraints.',
        ],
        callout: {
          variant: 'warning',
          title: 'TypeScript compile-time types do not validate runtime JSON',
          text: 'Annotating a request body as { email: string } is erased at runtime. Without a runtime validator, an HTTP client can still send a nested JSON object.',
        },
      },
      {
        id: 'schema-enforcement',
        heading: 'Enforcing strict primitive schemas at the edge',
        bodyParagraphs: [
          'Validate every incoming request payload with a runtime schema library such as Zod or AJV before passing values to the data access layer. Explicitly assert primitive types (z.string(), z.number().int()) and strip unknown keys.',
          'Disable server-side JavaScript evaluation features in document databases unless strictly required, and prefer explicit equality operators or typed query wrappers.',
        ],
      },
      {
        id: 'safe-search',
        heading: 'Securing regex and text search filters',
        bodyParagraphs: [
          'If an endpoint supports substring search, escape regular expression metacharacters or use dedicated full-text indexes rather than forwarding raw user strings into pattern matchers.',
          'Enforce query timeouts and indexed lookups so complex patterns cannot degrade database availability.',
        ],
        callout: {
          variant: 'defense',
          title: 'Coerce and validate before querying',
          text: 'Reject unexpected types with HTTP 400 rather than silently coercing objects to strings, making malformed requests visible in telemetry.',
        },
      },
    ],
    diagramType: 'query-binding',
    diagramCaption:
      'Runtime schema validation guarantees only primitive values reach document-store filter predicates.',
    codeDiff: {
      language: 'typescript',
      title: 'Document store account lookup with Zod validation',
      vulnerableLabel: 'Anti-pattern: Unvalidated JSON passed into filter',
      secureLabel: 'Secure: Runtime primitive schema + explicit projection',
      vulnerableCode: `app.post('/api/login', async (req, res) => {
  const { username, passwordHash } = req.body;
  const user = await db.collection('users').findOne({
    username,
    passwordHash,
  });
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  return res.json({ ok: true, id: user._id });
});`,
      secureCode: `const LoginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(8).max(128),
});

app.post('/api/login', async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const user = await db.collection('users').findOne(
    { username: { $eq: parsed.data.username } },
    { projection: { _id: 1, passwordHash: 1 } },
  );
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  return res.json({ ok: true, id: user._id });
});`,
      explanation:
        'Zod guarantees username is a bounded string at runtime, $eq explicitly enforces literal equality, and password verification happens via a constant-time password hashing library outside the database query.',
    },
    quiz: [
      {
        id: 'nosql-q1',
        question:
          'Why can TypeScript interfaces alone fail to stop NoSQL operator injection in a JSON API?',
        options: [
          'TypeScript does not support MongoDB drivers.',
          'TypeScript types are erased at compile time and do not validate runtime JSON payloads.',
          'JSON.parse always converts strings into arrays.',
          'NoSQL databases ignore HTTPS headers.',
        ],
        correctIndex: 1,
        explanation:
          'Runtime validation is mandatory because external HTTP callers can send arbitrary JSON types regardless of TypeScript annotations.',
      },
      {
        id: 'nosql-q2',
        question:
          'Which defense best prevents query operator injection when building document filters?',
        options: [
          'Validating fields with a strict runtime schema (e.g., Zod) and wrapping values with explicit literal equality.',
          'Encoding JSON responses with Base64.',
          'Switching HTTP POST endpoints to HTTP PUT.',
          'Using console.log on req.body before querying.',
        ],
        correctIndex: 0,
        explanation:
          'Runtime schema validation rejects non-primitive objects at the boundary before they can be interpreted as database operators.',
      },
    ],
    defenseChecklist: [
      'All request body and query parameters pass through a strict runtime schema validator.',
      'Query filters never spread raw req.body or req.query objects directly.',
      'Server-side JavaScript evaluation operators are disabled in database configuration.',
      'Password comparison uses cryptographic hashing (Argon2/bcrypt/scrypt) outside the query filter.',
      'Regex search inputs are escaped and capped in length with query execution timeouts.',
    ],
  },
  {
    slug: 'os-command-injection',
    title: 'OS command injection',
    category: 'Server-Side Vulnerabilities',
    estimatedReadMinutes: 8,
    cweIds: ['CWE-78', 'CWE-88'],
    owaspRef: 'OWASP A03 · WSTG-INPV-12',
    summary:
      'Prevent untrusted input from reaching operating system shells by replacing shell invocations with native language libraries or argument-array process APIs.',
    keyTakeaways: [
      'Invoking a shell interpreter (/bin/sh or cmd.exe) lets command separators and expansion tokens alter execution.',
      'Prefer native language SDKs and standard library APIs over spawning external OS binaries.',
      'When an external binary is unavoidable, use execFile/spawn with shell: false, an argument array, and strict allowlist validation.',
    ],
    sections: [
      {
        id: 'shell-interpreter-risk',
        heading: 'Why shell invocation creates a critical trust boundary',
        bodyParagraphs: [
          'Operating system shells are full scripting interpreters designed to chain commands, redirect streams, and expand environment variables. Whenever an application formats a command string and passes it to a shell API such as child_process.exec, untrusted input shares the same grammar as shell control syntax.',
          'Even when stdout is hidden from the HTTP response, unintended command execution can modify local state, read secrets from environment variables, or initiate outbound network connections.',
        ],
        callout: {
          variant: 'warning',
          title: 'Avoid shell: true in process launchers',
          text: 'Setting shell: true on spawn or execFile reintroduces shell parsing and defeats the safety of passing an argument array.',
        },
      },
      {
        id: 'native-first',
        heading: 'Replacing external utilities with native libraries',
        bodyParagraphs: [
          'Most tasks historically performed by shelling out—such as DNS lookups, archive extraction, image resizing, or file checksums—have mature native libraries in Node.js, Python, and Go. Native APIs eliminate process-spawning overhead and completely remove shell parsing.',
          'If a specialized binary must be executed (such as a media transcoder or PDF processor), invoke its absolute binary path with execFileSync or spawn using an explicit argv array and shell: false.',
        ],
      },
      {
        id: 'argument-hardening',
        heading: 'Guarding against argument injection and privilege exposure',
        bodyParagraphs: [
          'Even without a shell, passing user input that begins with a hyphen can be parsed by the target binary as an unintended flag (CWE-88). Use strict character allowlists and the standard "--" end-of-options delimiter before positional filenames or hostnames.',
          'Run worker processes with minimal OS privileges, scrubbed environment variables, and strict execution timeouts.',
        ],
        callout: {
          variant: 'defense',
          title: 'Strict allowlist + end-of-options marker',
          text: 'Validate format tightly (e.g., RFC hostname regex) and insert "--" before untrusted positional arguments.',
        },
      },
    ],
    diagramType: 'query-binding',
    diagramCaption:
      'Bypassing the OS shell with execFile(bin, argv, { shell: false }) isolates user inputs as inert positional arguments.',
    codeDiff: {
      language: 'typescript',
      title: 'Diagnostics hostname check without shell interpretation',
      vulnerableLabel: 'Anti-pattern: Concatenated shell string',
      secureLabel: 'Secure: Native DNS API or execFile with strict validation',
      vulnerableCode: `export function lookupHost(shell: ShellRunner, host: string, cb: (out: string) => void) {
  shell.exec(\`nslookup \${host}\`, (_err, stdout) => {
    cb(stdout);
  });
}`,
      secureCode: `const HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export async function lookupHost(dnsResolver: DnsResolver, host: string): Promise<string[]> {
  if (!HOSTNAME_RE.test(host) || host.length > 253) {
    throw new Error('Invalid hostname format');
  }
  return dnsResolver.resolve4(host);
}`,
      explanation:
        'Using Node.js native dns.resolve4 completely eliminates OS process spawning and shell parsing, while the hostname allowlist prevents malformed lookups.',
    },
    quiz: [
      {
        id: 'cmdi-q1',
        question:
          'When spawning an unavoidable external binary in Node.js, which combination prevents shell interpretation?',
        options: [
          'child_process.exec with single quotes around user input',
          'child_process.execFile with an argument array and { shell: false }',
          'child_process.spawn with { shell: true } and trimmed whitespace',
          'Passing the command through encodeURIComponent before calling exec',
        ],
        correctIndex: 1,
        explanation:
          'execFile with an argument array and shell: false invokes the OS execve syscall directly without starting a shell interpreter.',
      },
      {
        id: 'cmdi-q2',
        question:
          'Why should developers add "--" before untrusted positional arguments when calling CLI tools via execFile?',
        options: [
          'It speeds up process startup time.',
          'It prevents values starting with a dash from being interpreted as CLI option flags.',
          'It encrypts standard output.',
          'It automatically creates missing directories.',
        ],
        correctIndex: 1,
        explanation:
          'Even without a shell, untrusted values beginning with "-" can trigger dangerous command-line flags (argument injection, CWE-88).',
      },
    ],
    defenseChecklist: [
      'Native language libraries are used instead of shelling out wherever feasible.',
      'No child_process.exec, os.system, or shell: true calls accept user-influenced data.',
      'Any unavoidable binary invocation uses fixed paths, argv arrays, timeouts, and "--" delimiters.',
      'All arguments pass strict positive allowlist validation (character class and length bounds).',
      'Worker processes run as non-root users with scrubbed environment variables.',
    ],
  },
  {
    slug: 'ssti',
    title: 'Server-side template injection (SSTI)',
    category: 'Server-Side Vulnerabilities',
    estimatedReadMinutes: 8,
    cweIds: ['CWE-1336', 'CWE-94'],
    owaspRef: 'WSTG-INPV-18 · CWE-1336',
    summary:
      'Keep user-controlled text strictly in template data contexts rather than compiling untrusted strings as template source code.',
    keyTakeaways: [
      'SSTI occurs when untrusted input is concatenated into a template string before compilation rather than passed as a context variable.',
      'Logic-less template engines (such as Mustache) drastically shrink the expression evaluation surface.',
      'Never rely on template sandboxes alone as a security boundary against untrusted template authors.',
    ],
    sections: [
      {
        id: 'template-vs-data',
        heading: 'Template source versus template context',
        bodyParagraphs: [
          'Server-side template engines merge static layout definitions with dynamic runtime data. The engine expects the template definition itself to be developer-authored trusted code, while user values are passed through a data context object and escaped automatically.',
          'When an application allows users to customize emails, invoices, or greetings by interpolating user text directly into the template string prior to rendering, the template engine evaluates user-supplied expressions with server privileges.',
        ],
        callout: {
          variant: 'warning',
          title: 'Template sandboxes are brittle boundaries',
          text: 'General-purpose engines often expose object prototypes, helper methods, or runtime globals that can be traversed unexpectedly. Treat full template compilation as equivalent to code execution.',
        },
      },
      {
        id: 'safe-customization',
        heading: 'Safe patterns for user-customizable templates',
        bodyParagraphs: [
          'If your product genuinely needs user-editable notifications or reports, use a logic-less placeholder syntax (such as Mustache or simple allowlisted {{variable}} string substitution) that supports only flat key lookups without expression evaluation.',
          'Keep the template context minimal: pass only the specific strings needed for rendering rather than entire database models, request objects, or environment helpers.',
        ],
      },
      {
        id: 'auto-escaping',
        heading: 'Maintaining output encoding across formats',
        bodyParagraphs: [
          'Ensure contextual auto-escaping remains enabled when rendering HTML templates so fixing SSTI does not inadvertently introduce cross-site scripting.',
          'Separate template authoring features into static UI builders (drag-and-drop JSON blocks) rendered by fixed server components.',
        ],
        callout: {
          variant: 'defense',
          title: 'Static templates + typed view models',
          text: 'Compile templates exclusively from static repository files and pass sanitized, minimal DTO objects as data.',
        },
      },
    ],
    diagramType: 'query-binding',
    diagramCaption:
      'Passing user text exclusively as a bound data variable prevents the template compiler from evaluating expressions.',
    codeDiff: {
      language: 'typescript',
      title: 'Greeting banner rendering in a server template engine',
      vulnerableLabel: 'Anti-pattern: User input concatenated into template source',
      secureLabel: 'Secure: Static template with bound context variable',
      vulnerableCode: `export function renderBanner(engine: TemplateEngine, displayName: string) {
  const source = \`<section><h1>Welcome back, \${displayName}!</h1></section>\`;
  return engine.renderString(source, {});
}`,
      secureCode: `const BANNER_TEMPLATE = '<section><h1>Welcome back, {{ name }}!</h1></section>';

export function renderBanner(engine: TemplateEngine, displayName: string) {
  return engine.renderString(BANNER_TEMPLATE, {
    name: displayName.slice(0, 80),
  });
}`,
      explanation:
        'Keeping the template source constant and supplying displayName inside the context object guarantees the engine treats it purely as escaped data, never as executable template syntax.',
    },
    quiz: [
      {
        id: 'ssti-q1',
        question: 'What is the fundamental cause of Server-Side Template Injection (SSTI)?',
        options: [
          'Serving static CSS files from a CDN.',
          'Concatenating untrusted user input into the template source before compilation.',
          'Enabling HTML auto-escaping in a template engine.',
          'Caching compiled templates in memory.',
        ],
        correctIndex: 1,
        explanation:
          'SSTI happens when untrusted input becomes part of the template grammar rather than being supplied as a data parameter.',
      },
      {
        id: 'ssti-q2',
        question:
          'A SaaS app lets tenants customize invoice email text with dynamic customer fields. Which design is safest?',
        options: [
          'Compile tenant strings directly in a full-featured template engine with a custom keyword blocklist.',
          'Use a logic-less placeholder engine (or strict token map) supporting only flat allowlisted field names.',
          'Evaluate tenant strings in a server-side script engine with a 500ms timeout.',
          'Strip curly braces only on the client side before POSTing.',
        ],
        correctIndex: 1,
        explanation:
          'Logic-less placeholder substitution eliminates arbitrary expression evaluation while still supporting clean dynamic fields.',
      },
    ],
    defenseChecklist: [
      'Template strings are always static developer-authored files or constants.',
      'User input is passed strictly via template context variables with auto-escaping enabled.',
      'User-customizable messaging uses logic-less placeholders or structured JSON blocks.',
      'Template contexts expose minimal DTO fields and never full app or process objects.',
      'Dynamic renderString calls are flagged in static analysis and peer code reviews.',
    ],
  },
  {
    slug: 'xxe',
    title: 'XML external entity (XXE)',
    category: 'Server-Side Vulnerabilities',
    estimatedReadMinutes: 7,
    cweIds: ['CWE-611', 'CWE-776'],
    owaspRef: 'WSTG-INPV-07 · CWE-611',
    summary:
      'Harden XML, SVG, DOCX, and SAML parsers by disabling DTD processing and external entity resolution across all parser instances.',
    keyTakeaways: [
      'XML Document Type Definitions (DTDs) can declare external entities that instruct legacy parsers to read local files or make network requests.',
      'XML parsers exist in unexpected places, including SVG uploads, office documents (DOCX/XLSX), SOAP endpoints, and SAML assertions.',
      'Disabling DTDs and external entity expansion globally at parser initialization prevents XXE and entity expansion DoS.',
    ],
    sections: [
      {
        id: 'xml-entity-model',
        heading: 'How XML parsers resolve external entities',
        bodyParagraphs: [
          'The XML specification historically included Document Type Definitions (DTDs) and external entities to reuse schema fragments across files. When a parser allows external entity resolution on untrusted documents, an XML payload can reference local filesystem URIs or internal HTTP endpoints.',
          'Even if parsed XML values are not reflected directly in responses, external parameter entities can still trigger server-side requests or exhaust memory through recursive entity expansion.',
        ],
        callout: {
          variant: 'info',
          title: 'Hidden XML attack surfaces',
          text: 'Remember that SVG images, RSS/Atom feeds, Maven/configuration files, and zipped OpenXML spreadsheets all invoke XML parsers under the hood.',
        },
      },
      {
        id: 'parser-hardening',
        heading: 'Disabling DTDs and XInclude by default',
        bodyParagraphs: [
          'The primary defense is configuring every XML parser to disallow DOCTYPE declarations completely. If a legacy protocol requires a DTD, explicitly disable external general entities, external parameter entities, external DTD loading, and XInclude processing.',
          'Prefer simpler, safer serialization formats such as JSON for new APIs, and keep XML libraries updated so secure-by-default parser flags are active.',
        ],
      },
      {
        id: 'validation-and-limits',
        heading: 'Bounding document size and nesting depth',
        bodyParagraphs: [
          'Apply strict payload byte limits, maximum element nesting depth, and attribute count limits before parsing untrusted XML.',
          'Wrap XML parsing behind a single audited utility module in your repository so individual feature teams never instantiate an unhardened parser with default flags.',
        ],
        callout: {
          variant: 'defense',
          title: 'Centralize safe XML parsing',
          text: 'Provide one shared parseXmlSafely() wrapper with DTDs disabled and enforce its use via ESLint or Semgrep.',
        },
      },
    ],
    diagramType: 'query-binding',
    diagramCaption:
      'Hardened XML parsers reject DOCTYPE declarations and external entity resolution before building the document tree.',
    codeDiff: {
      language: 'typescript',
      title: 'Hardening XML parser configuration',
      vulnerableLabel: 'Anti-pattern: External entities enabled in parser options',
      secureLabel: 'Secure: Entities disabled + explicit DOCTYPE rejection',
      vulnerableCode: `import { XMLParser } from 'fast-xml-parser';

export function parseInvoiceXml(xmlText: string) {
  const parser = new XMLParser({
    processEntities: true,
    allowBooleanAttributes: true,
  });
  return parser.parse(xmlText);
}`,
      secureCode: `import { XMLParser } from 'fast-xml-parser';

const SAFE_XML_PARSER = new XMLParser({
  processEntities: false,
  ignoreDeclaration: true,
  allowBooleanAttributes: false,
});

export function parseInvoiceXml(xmlText: string) {
  if (xmlText.length > 256_000 || /<!DOCTYPE\\b|<!ENTITY\\b/i.test(xmlText)) {
    throw new Error('XML DTD and entity declarations are not permitted');
  }
  return SAFE_XML_PARSER.parse(xmlText);
}`,
      explanation:
        'Disabling entity processing at the parser level and rejecting DOCTYPE/ENTITY declarations with a strict size cap prevents both external resource access and entity expansion exhaustion.',
    },
    quiz: [
      {
        id: 'xxe-q1',
        question:
          'Which configuration change is the most reliable defense against XML External Entity (XXE) vulnerabilities?',
        options: [
          'Requiring UTF-8 encoding on all XML uploads.',
          'Disabling DTDs and external entity resolution in the XML parser configuration.',
          'Stripping XML comments before parsing.',
          'Serving XML responses with Cache-Control: no-store.',
        ],
        correctIndex: 1,
        explanation:
          'Turning off DTDs and external entities stops the parser from fetching local files or remote URIs during document parsing.',
      },
      {
        id: 'xxe-q2',
        question:
          'Which seemingly non-XML feature frequently invokes an XML parser and should be audited for XXE?',
        options: [
          'Plain-text CSV export',
          'SVG image and DOCX/XLSX document processing',
          'PNG pixel resizing',
          'bcrypt password hashing',
        ],
        correctIndex: 1,
        explanation:
          'SVG files and OpenXML office archives (DOCX, XLSX, PPTX) are XML-based formats processed by XML parsers.',
      },
    ],
    defenseChecklist: [
      'JSON is preferred over XML for all new internal and external APIs.',
      'All XML parsers explicitly disable DTDs, external entities, and XInclude.',
      'File processors handling SVG, DOCX, XLSX, or SAML use audited hardened XML libraries.',
      'Document byte size and element depth limits are enforced prior to parsing.',
      'A centralized parser wrapper prevents ad-hoc unsafe parser instantiation.',
    ],
  },
  {
    slug: 'path-traversal',
    title: 'Path traversal',
    category: 'Server-Side Vulnerabilities',
    estimatedReadMinutes: 8,
    cweIds: ['CWE-22', 'CWE-23', 'CWE-59'],
    owaspRef: 'OWASP A01 · WSTG-ATHZ-01',
    summary:
      'Keep file access strictly confined inside an intended storage root using opaque identifiers, canonical path resolution, and symlink verification.',
    keyTakeaways: [
      'String-stripping filters fail against nested encodings, platform separators, and symlink escapes.',
      'Always resolve the canonical absolute path and verify it begins with the canonical base directory plus a path separator.',
      'Whenever possible, look up files by opaque database IDs rather than accepting client-supplied paths.',
    ],
    sections: [
      {
        id: 'path-confinement',
        heading: 'Why naive string sanitization fails',
        bodyParagraphs: [
          'Applications often serve product images, invoices, or exports by joining a base folder with a filename from a query or route parameter. Naive defenses that strip relative path sequences once can be bypassed by nested sequences, URL encoding, or mixed Windows/POSIX separators.',
          'Moreover, even a syntactically clean path prefix check can fail if the base directory prefix is not terminated with a directory separator (allowing sibling directory matches) or if symbolic links inside the directory point outside the root.',
        ],
        callout: {
          variant: 'warning',
          title: 'Prefix matching without trailing separator is flawed',
          text: 'Checking resolved.startsWith("/srv/uploads") wrongly permits "/srv/uploads-private/secret.txt". Always compare against base + path.sep.',
        },
      },
      {
        id: 'canonical-verification',
        heading: 'Canonical resolution and realpath checks',
        bodyParagraphs: [
          'Normalize and resolve both the storage root and target path using path.resolve(), and confirm the target starts with the normalized root plus path.sep. When reading existing files from local disk, call fs.realpath() on both paths to resolve symbolic links before opening the file.',
          'Combine canonical verification with strict filename validation (for example, allowing only safe basename characters with path.basename and rejecting null bytes).',
        ],
      },
      {
        id: 'opaque-object-keys',
        heading: 'Eliminating user-supplied paths with indirect references',
        bodyParagraphs: [
          'The strongest architectural fix is removing filesystem paths from HTTP requests entirely. Store file metadata in a database keyed by a random UUID, enforce authorization on the database row, and read the object from a dedicated object store (such as S3 or GCS) using server-generated keys.',
          'This completely eliminates OS path parsing quirks across operating systems.',
        ],
        callout: {
          variant: 'defense',
          title: 'Prefer opaque IDs over raw filenames',
          text: 'Map /api/files/:uuid to an authorized database record and fetch from isolated object storage.',
        },
      },
    ],
    diagramType: 'request-flow',
    diagramCaption:
      'Canonical path resolution and strict root-prefix enforcement confine file operations inside the intended directory.',
    codeDiff: {
      language: 'typescript',
      title: 'Serving static customer exports safely from a base directory',
      vulnerableLabel: 'Anti-pattern: Unverified path.join with user filename',
      secureLabel: 'Secure: Canonical resolve + separator boundary + realpath check',
      vulnerableCode: `const EXPORT_ROOT = '/var/app/exports';

export async function readExport(fsApi: FsApi, pathApi: PathApi, filename: string) {
  const fullPath = pathApi.join(EXPORT_ROOT, filename);
  return fsApi.readFile(fullPath);
}`,
      secureCode: `const EXPORT_ROOT = '/var/app/exports';
const SAFE_NAME_RE = /^[a-zA-Z0-9._-]{1,120}$/;

export async function readExport(fsApi: FsApi, pathApi: PathApi, filename: string) {
  if (!SAFE_NAME_RE.test(filename) || filename.includes('..')) {
    throw new Error('Invalid file identifier');
  }
  const realRoot = await fsApi.realpath(pathApi.resolve(EXPORT_ROOT));
  const candidate = pathApi.resolve(realRoot, pathApi.basename(filename));
  const realTarget = await fsApi.realpath(candidate);
  if (!realTarget.startsWith(realRoot + pathApi.sep)) {
    throw new Error('Access outside export root denied');
  }
  return fsApi.readFile(realTarget);
}`,
      explanation:
        'Validating the filename format, taking path.basename, resolving symlinks with fs.realpath, and checking startsWith(realRoot + path.sep) enforces airtight directory confinement.',
    },
    quiz: [
      {
        id: 'path-q1',
        question:
          'Why is resolvedPath.startsWith("/srv/data") unsafe compared to resolvedPath.startsWith("/srv/data" + path.sep)?',
        options: [
          'startsWith is case-insensitive in Node.js.',
          'Without the trailing separator, sibling directories like "/srv/data-backup/file" also pass the check.',
          'path.sep automatically decrypts filenames.',
          'It prevents reading subdirectories inside "/srv/data".',
        ],
        correctIndex: 1,
        explanation:
          'Appending path.sep ensures the resolved target is strictly inside the target directory rather than a sibling folder sharing the same prefix.',
      },
      {
        id: 'path-q2',
        question:
          'What architectural pattern eliminates filesystem path traversal risks most effectively?',
        options: [
          'Replacing ".." with an empty string once.',
          'Mapping opaque UUIDs in the database to server-generated object storage keys.',
          'Hiding the filename query parameter in an HTTP POST body.',
          'Checking the file extension on the frontend before submitting.',
        ],
        correctIndex: 1,
        explanation:
          'Opaque database IDs decouple external request parameters from filesystem paths completely.',
      },
    ],
    defenseChecklist: [
      'Files are addressed via opaque database IDs rather than raw client paths wherever possible.',
      'Canonical resolution verifies target.startsWith(root + path.sep).',
      'fs.realpath() is used to prevent symbolic link escapes when reading from local disk.',
      'Archive extraction (ZIP/TAR) checks every entry destination before writing to disk.',
      'Static file serving runs with read-only permissions scoped solely to the public asset directory.',
    ],
  },
  {
    slug: 'file-upload',
    title: 'File upload vulnerabilities',
    category: 'Server-Side Vulnerabilities',
    estimatedReadMinutes: 9,
    cweIds: ['CWE-434', 'CWE-436'],
    owaspRef: 'WSTG-BUSL-08 · CWE-434',
    summary:
      'Design defense-in-depth upload pipelines that verify binary content, re-encode media, randomize storage keys, and serve user content from isolated origins.',
    keyTakeaways: [
      'Never trust client-supplied Content-Type headers or original filenames.',
      'Validate file size, inspect magic bytes, and re-encode images to strip polyglot payloads and metadata.',
      'Store uploads outside web roots with random server-generated names and serve them from a separate sandboxed domain with nosniff.',
    ],
    sections: [
      {
        id: 'untrusted-upload-metadata',
        heading: 'Why Content-Type and extension checks are insufficient',
        bodyParagraphs: [
          'Multipart upload headers such as Content-Type and filename are supplied directly by the client browser and can be edited freely. Extension blocklists are equally fragile because web servers and proxies may map alternate extensions or double extensions to script handlers.',
          'Even magic-byte header checks can be passed by polyglot files that combine a valid image header with embedded script markup or executable sections.',
        ],
        callout: {
          variant: 'warning',
          title: 'Same-origin uploads threaten session security',
          text: 'Serving user-uploaded HTML, SVG, or scriptable files from your main application origin allows uploaded content to inherit your origin trust boundary.',
        },
      },
      {
        id: 'content-disarm',
        heading: 'Content verification, re-encoding, and safe naming',
        bodyParagraphs: [
          'Enforce strict size caps at the reverse proxy and application layer before buffering uploads. Use an allowlist of permitted file formats verified by binary signature inspection.',
          'For images, decode and re-encode through an image processing library (such as Sharp) into a safe raster format like WebP or PNG, stripping EXIF metadata and neutralizing embedded content. Always discard the user filename and generate a random UUID key.',
        ],
      },
      {
        id: 'isolated-serving',
        heading: 'Serving user uploads safely',
        bodyParagraphs: [
          'Store uploads in dedicated object storage (never inside executable application directories) and deliver them from a separate cookie-less user-content domain.',
          'Include X-Content-Type-Options: nosniff, a restrictive Content-Security-Policy (default-src "none"; sandbox), and Content-Disposition: attachment for downloadable documents.',
        ],
        callout: {
          variant: 'defense',
          title: 'Five-layer upload defense',
          text: 'Size cap + allowlist validation + media re-encoding + random storage key + isolated delivery domain with nosniff.',
        },
      },
    ],
    diagramType: 'request-flow',
    diagramCaption:
      'Uploads pass through size limits, binary inspection, re-encoding, and isolated cookie-less storage before delivery.',
    codeDiff: {
      language: 'typescript',
      title: 'Processing user avatar uploads securely',
      vulnerableLabel: 'Anti-pattern: Trusting MIME header and original filename',
      secureLabel: 'Secure: Magic-byte check + image re-encode + UUID storage key',
      vulnerableCode: `app.post('/api/avatar', upload.single('file'), async (req, res) => {
  if (!req.file || !req.file.mimetype.startsWith('image/')) {
    return res.status(400).json({ error: 'Only images allowed' });
  }
  const dest = path.join('public/uploads', req.file.originalname);
  await fs.writeFile(dest, req.file.buffer);
  return res.json({ url: \`/uploads/\${req.file.originalname}\` });
});`,
      secureCode: `const ALLOWED_EXT = new Set(['png', 'jpeg', 'webp']);

app.post('/api/avatar', upload.single('file'), async (req, res) => {
  if (!req.file || req.file.size > 2 * 1024 * 1024) {
    return res.status(400).json({ error: 'File missing or exceeds 2MB limit' });
  }
  const cleanBuffer = await transcodeToSafeWebp(req.file.buffer, ALLOWED_EXT);
  const objectKey = \`avatars/\${crypto.randomUUID()}.webp\`;
  await objectStore.put(objectKey, cleanBuffer, {
    contentType: 'image/webp',
    contentDisposition: 'inline',
    cacheControl: 'public, max-age=86400',
  });
  return res.json({ url: \`https://usercontent.example.com/\${objectKey}\` });
});`,
      explanation:
        'Transcoding verifies the binary image structure and removes hidden content, the UUID key eliminates path traversal and overwrites, and serving from a separate usercontent domain isolates browser origins.',
    },
    quiz: [
      {
        id: 'upload-q1',
        question:
          'Why should user-uploaded files be served from a separate domain (e.g., usercontent.example.com)?',
        options: [
          'Browsers refuse to load images from the main domain.',
          'It isolates uploaded content from the main application origin, cookies, and DOM.',
          'Separate domains automatically compress JPEG images.',
          'It eliminates the need for file size limits.',
        ],
        correctIndex: 1,
        explanation:
          'Origin isolation prevents maliciously crafted active content (like SVG or HTML) from accessing main-app cookies or authenticated APIs.',
      },
      {
        id: 'upload-q2',
        question:
          'What is the purpose of sending X-Content-Type-Options: nosniff when serving uploaded files?',
        options: [
          'It blocks uploads larger than 1MB.',
          'It instructs browsers not to guess or override the declared Content-Type with an executable MIME type.',
          'It encrypts the uploaded file on disk.',
          'It strips EXIF GPS coordinates from photos.',
        ],
        correctIndex: 1,
        explanation:
          'MIME sniffing can cause browsers to interpret a text or image file as HTML or JavaScript; nosniff disables that behavior.',
      },
    ],
    defenseChecklist: [
      'Strict upload byte limits are enforced at both reverse proxy and application middleware.',
      'Uploaded files are validated by binary signature and allowlist, never by client Content-Type alone.',
      'Images are decoded and re-encoded to strip metadata and embedded payloads.',
      'Files are stored with random server-generated keys outside executable application directories.',
      'Downloads are served from an isolated domain with X-Content-Type-Options: nosniff and sandbox CSP.',
    ],
  },
  {
    slug: 'insecure-deserialization',
    title: 'Insecure deserialization',
    category: 'Server-Side Vulnerabilities',
    estimatedReadMinutes: 8,
    cweIds: ['CWE-502', 'CWE-915'],
    owaspRef: 'OWASP A08 · CWE-502',
    summary:
      'Avoid native object-graph deserialization on untrusted inputs and protect structured state with data-only formats, cryptographic signatures, and strict schemas.',
    keyTakeaways: [
      'Native binary or polymorphic deserializers reconstruct arbitrary class instances and can invoke lifecycle hooks during parsing.',
      'Replace native serialization formats with pure data formats such as JSON validated by a strict schema.',
      'Never trust client-stored session or state blobs without server-side storage or authenticated encryption/MAC verification.',
    ],
    sections: [
      {
        id: 'object-graph-risk',
        heading: 'Why native deserialization crosses the code boundary',
        bodyParagraphs: [
          'Language-native serialization mechanisms (such as Java ObjectInputStream, Python pickle, PHP unserialize, or unsafe YAML loaders) encode both data and class metadata so full object graphs can be reconstructed automatically.',
          'When an application deserializes untrusted cookies, message queues, or API payloads with these mechanisms, attackers can alter object attributes or instantiate classes already present on the classpath whose lifecycle hooks trigger unintended side effects.',
        ],
        callout: {
          variant: 'warning',
          title: 'Signing is not enough if keys leak or algorithms downgrade',
          text: 'Even with HMAC integrity checks, migrating away from native object deserializers to plain JSON eliminates the entire gadget-chain attack class.',
        },
      },
      {
        id: 'data-only-formats',
        heading: 'Using data-only serialization and safe loaders',
        bodyParagraphs: [
          'Use plain, schema-validated JSON or Protocol Buffers for cross-boundary communication. These formats represent primitive values, arrays, and maps without instantiating executable classes.',
          'When parsing YAML configuration files, always use a safe schema loader (for example, yaml.safe_load in Python or the default safe schema in modern JS YAML libraries) that rejects custom language tags.',
        ],
      },
      {
        id: 'session-integrity',
        heading: 'Keeping authoritative state server-side',
        bodyParagraphs: [
          'Store user roles, entitlements, and shopping cart state in a server-side store keyed by an opaque cryptographically random session identifier rather than serializing mutable objects into client cookies.',
          'If stateless client tokens are required, sign them with verified cryptographic primitives (HMAC-SHA256 or asymmetric signatures) and validate every claim against a strict schema after verification.',
        ],
        callout: {
          variant: 'defense',
          title: 'Verify integrity before parsing',
          text: 'Always verify the cryptographic signature of a token before decoding or acting on any structured claims.',
        },
      },
    ],
    diagramType: 'request-flow',
    diagramCaption:
      'Data-only JSON parsing paired with cryptographic verification and schema checks replaces unsafe object-graph deserialization.',
    codeDiff: {
      language: 'typescript',
      title: 'Session cookie decoding with integrity verification and schema validation',
      vulnerableLabel: 'Anti-pattern: Unsigned Base64 session object trusted directly',
      secureLabel: 'Secure: HMAC-verified JSON payload with strict schema',
      vulnerableCode: `export function readSessionCookie(cookieVal: string) {
  const json = Buffer.from(cookieVal, 'base64url').toString('utf8');
  return JSON.parse(json) as { uid: string; role: string };
}`,
      secureCode: `const SessionSchema = z.object({
  uid: z.string().min(1),
  exp: z.number().int(),
});

export function readSessionCookie(cookieVal: string, secret: string) {
  const [payloadB64, sigB64] = cookieVal.split('.');
  if (!payloadB64 || !sigB64) return null;
  const expected = crypto.createHmac('sha256', secret).update(payloadB64).digest();
  const actual = Buffer.from(sigB64, 'base64url');
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
    return null;
  }
  const parsed = SessionSchema.safeParse(
    JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')),
  );
  if (!parsed.success || parsed.data.exp < Date.now()) return null;
  return parsed.data;
}`,
      explanation:
        'Verifying the HMAC-SHA256 tag in constant time before parsing ensures callers cannot forge fields, and checking expiration plus loading roles server-side prevents privilege tampering.',
    },
    quiz: [
      {
        id: 'deser-q1',
        question:
          'Why is JSON.parse generally safer than native language deserializers like Python pickle or Java ObjectInputStream?',
        options: [
          'JSON automatically encrypts data.',
          'JSON reconstructs only primitive data structures without instantiating arbitrary runtime classes.',
          'JSON payloads cannot be transmitted in HTTP cookies.',
          'JSON validates user authorization automatically.',
        ],
        correctIndex: 1,
        explanation:
          'Data-only formats like JSON do not encode arbitrary class types or invoke class constructors/destructors during parsing.',
      },
      {
        id: 'deser-q2',
        question: 'In what order must an application process a signed client-side session token?',
        options: [
          'Parse claims, look up the user, then verify the signature.',
          'Verify the cryptographic signature in constant time first, then parse and schema-validate the payload.',
          'Base64-decode the payload and check if the role field equals "student".',
          'Compress the payload before verifying the signature.',
        ],
        correctIndex: 1,
        explanation:
          'Verifying integrity before parsing protects downstream parsers and business logic from tampered payloads.',
      },
    ],
    defenseChecklist: [
      'Native binary deserializers are prohibited on all untrusted network, cookie, and queue inputs.',
      'YAML and XML parsers use safe data-only schemas with custom type tags disabled.',
      'Sensitive session state and roles are stored server-side or protected by authenticated MAC/AEAD.',
      'Signature verification runs in constant time before payload decoding.',
      'Decoded structures are validated against strict runtime schemas.',
    ],
  },
  {
    slug: 'ssrf',
    title: 'Server-side request forgery (SSRF)',
    category: 'Server-Side Vulnerabilities',
    estimatedReadMinutes: 9,
    cweIds: ['CWE-918'],
    owaspRef: 'OWASP A10 · API7',
    summary:
      'Prevent backend HTTP clients from reaching loopback services, private RFC1918 networks, and cloud metadata endpoints via strict allowlists and DNS-pinning egress controls.',
    keyTakeaways: [
      'SSRF occurs when user-controlled URLs direct server-side HTTP clients toward internal hosts unreachable from the public internet.',
      'String blocklists on hostnames are easily bypassed by alternate IP notations, DNS rebinding, and HTTP 3xx redirects.',
      'Enforce scheme and domain allowlists, resolve DNS once and validate resolved IPs against private ranges, disable redirects, and enforce network-layer egress rules.',
    ],
    sections: [
      {
        id: 'internal-trust-boundary',
        heading: 'Why backend HTTP clients hold elevated network trust',
        bodyParagraphs: [
          'Modern web services frequently fetch remote resources on behalf of users: webhook deliveries, URL previews, PDF generators, or inventory checks. Because these requests originate inside the private VPC or container network, the server can often reach internal admin APIs, Redis/database ports, and cloud instance metadata services.',
          'If a feature accepts an arbitrary URL without validating both the destination host and its resolved network address, callers can pivot across the perimeter firewall.',
        ],
        callout: {
          variant: 'warning',
          title: 'Redirects and DNS rebinding defeat naive URL checks',
          text: 'Validating the initial URL string is insufficient if the remote server responds with a 302 redirect to a private address or if a DNS record changes between check time and connection time.',
        },
      },
      {
        id: 'application-controls',
        heading: 'Allowlists, resolved IP verification, and redirect blocking',
        bodyParagraphs: [
          'Whenever the feature only communicates with known partners or internal microservices, replace full URL parameters with an opaque identifier mapped to a hardcoded base URL on the server.',
          'When outbound fetches to user-supplied public URLs are genuinely required (such as webhooks), permit only https:// on standard ports, resolve DNS via a custom lookup hook, reject loopback, link-local (169.254.0.0/16), private IPv4/IPv6 ranges, and disable automatic HTTP redirects (or re-validate every hop).',
        ],
      },
      {
        id: 'infrastructure-egress',
        heading: 'Network-layer egress isolation and IMDSv2',
        bodyParagraphs: [
          'Defense in depth requires network controls alongside application checks. Route user-triggered outbound fetches through a dedicated egress proxy isolated from private subnets and internal service discovery.',
          'On cloud hosts, enforce IMDSv2 (requiring session tokens) or disable instance metadata access for application containers that do not need it.',
        ],
        callout: {
          variant: 'defense',
          title: 'Combine app-layer IP pinning with VPC egress policies',
          text: 'An isolated outbound proxy plus firewall rules blocking RFC1918 and link-local destinations ensures a single code bug cannot expose internal services.',
        },
      },
    ],
    diagramType: 'request-flow',
    diagramCaption:
      'Outbound fetches pass through scheme/host allowlists, resolved-IP checks, and an isolated egress proxy before leaving the VPC.',
    codeDiff: {
      language: 'typescript',
      title: 'Hardening a webhook delivery HTTP client',
      vulnerableLabel: 'Anti-pattern: Unchecked server-side fetch on user URL',
      secureLabel: 'Secure: HTTPS-only + resolved IP check + redirect disabled',
      vulnerableCode: `export async function sendWebhook(targetUrl: string, payload: unknown) {
  const res = await fetch(targetUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.status;
}`,
      secureCode: `export async function sendWebhook(targetUrl: string, payload: unknown) {
  const url = new URL(targetUrl);
  if (url.protocol !== 'https:' || (url.port && url.port !== '443')) {
    throw new Error('Only HTTPS webhooks on port 443 are permitted');
  }
  const resolved = await dns.lookup(url.hostname, { all: true });
  if (resolved.length === 0 || resolved.some((r) => isPrivateOrLinkLocal(r.address))) {
    throw new Error('Destination resolves to a restricted network range');
  }
  const res = await fetchWithPinnedIp(url, resolved[0]!.address, {
    method: 'POST',
    redirect: 'error',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(5000),
  });
  return res.status;
}`,
      explanation:
        'Enforcing HTTPS-only, inspecting every resolved IP before connecting to the pinned IP, disabling redirects, and applying a tight timeout prevent internal network pivoting and DNS rebinding.',
    },
    quiz: [
      {
        id: 'ssrf-q1',
        question: 'Why is checking only url.hostname !== "localhost" insufficient to prevent SSRF?',
        options: [
          'HTTPS does not support hostnames.',
          'Callers can use public domains that resolve to private IPs, alternate IP formats, or 3xx redirects.',
          'Node.js URL parser strips hostnames automatically.',
          'Internal services only listen on IPv6.',
        ],
        correctIndex: 1,
        explanation:
          'Hostname string blocklists do not inspect the actual resolved IP address or subsequent redirect targets.',
      },
      {
        id: 'ssrf-q2',
        question:
          'What is the strongest defense when a feature only needs to fetch data from 3 known internal partner services?',
        options: [
          'Accept full URLs and filter out "127.0.0.1".',
          'Accept an enum service key (e.g., "eu-warehouse") mapped to a hardcoded server-side URL.',
          'Allow any URL as long as it uses HTTP POST.',
          'Follow up to 5 HTTP redirects.',
        ],
        correctIndex: 1,
        explanation:
          'Mapping a fixed enum identifier to hardcoded server-side URLs removes user control over the destination host completely.',
      },
    ],
    defenseChecklist: [
      'Fixed partner/internal endpoints are selected by enum key rather than client-supplied URLs.',
      'User-supplied webhook/preview URLs enforce HTTPS and standard ports only.',
      'Resolved IPv4 and IPv6 addresses are checked against loopback, private, and link-local ranges with IP pinning.',
      'Automatic HTTP redirects are disabled (or every hop is re-validated).',
      'Outbound fetches route through an isolated egress proxy with cloud metadata access blocked.',
    ],
  },
];
