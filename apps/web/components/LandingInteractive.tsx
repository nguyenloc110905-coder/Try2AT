'use client';

import Image from 'next/image';
import Link from 'next/link';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import styles from '../app/landing.module.css';

interface Scenario {
  id: 'idor' | 'graphql' | 'mcp';
  label: string;
  targetHost: string;
  normalRequest: string;
  probeRequest: string;
  probeHighlight: string;
  normalStatus: string;
  normalResponse: string;
  probeStatus: string;
  probeResponse: string;
  probeExposedHighlight: string;
  patchedStatus: string;
  patchedResponse: string;
  patchCode: string;
  baselineFinding: string;
  finding: string;
  patchedFinding: string;
}

const SCENARIOS: readonly Scenario[] = [
  {
    id: 'idor',
    label: 'Order access',
    targetHost: 'minimart.labs.try2at.local',
    normalRequest: `GET /orders/4624 HTTP/1.1
Host: minimart.labs.try2at.local
Cookie: lab_sess=alice_tenant_91f2`,
    probeRequest: `GET /orders/4625 HTTP/1.1
Host: minimart.labs.try2at.local
Cookie: lab_sess=alice_tenant_91f2`,
    probeHighlight: '4625',
    normalStatus: '200 OK · 14 ms',
    normalResponse: `{
  "orderId": 4624,
  "customer": "Alice Chen",
  "total": "$60.00",
  "note": "Leave at reception desk"
}`,
    probeStatus: '200 OK · 11 ms',
    probeResponse: `{
  "orderId": 4625,
  "customer": "Bob Martinez",
  "total": "$215.00",
  "note": "FLAG{demo_preview_order_token}"
}`,
    probeExposedHighlight: 'FLAG{demo_preview_order_token}',
    patchedStatus: '403 Forbidden · 6 ms',
    patchedResponse: `{
  "error": "Forbidden",
  "reason": "Order owner mismatch"
}`,
    patchCode: `const order = db.prepare(
  'SELECT * FROM orders WHERE id = ? AND user_id = ?'
).get(orderId, actor.id);
if (!order) return res.status(403).json({ error: 'Forbidden' });`,
    baselineFinding:
      'Alice fetches her own order 4624. The server returns 200 OK with her personal receipt.',
    finding:
      'The handler verified that order 4625 exists, without confirming ownership against Alice.',
    patchedFinding:
      'Scoping the SQL lookup by actor.id blocks cross-customer receipt reads at the data layer.',
  },
  {
    id: 'graphql',
    label: 'GraphQL schema',
    targetHost: 'tradehub.labs.try2at.local',
    normalRequest: `POST /api/graphql HTTP/1.1
Host: tradehub.labs.try2at.local
Content-Type: application/json

{"query": "{ catalogProducts { id name price } }"}`,
    probeRequest: `POST /api/graphql HTTP/1.1
Host: tradehub.labs.try2at.local
Content-Type: application/json

{"query": "{ internalAuditRecord { service verificationToken } }"}`,
    probeHighlight: 'internalAuditRecord',
    normalStatus: '200 OK · 18 ms',
    normalResponse: `{
  "data": {
    "catalogProducts": [
      { "id": 1, "name": "Barcode Scanner Pack", "price": 640 }
    ]
  }
}`,
    probeStatus: '200 OK · 12 ms',
    probeResponse: `{
  "data": {
    "internalAuditRecord": {
      "service": "tradehub-graphql",
      "verificationToken": "FLAG{demo_preview_gql_token}"
    }
  }
}`,
    probeExposedHighlight: 'FLAG{demo_preview_gql_token}',
    patchedStatus: '403 Forbidden · 7 ms',
    patchedResponse: `{
  "errors": [
    { "message": "Admin role required for internalAuditRecord" }
  ]
}`,
    patchCode: `if (field === 'internalAuditRecord' && actor.role !== 'admin') {
  return res.status(403).json({
    errors: [{ message: 'Admin role required' }]
  });
}`,
    baselineFinding:
      'Public storefront catalog query executes within standard guest schema permissions.',
    finding:
      'Schema introspection exposed an undocumented internal resolver lacking an admin role check.',
    patchedFinding:
      'Disabling production introspection and enforcing resolver-level RBAC closes the exposure.',
  },
  {
    id: 'mcp',
    label: 'MCP tools',
    targetHost: 'volttech.labs.try2at.local',
    normalRequest: `POST /api/mcp/invoke HTTP/1.1
Host: volttech.labs.try2at.local
Content-Type: application/json

{"tool": "lookup_order_status", "args": {"orderId": 104}}`,
    probeRequest: `POST /api/mcp/invoke HTTP/1.1
Host: volttech.labs.try2at.local
Content-Type: application/json

{"tool": "read_compliance_checkpoint", "args": {}}`,
    probeHighlight: 'read_compliance_checkpoint',
    normalStatus: '200 OK · 16 ms',
    normalResponse: `{
  "ok": true,
  "tool": "lookup_order_status",
  "result": { "orderId": 104, "status": "Dispatched" }
}`,
    probeStatus: '200 OK · 13 ms',
    probeResponse: `{
  "ok": true,
  "tool": "read_compliance_checkpoint",
  "scope": "internal-ops",
  "result": { "checkpoint": "FLAG{demo_preview_mcp_token}" }
}`,
    probeExposedHighlight: 'FLAG{demo_preview_mcp_token}',
    patchedStatus: '403 Forbidden · 5 ms',
    patchedResponse: `{
  "ok": false,
  "error": "Tool requires internal-ops role authorization"
}`,
    patchCode: `if (tool.scope === 'internal-ops' && actor.role !== 'admin') {
  return res.status(403).json({
    ok: false,
    error: 'Tool requires internal-ops role authorization'
  });
}`,
    baselineFinding: 'Standard customer session invokes the permitted order-status lookup tool.',
    finding:
      'The support assistant registry advertised an internal tool callable by standard customer sessions.',
    patchedFinding:
      'Separating customer tool manifests and checking caller roles on every invocation prevents misuse.',
  },
];

interface WorkflowStep {
  n: string;
  title: string;
  body: string;
  plateNote: string;
}

const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    n: '1',
    title: 'Inspect a live, isolated application',
    body: 'Launch a dedicated storefront, HR portal, GraphQL service, or AI assistant in one click. Every click in the target streams directly into your browser HTTP history.',
    plateNote:
      'Three isolated tenant chambers: every learner runs against a clean database and origin.',
  },
  {
    n: '2',
    title: 'Prove the broken trust boundary',
    body: 'Send any captured request into the built-in Repeater or Range Runner, manipulate parameters or headers, and verify the exact server flaw without installing local proxy tools.',
    plateNote:
      'Live SSE request capture connects browser interaction straight to raw HTTP inspection.',
  },
  {
    n: '3',
    title: 'Lock in the root-cause fix',
    body: 'Submit your cryptographic tenant flag to unlock the full engineering writeup, vulnerable versus fixed code diffs, and remediation checklist.',
    plateNote:
      'Dynamic HMAC verification proves mastery without ever storing static answers in any table.',
  },
];

interface CurriculumTrack {
  id: string;
  label: string;
  focus: string;
  items: readonly { title: string; summary: string; meta: string }[];
}

const TRACKS: readonly CurriculumTrack[] = [
  {
    id: 'appsec',
    label: 'AppSec Engineer',
    focus: 'Access & business logic flaws',
    items: [
      {
        title: 'Customer order IDOR & tenant ownership',
        summary:
          'Verify why checking record existence without checking ownership leaks sibling customer receipts.',
        meta: 'Apprentice · MiniMart',
      },
      {
        title: 'Hidden administrative console & role boundaries',
        summary:
          'Discover undocumented operational routes and audit missing server-side admin verification.',
        meta: 'Practitioner · VoltTech',
      },
      {
        title: 'Multi-step checkout & client price trust',
        summary:
          'Audit express checkout totals, wallet calculations, and skipped payment confirmation states.',
        meta: 'Apprentice to Practitioner',
      },
      {
        title: 'How far can a few small bugs take you?',
        summary:
          'Unguided three-stage assessment chaining recon, fulfillment inspection, and settlement verification.',
        meta: 'Expert · TradeHub B2B',
      },
    ],
  },
  {
    id: 'apis',
    label: 'API & GraphQL',
    focus: 'OpenAPI, GraphQL introspection & batching, CORS, cache',
    items: [
      {
        title: 'OpenAPI 3.1 route discovery',
        summary:
          'Explore exposed API specifications in an interactive Swagger console to uncover internal endpoints.',
        meta: 'Apprentice · TradeHub B2B',
      },
      {
        title: 'GraphQL schema introspection & alias batching',
        summary:
          'Inspect undocumented internal queries and test unthrottled aliased lookups against HTTP rate limits.',
        meta: 'Apprentice to Practitioner',
      },
      {
        title: 'Department & draft visibility scope filters',
        summary:
          'Test query filters across blog feeds and corporate HR directories for missing role checks.',
        meta: 'Apprentice · PulseBlog & HR',
      },
      {
        title: 'Credentialed CORS & unkeyed CDN cache headers',
        summary:
          'Audit reflected cross-origin policies and unkeyed proxy host headers in cached edge manifests.',
        meta: 'Practitioner · TradeHub & Linen',
      },
    ],
  },
  {
    id: 'ai-mcp',
    label: 'AI & MCP Defender',
    focus: 'MCP tool governance, RAG clearance, virtual routing',
    items: [
      {
        title: 'Unscoped MCP diagnostic tool registry',
        summary:
          'Inspect AI support assistant tool manifests and enforce per-tool authorization on every invocation.',
        meta: 'Practitioner · VoltTech AI',
      },
      {
        title: 'RAG document clearance filtering',
        summary:
          'Audit enterprise knowledge assistant retrieval endpoints that omit clearance checks on internal chunks.',
        meta: 'Expert · Meridian People',
      },
      {
        title: 'Virtual service routing & host allowlists',
        summary:
          'Trace partner feed previewers across an isolated virtual network to enforce private-mesh egress rules.',
        meta: 'Practitioner · PageTurn',
      },
      {
        title: 'Virtual storage path canonicalization',
        summary:
          'Inspect brochure download handlers for uncontained relative path segments inside isolated storage.',
        meta: 'Apprentice · PageTurn',
      },
    ],
  },
  {
    id: 'certification',
    label: 'Practical Certification',
    focus: 'TCWA / TCWP / TCAE isolated exam targets & QR PDF',
    items: [
      {
        title: 'TCWA Associate Practical Exam',
        summary:
          'Timed 45-minute assessment across 2 isolated exam-only targets with zero hints and automated grading.',
        meta: '2 Exam-Only Targets',
      },
      {
        title: 'TCWP Practitioner Practical Exam',
        summary:
          'Timed 90-minute multi-domain exam testing API, routing, and access control flaws on clean targets.',
        meta: '3 Exam-Only Targets',
      },
      {
        title: 'TCAE Expert Practical Exam',
        summary:
          'Full 120-minute four-stage assessment including AI/RAG and enterprise boundaries with randomized seeds.',
        meta: '4 Exam-Only Targets',
      },
      {
        title: 'Verifiable PDF & QR Credentials',
        summary:
          'Issued automatically upon passing with cryptographic digest, public verification URL, and revocation support.',
        meta: 'Public Verify + PDF',
      },
    ],
  },
];

function renderHighlighted(text: string, needle: string, markClassName = styles.wbMark) {
  if (!needle || !text.includes(needle)) return text;
  const idx = text.indexOf(needle);
  return (
    <>
      {text.slice(0, idx)}
      <mark className={markClassName}>{needle}</mark>
      {text.slice(idx + needle.length)}
    </>
  );
}

/** Smooth scroll-linked reveal with CSS scroll-timeline primary path and IO fallback. */
export function RevealBlock({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<'idle' | 'pending' | 'visible'>('idle');

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
      if (CSS.supports('animation-timeline', 'view()')) return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92) {
      setState('visible');
      return;
    }

    setState('pending');
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setState('visible');
          io.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -40px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const cls =
    state === 'pending'
      ? `${styles.revealBlock} ${styles.revealPending} ${className}`
      : `${styles.revealBlock} ${styles.revealVisible} ${className}`;

  return (
    <div ref={ref} className={cls}>
      {children}
    </div>
  );
}

export function LandingHeader() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`${styles.header} ${scrolled ? styles.headerScrolled : ''}`}>
      <div className={`${styles.wrap} ${styles.headerInner}`}>
        <div className={styles.brandWrap}>
          <Logo href="#" size={32} />
        </div>
        <nav className={styles.nav} aria-label="Primary">
          <a href="#workbench" className={styles.navLink}>
            Workbench
          </a>
          <a href="#workflow" className={styles.navLink}>
            Method
          </a>
          <a href="#curriculum" className={styles.navLink}>
            Curriculum
          </a>
          <a href="#scope" className={styles.navLink}>
            Scope
          </a>
        </nav>
        <div className={styles.headerActions}>
          <ThemeToggle />
          <Link href="/login" className={styles.navCta}>
            Sign in
          </Link>
        </div>
      </div>
    </header>
  );
}

export function LandingWorkbench() {
  const [scenarioId, setScenarioId] = useState<Scenario['id']>('idor');
  const [useProbe, setUseProbe] = useState(false);
  const [patchApplied, setPatchApplied] = useState(false);
  const [pulseId, setPulseId] = useState(1);
  const demoTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const cancelAutoDemo = useCallback(() => {
    for (const timer of demoTimersRef.current) {
      clearTimeout(timer);
    }
    demoTimersRef.current = [];
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const probeTimer = setTimeout(() => {
      setUseProbe(true);
      setPatchApplied(false);
      setPulseId((c) => c + 1);
    }, 1600);

    const patchTimer = setTimeout(() => {
      setUseProbe(true);
      setPatchApplied(true);
      setPulseId((c) => c + 1);
    }, 4200);

    demoTimersRef.current = [probeTimer, patchTimer];
    return () => {
      clearTimeout(probeTimer);
      clearTimeout(patchTimer);
      demoTimersRef.current = [];
    };
  }, []);

  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0]!;
  const requestText = useProbe ? scenario.probeRequest : scenario.normalRequest;

  const responseStatus = patchApplied
    ? scenario.patchedStatus
    : useProbe
      ? scenario.probeStatus
      : scenario.normalStatus;

  const responseText = patchApplied
    ? scenario.patchedResponse
    : useProbe
      ? scenario.probeResponse
      : scenario.normalResponse;

  const findingText = patchApplied
    ? scenario.patchedFinding
    : useProbe
      ? scenario.finding
      : scenario.baselineFinding;

  const isRewardState = useProbe && !patchApplied;

  const dividerPulseClass = patchApplied
    ? `${styles.wbDividerPulse} ${styles.wbDividerPulseSafe}`
    : isRewardState
      ? `${styles.wbDividerPulse} ${styles.wbDividerPulseReward}`
      : styles.wbDividerPulse;

  const sweepBarClass = patchApplied
    ? `${styles.wbSweepBar} ${styles.wbSweepBarSafe}`
    : isRewardState
      ? `${styles.wbSweepBar} ${styles.wbSweepBarReward}`
      : styles.wbSweepBar;

  const statusClass = patchApplied
    ? styles.wbStatusSafe
    : isRewardState
      ? styles.wbStatusReward
      : styles.wbStatusBaseline;

  const triggerPulse = () => setPulseId((c) => c + 1);

  return (
    <div id="workbench" className={styles.stageWrap}>
      <div
        className={styles.workbench}
        role="region"
        aria-label="Interactive HTTP workbench preview"
      >
        <div className={styles.wbToolbar}>
          <div className={styles.segmented} role="tablist" aria-label="Select lab scenario">
            {SCENARIOS.map((item) => {
              const active = item.id === scenario.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`${styles.segOption} ${active ? styles.segOptionActive : ''}`}
                  onPointerDown={cancelAutoDemo}
                  onClick={() => {
                    cancelAutoDemo();
                    setScenarioId(item.id);
                    setUseProbe(true);
                    setPatchApplied(false);
                    triggerPulse();
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className={styles.wbControls}>
            <div className={styles.segmented} role="group" aria-label="Request variant">
              <button
                type="button"
                aria-pressed={!useProbe}
                className={`${styles.segOption} ${!useProbe ? styles.segOptionActive : ''}`}
                onPointerDown={cancelAutoDemo}
                onClick={() => {
                  cancelAutoDemo();
                  setUseProbe(false);
                  setPatchApplied(false);
                  triggerPulse();
                }}
              >
                Baseline
              </button>
              <button
                type="button"
                aria-pressed={useProbe}
                className={`${styles.segOption} ${useProbe ? styles.segOptionActive : ''}`}
                onPointerDown={cancelAutoDemo}
                onClick={() => {
                  cancelAutoDemo();
                  setUseProbe(true);
                  triggerPulse();
                }}
              >
                Audit probe
              </button>
            </div>

            <label className={styles.toggleLabel}>
              <button
                type="button"
                role="switch"
                aria-checked={patchApplied}
                className={`${styles.toggleSwitch} ${patchApplied ? styles.toggleSwitchOn : ''}`}
                onPointerDown={cancelAutoDemo}
                onClick={() => {
                  cancelAutoDemo();
                  setPatchApplied((prev) => {
                    const next = !prev;
                    if (next) setUseProbe(true);
                    return next;
                  });
                  triggerPulse();
                }}
              >
                <span className={styles.toggleThumb} aria-hidden="true" />
              </button>
              <span>Apply server fix</span>
            </label>

            <button
              type="button"
              className={styles.wbSendBtn}
              onPointerDown={cancelAutoDemo}
              onClick={() => {
                cancelAutoDemo();
                triggerPulse();
              }}
            >
              Send request
            </button>
          </div>
        </div>

        <div className={styles.wbGrid}>
          <div className={styles.wbPane}>
            <div className={styles.wbPaneHead}>
              <span className={styles.wbPaneTitle}>HTTP Request</span>
              <span className={styles.wbDim}>{scenario.targetHost}</span>
            </div>
            <pre className={styles.wbCode}>
              <code>
                {useProbe
                  ? renderHighlighted(requestText, scenario.probeHighlight, styles.wbMark)
                  : requestText}
              </code>
            </pre>
          </div>

          <div className={styles.wbPane}>
            <span key={`divider-${pulseId}`} className={dividerPulseClass} aria-hidden="true" />
            <span key={`sweep-${pulseId}`} className={sweepBarClass} aria-hidden="true" />
            <div className={styles.wbPaneHead}>
              <span className={styles.wbPaneTitle}>
                {patchApplied ? 'Patched Response & Fix' : 'Live Response'}
              </span>
              <span key={`status-${pulseId}`} className={statusClass}>
                {responseStatus}
              </span>
            </div>
            <pre key={`body-${pulseId}`} className={`${styles.wbCode} ${styles.wbCodeAnimated}`}>
              <code>
                {patchApplied ? (
                  <>
                    {responseText}
                    {'\n\n'}
                    <span className={styles.wbPatchComment}>{'// Server-side remediation\n'}</span>
                    <span className={styles.wbPatchCode}>{scenario.patchCode}</span>
                  </>
                ) : useProbe ? (
                  renderHighlighted(
                    responseText,
                    scenario.probeExposedHighlight,
                    styles.wbMarkReward,
                  )
                ) : (
                  responseText
                )}
              </code>
            </pre>
          </div>
        </div>

        <div className={styles.wbFooter}>
          <span className={styles.wbFinding}>{findingText}</span>
          <Link href="/login" className={styles.wbFooterLink}>
            Launch full split-screen workspace →
          </Link>
        </div>
      </div>
    </div>
  );
}

export function InteractiveMethodSection({ brand }: { brand: string }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const currentStep = WORKFLOW_STEPS[activeIndex] ?? WORKFLOW_STEPS[0]!;

  return (
    <section id="workflow" className={styles.section} aria-labelledby="workflow-heading">
      <div className={styles.wrap}>
        <RevealBlock className={styles.asymmetric}>
          <div className={styles.stickyLead}>
            <h2 id="workflow-heading" className={styles.sectionHeading}>
              Security intuition is built by testing real code, not reading slides
            </h2>
            <p className={styles.bodyText}>
              {brand} pairs realistic multi-tenant web applications with an embedded HTTP workbench
              so you learn how trust boundaries fail and how to close them cleanly.
            </p>
            <figure className={styles.plateFigure}>
              <div className={styles.plateFrame}>
                <Image
                  src="/landing/lab-isolation.jpg"
                  alt="Three isolated smoked-obsidian glass chambers illustrating strict per-tenant lab isolation"
                  fill
                  sizes="(max-width: 920px) 100vw, 540px"
                  className={styles.plateImg}
                />
              </div>
              <figcaption className={styles.plateCaption}>{currentStep.plateNote}</figcaption>
            </figure>
          </div>

          <ol className={styles.stepList}>
            {WORKFLOW_STEPS.map((step, idx) => {
              const active = idx === activeIndex;
              return (
                <li
                  key={step.n}
                  className={`${styles.stepItem} ${active ? styles.stepItemActive : ''}`}
                >
                  <button
                    type="button"
                    className={styles.stepBtn}
                    aria-pressed={active}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onFocus={() => setActiveIndex(idx)}
                    onClick={() => setActiveIndex(idx)}
                  >
                    <span className={styles.stepNum} aria-hidden="true">
                      {step.n}
                    </span>
                    <span className={styles.stepContent}>
                      <span className={styles.stepTitle}>{step.title}</span>
                      <span className={styles.stepDesc}>{step.body}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </RevealBlock>
      </div>
    </section>
  );
}

export function CurriculumExplorer({ liveCount }: { liveCount: number }) {
  const [trackId, setTrackId] = useState<string>(TRACKS[0]!.id);
  const activeTrack = TRACKS.find((t) => t.id === trackId) ?? TRACKS[0]!;

  return (
    <section id="curriculum" className={styles.section} aria-labelledby="curriculum-heading">
      <div className={styles.wrap}>
        <RevealBlock>
          <div className={styles.curriculumHead}>
            <div>
              <h2 id="curriculum-heading" className={styles.sectionHeading}>
                From first HTTP request to practical certification
              </h2>
              <p className={styles.bodyText}>
                Practice across {liveCount} verified live labs, 31 structured OWASP and API study
                guides, and 6 isolated exam targets spanning storefront, HR, GraphQL, and AI/MCP
                architectures.
              </p>
            </div>

            <div className={styles.trackTabs} role="tablist" aria-label="Role-based security paths">
              {TRACKS.map((track) => {
                const active = track.id === activeTrack.id;
                return (
                  <button
                    key={track.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`${styles.trackTab} ${active ? styles.trackTabActive : ''}`}
                    onClick={() => setTrackId(track.id)}
                  >
                    {track.label}
                  </button>
                );
              })}
            </div>
          </div>

          <p className={styles.trackFocus}>{activeTrack.focus}</p>

          <ul className={styles.indexList}>
            {activeTrack.items.map((item, idx) => (
              <li
                key={`${activeTrack.id}-${item.title}`}
                className={styles.indexRow}
                style={{ animationDelay: `${idx * 45}ms` }}
              >
                <span className={styles.indexName}>{item.title}</span>
                <span className={styles.indexSummary}>{item.summary}</span>
                <span className={styles.indexMeta}>{item.meta}</span>
              </li>
            ))}
          </ul>
          <p className={styles.bodyText}>
            <Link href="/guides" className="link">
              Read the introductions to all 31 study guides
            </Link>
          </p>
        </RevealBlock>
      </div>
    </section>
  );
}
