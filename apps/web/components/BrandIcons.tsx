import type { SVGProps } from 'react';

export type BrandIconName =
  | 'shield'
  | 'terminal'
  | 'flag'
  | 'lock'
  | 'unlock'
  | 'hint'
  | 'clock'
  | 'check'
  | 'alert'
  | 'info'
  | 'search'
  | 'filter'
  | 'book'
  | 'trophy'
  | 'user'
  | 'wifi-off';

export type LeagueTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Master';

export type TopicIllustrationKind =
  | 'idor'
  | 'access-control'
  | 'business-logic'
  | 'info-disclosure'
  | 'api-testing'
  | 'xss'
  | 'sqli'
  | 'auth';

export type StateIllustrationKind =
  | 'no-labs'
  | 'no-results'
  | 'no-progress'
  | 'no-suspicious'
  | 'error-404'
  | 'error-500'
  | 'maintenance'
  | 'offline';

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  size?: number;
  label?: string;
}

/**
 * VIS-011 / VIS-042: Unified 24x24 geometric outline icon set (`strokeWidth=1.75`, rounded caps).
 */
export function BrandIcon({
  name,
  size = 20,
  label,
  ...rest
}: IconProps & { name: BrandIconName }) {
  const a11y = label
    ? ({ role: 'img', 'aria-label': label } as const)
    : ({ 'aria-hidden': true, focusable: false } as const);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...a11y}
      {...rest}
    >
      {name === 'shield' && (
        <path d="M12 3 4.5 6v5.5c0 4.8 3.1 8.8 7.5 10.5 4.4-1.7 7.5-5.7 7.5-10.5V6L12 3Z" />
      )}
      {name === 'terminal' && (
        <>
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <path d="m7.5 9.5 3 2.5-3 2.5M12.5 14.5h4" />
        </>
      )}
      {name === 'flag' && (
        <>
          <path d="M5 4v17" />
          <path d="M5 5h11l-2.2 4 2.2 4H5" />
        </>
      )}
      {name === 'lock' && (
        <>
          <rect x="5" y="11" width="14" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </>
      )}
      {name === 'unlock' && (
        <>
          <rect x="5" y="11" width="14" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 7.6-1.6" />
        </>
      )}
      {name === 'hint' && (
        <>
          <path d="M9 18h6M10 21h4" />
          <path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z" />
        </>
      )}
      {name === 'clock' && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 2" />
        </>
      )}
      {name === 'check' && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="m8.5 12.2 2.4 2.4 4.8-5" />
        </>
      )}
      {name === 'alert' && (
        <>
          <path d="M12 3.5 21 19.5H3L12 3.5Z" />
          <path d="M12 9.5v4.5M12 17h.01" />
        </>
      )}
      {name === 'info' && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 11v5M12 8h.01" />
        </>
      )}
      {name === 'search' && (
        <>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m20 20-4.2-4.2" />
        </>
      )}
      {name === 'filter' && <path d="M4 6h16l-6 7v5l-4-2v-3L4 6Z" />}
      {name === 'book' && (
        <>
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22.5v-17Z" />
          <path d="M8 7.5h8M8 11.5h6" />
        </>
      )}
      {name === 'trophy' && (
        <>
          <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" />
          <path d="M8 6H5a2 2 0 0 0 2 4h1M16 6h3a2 2 0 0 1-2 4h-1M12 13v5M8.5 20h7" />
        </>
      )}
      {name === 'user' && (
        <>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5.5 20a6.5 6.5 0 0 1 13 0" />
        </>
      )}
      {name === 'wifi-off' && (
        <>
          <path d="M3 3l18 18" />
          <path d="M8.5 16.5a5 5 0 0 1 7 0M5 12.8a10 10 0 0 1 4.2-2.3M14.8 10.5a10 10 0 0 1 4.2 2.3M12 19.5h.01" />
        </>
      )}
    </svg>
  );
}

const TIER_PALETTE: Record<LeagueTier, { primary: string; rim: string; ink: string }> = {
  Bronze: { primary: '#b45309', rim: '#f59e0b', ink: '#fffbeb' },
  Silver: { primary: '#475569', rim: '#cbd5e1', ink: '#f8fafc' },
  Gold: { primary: '#ca8a04', rim: '#fde047', ink: '#1c1917' },
  Platinum: { primary: '#0f766e', rim: '#5eead4', ink: '#f0fdfa' },
  Diamond: { primary: '#1d4ed8', rim: '#93c5fd', ink: '#eff6ff' },
  Master: { primary: '#7c2d12', rim: '#fb923c', ink: '#fff7ed' },
};

/**
 * VIS-012: League / Tier vector emblems (`Bronze`..`Master`).
 * Each tier has a unique inner geometric silhouette so tiers remain distinguishable without color.
 */
export function TierEmblem({ tier, size = 40, label, ...rest }: IconProps & { tier: LeagueTier }) {
  const c = TIER_PALETTE[tier];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label={label ?? `${tier} League Emblem`}
      {...rest}
    >
      <path
        d="M24 3 7 10v12.5C7 33 14.2 41.2 24 45c9.8-3.8 17-12 17-22.5V10L24 3Z"
        fill={c.primary}
        stroke={c.rim}
        strokeWidth="2.5"
      />
      {tier === 'Bronze' && (
        <circle cx="24" cy="23" r="6" fill="none" stroke={c.ink} strokeWidth="2.4" />
      )}
      {tier === 'Silver' && (
        <path d="M18 20h12M18 26h12" stroke={c.ink} strokeWidth="2.5" strokeLinecap="round" />
      )}
      {tier === 'Gold' && (
        <path
          d="m24 14 2.5 5.4 6 .8-4.4 4.1 1.1 5.9L24 27.3l-5.2 2.9 1.1-5.9-4.4-4.1 6-.8L24 14Z"
          fill={c.ink}
        />
      )}
      {tier === 'Platinum' && (
        <path
          d="M24 13 33 23 24 33 15 23 24 13Z"
          fill="none"
          stroke={c.ink}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      )}
      {tier === 'Diamond' && (
        <path
          d="M17 17h14l4 6-11 12-11-12 4-6Zm-4 6h22"
          fill="none"
          stroke={c.ink}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      )}
      {tier === 'Master' && (
        <path
          d="m14 28 2-11 4.5 5L24 15l3.5 7 4.5-5 2 11H14Z"
          fill={c.ink}
          stroke={c.rim}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/**
 * Chapter / Vulnerability Topic technical vector illustrations.
 */
export function TopicIllustration({
  topic,
  size = 64,
  label,
  ...rest
}: IconProps & { topic: TopicIllustrationKind }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label={label ?? `${topic} topic illustration`}
      {...rest}
    >
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="14"
        fill="var(--card, #131720)"
        stroke="var(--line, #232a37)"
        strokeWidth="1.5"
      />
      {topic === 'idor' && (
        <>
          <rect
            x="14"
            y="18"
            width="22"
            height="28"
            rx="4"
            stroke="var(--muted, #a3acbd)"
            strokeWidth="2"
          />
          <rect
            x="28"
            y="18"
            width="22"
            height="28"
            rx="4"
            fill="var(--bg2, #0f1218)"
            stroke="var(--accent, #5eead4)"
            strokeWidth="2"
          />
          <path
            d="M33 27h12M33 33h8"
            stroke="var(--accent, #5eead4)"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
      {topic === 'access-control' && (
        <>
          <rect
            x="18"
            y="29"
            width="28"
            height="18"
            rx="4"
            stroke="var(--accent, #5eead4)"
            strokeWidth="2.2"
          />
          <path
            d="M24 29v-6a8 8 0 0 1 15-3.5"
            stroke="var(--warn, #fbbf24)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="32" cy="38" r="2.5" fill="var(--accent, #5eead4)" />
        </>
      )}
      {topic === 'business-logic' && (
        <>
          <circle cx="20" cy="22" r="5" stroke="var(--accent, #5eead4)" strokeWidth="2" />
          <circle cx="44" cy="22" r="5" stroke="var(--muted, #a3acbd)" strokeWidth="2" />
          <circle cx="32" cy="43" r="5" stroke="var(--accent, #5eead4)" strokeWidth="2" />
          <path
            d="M25 22h14M22.5 26.5 29.5 38.5M41.5 26.5 34.5 38.5"
            stroke="var(--accent, #5eead4)"
            strokeWidth="1.8"
          />
        </>
      )}
      {topic === 'info-disclosure' && (
        <>
          <path
            d="M13 32s7-11 19-11 19 11 19 11-7 11-19 11-19-11-19-11Z"
            stroke="var(--accent, #5eead4)"
            strokeWidth="2.2"
          />
          <circle cx="32" cy="32" r="5" stroke="var(--warn, #fbbf24)" strokeWidth="2.2" />
        </>
      )}
      {topic === 'api-testing' && (
        <>
          <path
            d="M22 22 14 32l8 10M42 22l8 10-8 10M35 19l-6 26"
            stroke="var(--accent, #5eead4)"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {topic === 'xss' && (
        <>
          <rect
            x="13"
            y="16"
            width="38"
            height="32"
            rx="5"
            stroke="var(--muted, #a3acbd)"
            strokeWidth="2"
          />
          <path d="M13 24h38" stroke="var(--muted, #a3acbd)" strokeWidth="1.5" />
          <path
            d="m24 32-4 4 4 4M40 32l4 4-4 4M34 30l-4 12"
            stroke="var(--accent, #5eead4)"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
      {topic === 'sqli' && (
        <>
          <ellipse cx="32" cy="21" rx="15" ry="5" stroke="var(--accent, #5eead4)" strokeWidth="2" />
          <path
            d="M17 21v20c0 2.8 6.7 5 15 5s15-2.2 15-5V21"
            stroke="var(--accent, #5eead4)"
            strokeWidth="2"
          />
          <path
            d="M17 31c0 2.8 6.7 5 15 5s15-2.2 15-5"
            stroke="var(--muted, #a3acbd)"
            strokeWidth="1.8"
          />
        </>
      )}
      {topic === 'auth' && (
        <>
          <circle cx="25" cy="30" r="7" stroke="var(--accent, #5eead4)" strokeWidth="2.2" />
          <path
            d="M32 30h16m-5 0v5m-5-5v4"
            stroke="var(--accent, #5eead4)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

/**
 * VIS-031 / VIS-033 / VIS-034 / VIS-036: Calm, non-accusatory Empty-State & Error Illustrations.
 */
export function StateIllustration({
  kind,
  size = 96,
  label,
  ...rest
}: IconProps & { kind: StateIllustrationKind }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      role="img"
      aria-label={label ?? `${kind} illustration`}
      {...rest}
    >
      <circle
        cx="48"
        cy="48"
        r="42"
        fill="var(--bg2, #0f1218)"
        stroke="var(--line, #232a37)"
        strokeWidth="1.5"
      />
      {(kind === 'no-labs' || kind === 'no-results') && (
        <>
          <circle cx="44" cy="44" r="15" stroke="var(--accent, #5eead4)" strokeWidth="2.5" />
          <path
            d="m55 55 12 12"
            stroke="var(--accent, #5eead4)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M38 44h12"
            stroke="var(--muted, #a3acbd)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      )}
      {kind === 'no-progress' && (
        <>
          <path
            d="M26 64V48m14 16V38m14 26V30m14 34V42"
            stroke="var(--accent, #5eead4)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path d="M22 68h52" stroke="var(--line, #232a37)" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {kind === 'no-suspicious' && (
        <>
          <path
            d="M48 22 28 29.5v13.8c0 11.7 8 21.5 20 25.2 12-3.7 20-13.5 20-25.2V29.5L48 22Z"
            stroke="var(--accent, #5eead4)"
            strokeWidth="2.4"
          />
          <path
            d="m40 46 5.5 5.5 11-11.5"
            stroke="var(--accent, #5eead4)"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {kind === 'error-404' && (
        <>
          <rect
            x="24"
            y="28"
            width="48"
            height="36"
            rx="6"
            stroke="var(--muted, #a3acbd)"
            strokeWidth="2.2"
          />
          <text
            x="48"
            y="52"
            textAnchor="middle"
            fill="var(--accent, #5eead4)"
            fontFamily="ui-monospace, Menlo, monospace"
            fontSize="16"
            fontWeight="700"
          >
            404
          </text>
        </>
      )}
      {kind === 'error-500' && (
        <>
          <path
            d="M48 24 72 64H24L48 24Z"
            stroke="var(--warn, #fbbf24)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M48 39v12M48 57h.01"
            stroke="var(--warn, #fbbf24)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </>
      )}
      {kind === 'maintenance' && (
        <>
          <circle
            cx="48"
            cy="48"
            r="14"
            stroke="var(--accent, #5eead4)"
            strokeWidth="2.5"
            strokeDasharray="6 4"
          />
          <circle cx="48" cy="48" r="5" fill="var(--accent, #5eead4)" />
        </>
      )}
      {kind === 'offline' && (
        <>
          <path
            d="M26 26 70 70"
            stroke="var(--warn, #fbbf24)"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M33 55a21 21 0 0 1 12-6M53 49a21 21 0 0 1 10 6M48 64h.01"
            stroke="var(--muted, #a3acbd)"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}
