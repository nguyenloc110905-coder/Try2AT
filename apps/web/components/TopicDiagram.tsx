'use client';

import type { DiagramType } from '../lib/academy-types';

interface TopicDiagramProps {
  diagramType: DiagramType;
  topicTitle: string;
  caption?: string;
}

interface DiagramSpec {
  badge: string;
  boundaryLabel: string;
  nodes: [
    { title: string; subtitle: string; tone: 'untrusted' | 'neutral' },
    { title: string; subtitle: string; tone: 'control' },
    { title: string; subtitle: string; tone: 'guard' },
    { title: string; subtitle: string; tone: 'protected' },
  ];
  riskNote: string;
  defenseNote: string;
}

const DIAGRAM_SPECS: Record<DiagramType, DiagramSpec> = {
  'query-binding': {
    badge: 'DATA vs CODE BOUNDARY',
    boundaryLabel: 'TRUST BOUNDARY · PARAMETER & SCHEMA GATE',
    nodes: [
      { title: 'Untrusted Input', subtitle: 'Query / JSON / Params', tone: 'untrusted' },
      { title: 'Schema Validator', subtitle: 'Type + Allowlist Check', tone: 'control' },
      { title: 'Driver Binder', subtitle: 'Compiled Plan + Bind', tone: 'guard' },
      { title: 'Execution Engine', subtitle: 'SQL / NoSQL / XML / OS', tone: 'protected' },
    ],
    riskNote: 'Anti-pattern: String concatenation merges untrusted bytes into parser grammar.',
    defenseNote: 'Control: Compile structure statically, then bind validated scalar data.',
  },
  'auth-boundary': {
    badge: 'IDENTITY & AUTHORIZATION BOUNDARY',
    boundaryLabel: 'TRUST BOUNDARY · SESSION, POLICY & STATE',
    nodes: [
      { title: 'Caller Request', subtitle: 'Cookie / Bearer / OAuth', tone: 'untrusted' },
      { title: 'Crypto Verifier', subtitle: 'Pinned Alg + Session ID', tone: 'control' },
      { title: 'Policy & State Gate', subtitle: 'Owner + Role + Atomic TX', tone: 'guard' },
      { title: 'Protected Resource', subtitle: 'Tenant Data / Ledger', tone: 'protected' },
    ],
    riskNote: 'Anti-pattern: Trusting client roles, unverified tokens, or check-then-act queries.',
    defenseNote: 'Control: Default-deny server policy bound to verified session identity.',
  },
  'browser-origin': {
    badge: 'BROWSER SAME-ORIGIN BOUNDARY',
    boundaryLabel: 'TRUST BOUNDARY · ORIGIN, ENCODING & CSP',
    nodes: [
      { title: 'External Origin / Input', subtitle: 'URL / DOM / Cross-Site', tone: 'untrusted' },
      { title: 'Origin & Header Guard', subtitle: 'CORS / SameSite / Fetch-Site', tone: 'control' },
      { title: 'Safe Sink & CSP', subtitle: 'Auto-Escape + Nonce CSP', tone: 'guard' },
      { title: 'Trusted App Origin', subtitle: 'Authenticated DOM & API', tone: 'protected' },
    ],
    riskNote:
      'Anti-pattern: Raw HTML sinks, arbitrary Origin reflection, or unchecked postMessage.',
    defenseNote:
      'Control: Exact origin allowlists, safe text sinks, frame-ancestors, and strict CSP.',
  },
  'request-flow': {
    badge: 'SERVER REQUEST & RESOURCE BOUNDARY',
    boundaryLabel: 'TRUST BOUNDARY · CANONICALIZE & ISOLATE',
    nodes: [
      { title: 'Client Payload', subtitle: 'URL / Filename / Upload', tone: 'untrusted' },
      { title: 'Canonicalizer', subtitle: 'Realpath / IP Pin / MIME', tone: 'control' },
      { title: 'Isolation Boundary', subtitle: 'UUID Key / Egress Proxy', tone: 'guard' },
      { title: 'Internal Services', subtitle: 'Storage / VPC / Logs', tone: 'protected' },
    ],
    riskNote: 'Anti-pattern: Raw filesystem joins, unchecked redirects, or leaking stack traces.',
    defenseNote: 'Control: Canonical containment, opaque IDs, and isolated network/storage zones.',
  },
  'api-gateway': {
    badge: 'EDGE PROXY & API CONTRACT BOUNDARY',
    boundaryLabel: 'TRUST BOUNDARY · STRICT PARSER & CACHE KEY',
    nodes: [
      { title: 'External Client', subtitle: 'HTTP/2 / GraphQL / REST', tone: 'untrusted' },
      { title: 'Strict Edge Proxy', subtitle: 'RFC 9112 + Host Allowlist', tone: 'control' },
      { title: 'Contract & Cache Guard', subtitle: 'Depth Limit + no-store', tone: 'guard' },
      { title: 'Origin Microservices', subtitle: 'DTO Projection + AuthZ', tone: 'protected' },
    ],
    riskNote: 'Anti-pattern: Ambiguous framing, unkeyed headers, or raw model serialization.',
    defenseNote: 'Control: End-to-end HTTP/2, static APP_BASE_URL, private no-store, and DTOs.',
  },
  'ai-tool-boundary': {
    badge: 'AI AGENT & MCP TOOL BOUNDARY',
    boundaryLabel: 'TRUST BOUNDARY · DETERMINISTIC POLICY GATE',
    nodes: [
      { title: 'User & RAG Context', subtitle: 'Untrusted Prompts / Docs', tone: 'untrusted' },
      { title: 'LLM Reasoning Layer', subtitle: 'Non-Deterministic Planner', tone: 'control' },
      { title: 'Deterministic Gate', subtitle: 'Session UID + Scope + Zod', tone: 'guard' },
      { title: 'MCP Tools & UI', subtitle: 'Least-Privilege + Sanitized', tone: 'protected' },
    ],
    riskNote:
      'Anti-pattern: Trusting system prompts for auth or executing model-chosen admin tools.',
    defenseNote:
      'Control: Enforce identity, RBAC scopes, confirmation, and encoding outside the LLM.',
  },
};

export default function TopicDiagram({ diagramType, topicTitle, caption }: TopicDiagramProps) {
  const spec = DIAGRAM_SPECS[diagramType];
  const nodeXs = [24, 214, 424, 614];
  const nodeW = 162;
  const nodeH = 74;
  const nodeY = 82;

  const toneColors = (tone: 'untrusted' | 'neutral' | 'control' | 'guard' | 'protected') => {
    switch (tone) {
      case 'untrusted':
        return { stroke: 'var(--danger)', badgeBg: 'var(--danger-bg)', dot: 'var(--danger)' };
      case 'control':
        return { stroke: 'var(--info)', badgeBg: 'var(--info-bg)', dot: 'var(--info)' };
      case 'guard':
        return {
          stroke: 'var(--accent)',
          badgeBg: 'rgba(94, 234, 212, 0.14)',
          dot: 'var(--accent)',
        };
      case 'protected':
        return { stroke: 'var(--success)', badgeBg: 'var(--success-bg)', dot: 'var(--success)' };
      default:
        return { stroke: 'var(--line)', badgeBg: 'var(--surface-elevated)', dot: 'var(--muted)' };
    }
  };

  return (
    <figure
      style={{
        margin: 0,
        border: '1px solid var(--line)',
        borderRadius: 'var(--radius-lg)',
        background: 'var(--card)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          padding: '12px 16px',
          borderBottom: '1px solid var(--line)',
          background: 'var(--bg2)',
        }}
      >
        <span
          style={{
            fontSize: '0.72rem',
            fontWeight: 700,
            letterSpacing: '0.07em',
            color: 'var(--accent)',
            fontFamily: 'var(--mono)',
          }}
        >
          {spec.badge}
        </span>
        <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
          Architecture blueprint · {topicTitle}
        </span>
      </div>

      <div style={{ padding: '16px 14px 12px', overflowX: 'auto' }}>
        <svg
          viewBox="0 0 800 250"
          width="100%"
          style={{ minWidth: 620, display: 'block', height: 'auto' }}
          role="img"
          aria-label={`Security architecture diagram for ${topicTitle}: ${spec.boundaryLabel}`}
        >
          <defs>
            <marker
              id={`arrow-${diagramType}`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--muted)" />
            </marker>
          </defs>

          {/* Subtle zone backgrounds */}
          <rect
            x="14"
            y="18"
            width="376"
            height="160"
            rx="12"
            fill="var(--bg2)"
            stroke="var(--line)"
            strokeWidth="1"
          />
          <text
            x="28"
            y="42"
            fill="var(--muted)"
            fontSize="10.5"
            fontWeight="700"
            fontFamily="var(--mono)"
            letterSpacing="0.06em"
          >
            UNTRUSTED / INGRESS ZONE
          </text>

          <rect
            x="408"
            y="18"
            width="378"
            height="160"
            rx="12"
            fill="var(--bg2)"
            stroke="var(--accent)"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          <text
            x="422"
            y="42"
            fill="var(--accent)"
            fontSize="10.5"
            fontWeight="700"
            fontFamily="var(--mono)"
            letterSpacing="0.06em"
          >
            VERIFIED / PROTECTED ZONE
          </text>

          {/* Dashed trust boundary divider */}
          <line
            x1="399"
            y1="10"
            x2="399"
            y2="188"
            stroke="var(--warn)"
            strokeWidth="2"
            strokeDasharray="6 5"
          />
          <rect
            x="246"
            y="50"
            width="306"
            height="20"
            rx="10"
            fill="var(--card)"
            stroke="var(--warn)"
            strokeWidth="1"
          />
          <text
            x="399"
            y="63.5"
            textAnchor="middle"
            fill="var(--warn)"
            fontSize="9.5"
            fontWeight="700"
            fontFamily="var(--mono)"
            letterSpacing="0.04em"
          >
            {spec.boundaryLabel}
          </text>

          {/* Arrows between nodes */}
          {[0, 1, 2].map((idx) => {
            const x1 = nodeXs[idx]! + nodeW + 2;
            const x2 = nodeXs[idx + 1]! - 4;
            const y = nodeY + nodeH / 2;
            return (
              <line
                key={idx}
                x1={x1}
                y1={y}
                x2={x2}
                y2={y}
                stroke={idx === 1 ? 'var(--accent)' : 'var(--muted)'}
                strokeWidth={idx === 1 ? '2.2' : '1.6'}
                markerEnd={`url(#arrow-${diagramType})`}
              />
            );
          })}

          {/* Architecture nodes */}
          {spec.nodes.map((node, idx) => {
            const x = nodeXs[idx]!;
            const colors = toneColors(node.tone);
            return (
              <g key={node.title} transform={`translate(${x}, ${nodeY})`}>
                <rect
                  width={nodeW}
                  height={nodeH}
                  rx="10"
                  fill="var(--card)"
                  stroke={colors.stroke}
                  strokeWidth="1.6"
                />
                <circle cx="16" cy="22" r="4.5" fill={colors.dot} />
                <text
                  x="28"
                  y="25.5"
                  fill="var(--fg)"
                  fontSize="12.5"
                  fontWeight="700"
                  fontFamily="var(--sans)"
                >
                  {node.title}
                </text>
                <text x="14" y="50" fill="var(--muted)" fontSize="10.5" fontFamily="var(--mono)">
                  {node.subtitle}
                </text>
              </g>
            );
          })}

          {/* Bottom risk vs defense callout strip */}
          <rect
            x="14"
            y="196"
            width="376"
            height="42"
            rx="8"
            fill="var(--danger-bg)"
            stroke="var(--danger)"
            strokeOpacity="0.4"
          />
          <text x="26" y="221" fill="var(--fg)" fontSize="10.5" fontFamily="var(--sans)">
            {spec.riskNote}
          </text>

          <rect
            x="408"
            y="196"
            width="378"
            height="42"
            rx="8"
            fill="var(--success-bg)"
            stroke="var(--success)"
            strokeOpacity="0.4"
          />
          <text x="420" y="221" fill="var(--fg)" fontSize="10.5" fontFamily="var(--sans)">
            {spec.defenseNote}
          </text>
        </svg>
      </div>

      {caption && (
        <figcaption
          style={{
            padding: '10px 16px 12px',
            borderTop: '1px solid var(--line)',
            fontSize: '0.84rem',
            color: 'var(--muted)',
            background: 'var(--bg2)',
          }}
        >
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
