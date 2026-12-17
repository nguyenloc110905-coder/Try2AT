import { escHtml } from './ui.ts';

export const ARTWORK_THEMES = [
  'minimart',
  'volttech',
  'fashion',
  'bookstore',
  'marketplace',
  'pulseblog',
  'corporate',
] as const;

export type ArtworkThemeId = (typeof ARTWORK_THEMES)[number];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function safeId(prefix: string, seed: number): string {
  return `${prefix}-${(seed % 1_000_000).toString(36)}`;
}

function truncateLabel(text: string, maxLen: number): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function renderMinimartProduct(
  name: string,
  category: string,
  variant: number,
  gid: string,
): string {
  const palettes = [
    { bg1: '#fff7ed', bg2: '#fed7aa', primary: '#ea580c', secondary: '#16a34a', accent: '#f59e0b' },
    { bg1: '#f0fdf4', bg2: '#bbf7d0', primary: '#15803d', secondary: '#ea580c', accent: '#eab308' },
    { bg1: '#fefce8', bg2: '#fde68a', primary: '#b45309', secondary: '#0d9488', accent: '#f97316' },
    { bg1: '#fff1f2', bg2: '#fecdd3', primary: '#be123c', secondary: '#15803d', accent: '#fb923c' },
  ];
  const p = palettes[variant % palettes.length];
  const catLabel = escHtml(truncateLabel(category.toUpperCase(), 18));
  const titleLabel = escHtml(truncateLabel(name, 22));

  let shape = '';
  const style = variant % 4;
  if (style === 0) {
    // Artisan grocery jar & fresh leaf
    shape = `
      <rect x="118" y="42" width="84" height="102" rx="18" fill="#ffffff" stroke="${p.primary}" stroke-width="3" />
      <rect x="132" y="28" width="56" height="18" rx="6" fill="${p.primary}" />
      <rect x="128" y="72" width="64" height="44" rx="8" fill="${p.bg2}" />
      <circle cx="160" cy="94" r="13" fill="${p.primary}" opacity="0.9" />
      <path d="M160 77 C168 68 179 69 180 78 C172 82 164 81 160 77 Z" fill="${p.secondary}" />
      <circle cx="90" cy="126" r="18" fill="${p.accent}" opacity="0.88" />
      <circle cx="228" cy="128" r="15" fill="${p.secondary}" opacity="0.82" />
    `;
  } else if (style === 1) {
    // Pantry craft bag with emblem
    shape = `
      <path d="M114 48 L206 48 L216 146 L104 146 Z" rx="10" fill="#ffffff" stroke="${p.primary}" stroke-width="3" stroke-linejoin="round" />
      <path d="M126 48 L136 32 L184 32 L194 48" fill="${p.bg2}" stroke="${p.primary}" stroke-width="2.5" stroke-linejoin="round" />
      <circle cx="160" cy="94" r="24" fill="${p.primary}" opacity="0.14" />
      <path d="M148 96 Q160 74 172 96 Q160 112 148 96 Z" fill="${p.secondary}" />
      <rect x="130" y="124" width="60" height="8" rx="4" fill="${p.accent}" opacity="0.7" />
    `;
  } else if (style === 2) {
    // Produce crate with citrus & greens
    shape = `
      <circle cx="128" cy="84" r="22" fill="${p.accent}" />
      <circle cx="164" cy="76" r="24" fill="${p.primary}" />
      <circle cx="196" cy="86" r="20" fill="${p.secondary}" />
      <rect x="96" y="92" width="128" height="54" rx="8" fill="#fffbeb" stroke="${p.primary}" stroke-width="3" />
      <line x1="96" y1="112" x2="224" y2="112" stroke="${p.primary}" stroke-width="2" opacity="0.55" />
      <line x1="96" y1="130" x2="224" y2="130" stroke="${p.primary}" stroke-width="2" opacity="0.55" />
      <rect x="138" y="104" width="44" height="16" rx="4" fill="${p.primary}" />
    `;
  } else {
    // Cold-pressed bottle + freshness badge
    shape = `
      <rect x="134" y="54" width="52" height="92" rx="16" fill="#ffffff" stroke="${p.primary}" stroke-width="3" />
      <rect x="147" y="30" width="26" height="26" rx="5" fill="${p.bg2}" stroke="${p.primary}" stroke-width="2.5" />
      <rect x="144" y="24" width="32" height="10" rx="4" fill="${p.primary}" />
      <rect x="142" y="80" width="36" height="44" rx="6" fill="${p.accent}" opacity="0.88" />
      <circle cx="212" cy="64" r="20" fill="${p.secondary}" opacity="0.18" />
      <path d="M204 64 L210 70 L221 58" fill="none" stroke="${p.secondary}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
    `;
  }

  return `<svg viewBox="0 0 320 180" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${escHtml(name)} — ${escHtml(category)}">
    <defs>
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${p.bg1}" />
        <stop offset="100%" stop-color="${p.bg2}" />
      </linearGradient>
    </defs>
    <rect width="320" height="180" fill="url(#${gid})" />
    <circle cx="42" cy="34" r="46" fill="${p.primary}" opacity="0.08" />
    <circle cx="288" cy="154" r="54" fill="${p.secondary}" opacity="0.09" />
    ${shape}
    <rect x="14" y="14" width="114" height="22" rx="11" fill="#ffffff" opacity="0.9" />
    <text x="24" y="29" font-family="Inter,system-ui,sans-serif" font-size="10" font-weight="700" fill="${p.primary}" letter-spacing="0.6">${catLabel}</text>
    <text x="160" y="168" text-anchor="middle" font-family="Georgia,serif" font-size="11.5" font-weight="700" fill="#431407" opacity="0.82">${titleLabel}</text>
  </svg>`;
}

function renderVolttechProduct(
  name: string,
  category: string,
  variant: number,
  gid: string,
): string {
  const palettes = [
    { bg1: '#090d16', bg2: '#132038', neon: '#22d3ee', alt: '#3b82f6' },
    { bg1: '#0a0f1c', bg2: '#172554', neon: '#38bdf8', alt: '#818cf8' },
    { bg1: '#0b1120', bg2: '#162c3b', neon: '#2dd4bf', alt: '#0ea5e9' },
  ];
  const p = palettes[variant % palettes.length];
  const catLabel = escHtml(truncateLabel(category.toUpperCase(), 18));
  const titleLabel = escHtml(truncateLabel(name, 24));
  const style = variant % 4;

  let hardware = '';
  if (style === 0) {
    // Isometric sleek laptop
    hardware = `
      <polygon points="102,42 218,42 210,114 110,114" fill="#0f172a" stroke="${p.neon}" stroke-width="2.2" />
      <polygon points="110,50 210,50 204,106 116,106" fill="${p.alt}" opacity="0.22" />
      <path d="M128 84 L152 66 L172 78 L194 60" fill="none" stroke="${p.neon}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
      <polygon points="82,118 238,118 250,136 70,136" fill="#1e293b" stroke="${p.neon}" stroke-width="2" />
      <rect x="142" y="123" width="36" height="5" rx="2.5" fill="${p.neon}" opacity="0.7" />
    `;
  } else if (style === 1) {
    // Studio wireless headphones
    hardware = `
      <path d="M112 104 C112 52 208 52 208 104" fill="none" stroke="${p.neon}" stroke-width="7" stroke-linecap="round" />
      <path d="M120 102 C120 62 200 62 200 102" fill="none" stroke="#1e293b" stroke-width="4" />
      <rect x="102" y="96" width="22" height="40" rx="10" fill="#1e293b" stroke="${p.neon}" stroke-width="2.4" />
      <rect x="196" y="96" width="22" height="40" rx="10" fill="#1e293b" stroke="${p.neon}" stroke-width="2.4" />
      <path d="M142 114 Q151 98 160 114 T178 114" fill="none" stroke="${p.alt}" stroke-width="2.5" stroke-linecap="round" />
    `;
  } else if (style === 2) {
    // Precision Silicon Chipset / GPU die
    hardware = `
      <rect x="116" y="46" width="88" height="88" rx="12" fill="#0f172a" stroke="${p.neon}" stroke-width="2.4" />
      <rect x="134" y="64" width="52" height="52" rx="6" fill="${p.alt}" opacity="0.28" stroke="${p.neon}" stroke-width="1.6" />
      <rect x="148" y="78" width="24" height="24" rx="4" fill="${p.neon}" opacity="0.85" />
      <path d="M96 66 H116 M96 90 H116 M96 114 H116 M204 66 H224 M204 90 H224 M204 114 H224 M138 30 V46 M160 30 V46 M182 30 V46 M138 134 V150 M160 134 V150 M182 134 V150" stroke="${p.neon}" stroke-width="2.2" stroke-linecap="round" opacity="0.7" />
    `;
  } else {
    // Mechanical keyboard / smart dock isometric
    hardware = `
      <polygon points="88,66 232,66 244,128 76,128" fill="#111827" stroke="${p.neon}" stroke-width="2.2" />
      <g fill="${p.neon}" opacity="0.32">
        <rect x="100" y="76" width="18" height="12" rx="2" />
        <rect x="122" y="76" width="18" height="12" rx="2" />
        <rect x="144" y="76" width="18" height="12" rx="2" />
        <rect x="166" y="76" width="18" height="12" rx="2" />
        <rect x="188" y="76" width="32" height="12" rx="2" />
        <rect x="104" y="94" width="24" height="12" rx="2" />
        <rect x="132" y="94" width="24" height="12" rx="2" />
        <rect x="160" y="94" width="24" height="12" rx="2" />
        <rect x="188" y="94" width="28" height="12" rx="2" />
      </g>
      <rect x="116" y="112" width="88" height="9" rx="3" fill="${p.alt}" opacity="0.8" />
    `;
  }

  return `<svg viewBox="0 0 320 180" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${escHtml(name)} — ${escHtml(category)}">
    <defs>
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${p.bg1}" />
        <stop offset="100%" stop-color="${p.bg2}" />
      </linearGradient>
    </defs>
    <rect width="320" height="180" fill="url(#${gid})" />
    <g stroke="${p.neon}" stroke-opacity="0.12" stroke-width="1">
      <line x1="0" y1="36" x2="320" y2="36" />
      <line x1="0" y1="90" x2="320" y2="90" />
      <line x1="0" y1="144" x2="320" y2="144" />
      <line x1="64" y1="0" x2="64" y2="180" />
      <line x1="160" y1="0" x2="160" y2="180" />
      <line x1="256" y1="0" x2="256" y2="180" />
    </g>
    <circle cx="160" cy="90" r="66" fill="${p.neon}" opacity="0.08" />
    ${hardware}
    <rect x="14" y="14" width="112" height="21" rx="4" fill="#0f172a" stroke="${p.neon}" stroke-opacity="0.45" />
    <text x="23" y="28" font-family="ui-monospace,Menlo,monospace" font-size="9.5" font-weight="700" fill="${p.neon}">${catLabel}</text>
    <text x="160" y="168" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="11" font-weight="600" fill="#cbd5e1">${titleLabel}</text>
  </svg>`;
}

function renderFashionProduct(
  name: string,
  category: string,
  variant: number,
  gid: string,
): string {
  const palettes = [
    { bg1: '#faf8f5', bg2: '#ede6dc', ink: '#1c1917', accent: '#7c2d12', trim: '#a8a29e' },
    { bg1: '#f8f7f4', bg2: '#e7e5e4', ink: '#18181b', accent: '#44403c', trim: '#b45309' },
    { bg1: '#fdfbf7', bg2: '#efe8dd', ink: '#292524', accent: '#9a3412', trim: '#78716c' },
  ];
  const p = palettes[variant % palettes.length];
  const catLabel = escHtml(truncateLabel(category.toUpperCase(), 18));
  const titleLabel = escHtml(truncateLabel(name, 22));
  const style = variant % 3;

  let garment = '';
  if (style === 0) {
    // Tailored overcoat silhouette
    garment = `
      <path d="M138 36 L160 52 L182 36 L204 54 L214 134 L190 134 L184 82 L184 146 L136 146 L136 82 L130 134 L106 134 L116 54 Z" fill="${p.ink}" opacity="0.9" />
      <path d="M148 44 L160 72 L172 44" fill="none" stroke="#faf8f5" stroke-width="2" />
      <line x1="160" y1="72" x2="160" y2="146" stroke="#faf8f5" stroke-width="1.5" opacity="0.65" />
      <circle cx="152" cy="96" r="2.5" fill="${p.trim}" />
      <circle cx="152" cy="112" r="2.5" fill="${p.trim}" />
    `;
  } else if (style === 1) {
    // Structured leather atelier tote
    garment = `
      <path d="M138 66 C138 36 182 36 182 66" fill="none" stroke="${p.ink}" stroke-width="4" />
      <path d="M114 66 L206 66 L214 142 L106 142 Z" fill="${p.accent}" opacity="0.92" />
      <rect x="114" y="66" width="92" height="16" fill="${p.ink}" opacity="0.22" />
      <rect x="148" y="96" width="24" height="14" rx="2" fill="none" stroke="#faf8f5" stroke-width="1.8" />
    `;
  } else {
    // Minimalist dress timepiece / lookbook accessory
    garment = `
      <rect x="148" y="28" width="24" height="124" rx="6" fill="${p.ink}" opacity="0.88" />
      <circle cx="160" cy="90" r="34" fill="#ffffff" stroke="${p.ink}" stroke-width="3.5" />
      <circle cx="160" cy="90" r="27" fill="none" stroke="${p.trim}" stroke-width="1" stroke-dasharray="2 4" />
      <line x1="160" y1="90" x2="160" y2="70" stroke="${p.ink}" stroke-width="2.4" stroke-linecap="round" />
      <line x1="160" y1="90" x2="176" y2="96" stroke="${p.accent}" stroke-width="2" stroke-linecap="round" />
      <circle cx="160" cy="90" r="3" fill="${p.ink}" />
    `;
  }

  return `<svg viewBox="0 0 320 180" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${escHtml(name)} — ${escHtml(category)}">
    <defs>
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${p.bg1}" />
        <stop offset="100%" stop-color="${p.bg2}" />
      </linearGradient>
    </defs>
    <rect width="320" height="180" fill="url(#${gid})" />
    <rect x="14" y="12" width="292" height="156" fill="none" stroke="${p.ink}" stroke-opacity="0.14" stroke-width="1" />
    <text x="24" y="30" font-family="Inter,system-ui,sans-serif" font-size="9" font-weight="600" letter-spacing="2" fill="${p.ink}" opacity="0.65">${catLabel}</text>
    <text x="296" y="30" text-anchor="end" font-family="Georgia,serif" font-size="9.5" font-style="italic" fill="${p.accent}">SS26</text>
    ${garment}
    <text x="160" y="162" text-anchor="middle" font-family="Georgia,serif" font-size="11" letter-spacing="0.8" fill="${p.ink}" opacity="0.85">${titleLabel}</text>
  </svg>`;
}

function renderBookstoreProduct(
  name: string,
  category: string,
  variant: number,
  gid: string,
): string {
  const bindings = [
    { cover: '#1e3a5f', spine: '#152a45', gold: '#f59e0b', bg1: '#faf6ee', bg2: '#efe5d1' },
    { cover: '#5b1e2d', spine: '#3f121e', gold: '#fbbf24', bg1: '#fbf7f0', bg2: '#eee2ce' },
    { cover: '#1b4332', spine: '#122e22', gold: '#e9c46a', bg1: '#f8f7f2', bg2: '#e6e4d8' },
    { cover: '#312e81', spine: '#1e1b4b', gold: '#fcd34d', bg1: '#f8f7fc', bg2: '#e9e6f5' },
  ];
  const b = bindings[variant % bindings.length];
  const shortTitle = escHtml(truncateLabel(name, 16));
  const catLabel = escHtml(truncateLabel(category.toUpperCase(), 16));

  return `<svg viewBox="0 0 320 180" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${escHtml(name)} — ${escHtml(category)}">
    <defs>
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${b.bg1}" />
        <stop offset="100%" stop-color="${b.bg2}" />
      </linearGradient>
    </defs>
    <rect width="320" height="180" fill="url(#${gid})" />
    <ellipse cx="164" cy="154" rx="68" ry="9" fill="#0f172a" opacity="0.14" />
    <!-- Pages block -->
    <rect x="116" y="28" width="96" height="122" rx="4" fill="#fffdf7" stroke="#d6cfc2" stroke-width="1.5" />
    <!-- Hardcover spine -->
    <rect x="106" y="24" width="18" height="128" rx="4" fill="${b.spine}" />
    <!-- Hardcover front -->
    <rect x="120" y="24" width="88" height="128" rx="4" fill="${b.cover}" />
    <!-- Gold border & emblem -->
    <rect x="129" y="34" width="70" height="108" rx="2" fill="none" stroke="${b.gold}" stroke-width="1.2" opacity="0.82" />
    <line x1="108" y1="42" x2="122" y2="42" stroke="${b.gold}" stroke-width="1.5" opacity="0.7" />
    <line x1="108" y1="134" x2="122" y2="134" stroke="${b.gold}" stroke-width="1.5" opacity="0.7" />
    <!-- Ribbon bookmark -->
    <path d="M182 152 L182 169 L188 163 L194 169 L194 152 Z" fill="#dc2626" />
    <text x="164" y="66" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="8" font-weight="700" letter-spacing="1.2" fill="${b.gold}">${catLabel}</text>
    <line x1="144" y1="76" x2="184" y2="76" stroke="${b.gold}" stroke-width="1" opacity="0.65" />
    <text x="164" y="98" text-anchor="middle" font-family="Georgia,serif" font-size="10.5" font-weight="700" fill="#ffffff">${shortTitle}</text>
    <circle cx="164" cy="122" r="7" fill="none" stroke="${b.gold}" stroke-width="1.4" />
  </svg>`;
}

function renderMarketplaceProduct(
  name: string,
  category: string,
  variant: number,
  gid: string,
): string {
  const palettes = [
    { bg1: '#f1f5f9', bg2: '#dbe4ee', slate: '#1e293b', amber: '#d97706', steel: '#475569' },
    { bg1: '#f8fafc', bg2: '#e2e8f0', slate: '#0f172a', amber: '#ea580c', steel: '#334155' },
  ];
  const p = palettes[variant % palettes.length];
  const catLabel = escHtml(truncateLabel(category.toUpperCase(), 18));
  const titleLabel = escHtml(truncateLabel(name, 22));
  const style = variant % 3;

  let glyph = '';
  if (style === 0) {
    // Isometric logistics pallet & freight crate
    glyph = `
      <polygon points="160,36 220,66 160,96 100,66" fill="#ffffff" stroke="${p.slate}" stroke-width="2.4" stroke-linejoin="round" />
      <polygon points="100,66 160,96 160,140 100,110" fill="#cbd5e1" stroke="${p.slate}" stroke-width="2.4" stroke-linejoin="round" />
      <polygon points="220,66 160,96 160,140 220,110" fill="#94a3b8" stroke="${p.slate}" stroke-width="2.4" stroke-linejoin="round" />
      <polygon points="145,44 175,59 175,78 145,63" fill="${p.amber}" opacity="0.9" />
      <rect x="94" y="136" width="132" height="10" rx="2" fill="${p.slate}" />
    `;
  } else if (style === 1) {
    // Industrial hardware control unit
    glyph = `
      <rect x="96" y="46" width="128" height="92" rx="8" fill="${p.slate}" />
      <rect x="108" y="58" width="66" height="44" rx="4" fill="#0f172a" stroke="${p.amber}" stroke-width="1.8" />
      <path d="M118 88 L132 72 L146 82 L164 66" fill="none" stroke="${p.amber}" stroke-width="2.4" stroke-linecap="round" />
      <circle cx="198" cy="70" r="10" fill="${p.amber}" />
      <circle cx="198" cy="96" r="7" fill="#94a3b8" />
      <rect x="108" y="112" width="104" height="12" rx="3" fill="${p.steel}" />
    `;
  } else {
    // Bulk container & shipping manifest barcode
    glyph = `
      <rect x="92" y="48" width="136" height="86" rx="6" fill="#ffffff" stroke="${p.slate}" stroke-width="2.5" />
      <rect x="92" y="48" width="136" height="24" rx="4" fill="${p.slate}" />
      <rect x="104" y="56" width="54" height="8" rx="2" fill="${p.amber}" />
      <g fill="${p.slate}" opacity="0.82">
        <rect x="108" y="84" width="4" height="34" />
        <rect x="116" y="84" width="2" height="34" />
        <rect x="122" y="84" width="6" height="34" />
        <rect x="132" y="84" width="3" height="34" />
        <rect x="139" y="84" width="5" height="34" />
        <rect x="148" y="84" width="2" height="34" />
        <rect x="154" y="84" width="6" height="34" />
      </g>
      <rect x="174" y="86" width="40" height="30" rx="4" fill="${p.amber}" opacity="0.18" stroke="${p.amber}" stroke-width="1.6" />
      <text x="194" y="105" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" font-size="10" font-weight="700" fill="${p.slate}">B2B</text>
    `;
  }

  return `<svg viewBox="0 0 320 180" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${escHtml(name)} — ${escHtml(category)}">
    <defs>
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${p.bg1}" />
        <stop offset="100%" stop-color="${p.bg2}" />
      </linearGradient>
    </defs>
    <rect width="320" height="180" fill="url(#${gid})" />
    <path d="M0 162 L320 162" stroke="${p.amber}" stroke-width="3" opacity="0.5" />
    ${glyph}
    <rect x="14" y="14" width="118" height="22" rx="4" fill="${p.slate}" />
    <text x="23" y="29" font-family="ui-monospace,Menlo,monospace" font-size="9.5" font-weight="700" fill="#fbbf24">${catLabel}</text>
    <text x="160" y="174" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="10.5" font-weight="700" fill="${p.slate}">${titleLabel}</text>
  </svg>`;
}

/**
 * Render an editorial cover banner for PulseBlog articles (and pulseblog-themed cards).
 */
export function renderBlogCover(title: string, category: string, index = 0): string {
  const seed = hashSeed(`${title}:${category}:${index}`);
  const gid = safeId('blog-bg', seed);
  const palettes = [
    { bg1: '#0f172a', bg2: '#1e293b', accent: '#38bdf8', badge: '#0284c7' },
    { bg1: '#111827', bg2: '#312e81', accent: '#a78bfa', badge: '#6d28d9' },
    { bg1: '#0c1917', bg2: '#134e4a', accent: '#2dd4bf', badge: '#0f766e' },
    { bg1: '#1c1917', bg2: '#431407', accent: '#fb923c', badge: '#c2410c' },
  ];
  const p = palettes[Math.abs(index + seed) % palettes.length];
  const catLabel = escHtml(truncateLabel(category.toUpperCase(), 20));
  const titleLabel = escHtml(truncateLabel(title, 34));
  const motif = Math.abs(index) % 3;

  let graphic = '';
  if (motif === 0) {
    graphic = `
      <circle cx="246" cy="72" r="36" fill="${p.accent}" opacity="0.16" />
      <circle cx="246" cy="72" r="22" fill="none" stroke="${p.accent}" stroke-width="2" />
      <circle cx="246" cy="72" r="6" fill="${p.accent}" />
      <line x1="210" y1="72" x2="282" y2="72" stroke="${p.accent}" stroke-width="1.2" opacity="0.6" />
      <line x1="246" y1="36" x2="246" y2="108" stroke="${p.accent}" stroke-width="1.2" opacity="0.6" />
    `;
  } else if (motif === 1) {
    graphic = `
      <rect x="206" y="34" width="90" height="72" rx="8" fill="#020617" opacity="0.65" stroke="${p.accent}" stroke-width="1.6" />
      <circle cx="218" cy="46" r="3" fill="#f87171" />
      <circle cx="228" cy="46" r="3" fill="#fbbf24" />
      <circle cx="238" cy="46" r="3" fill="#4ade80" />
      <line x1="218" y1="62" x2="268" y2="62" stroke="${p.accent}" stroke-width="2.4" stroke-linecap="round" />
      <line x1="218" y1="74" x2="282" y2="74" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" />
      <line x1="218" y1="86" x2="254" y2="86" stroke="${p.accent}" stroke-width="2" stroke-linecap="round" opacity="0.7" />
    `;
  } else {
    graphic = `
      <path d="M248 30 L282 44 V70 C282 92 266 106 248 114 C230 106 214 92 214 70 V44 Z" fill="${p.accent}" opacity="0.18" stroke="${p.accent}" stroke-width="2" />
      <path d="M236 72 L245 81 L262 62" fill="none" stroke="${p.accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
    `;
  }

  return `<svg viewBox="0 0 320 180" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${escHtml(title)} — ${escHtml(category)}">
    <defs>
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${p.bg1}" />
        <stop offset="100%" stop-color="${p.bg2}" />
      </linearGradient>
    </defs>
    <rect width="320" height="180" fill="url(#${gid})" />
    <g stroke="#ffffff" stroke-opacity="0.07" stroke-width="1">
      <line x1="0" y1="45" x2="320" y2="45" />
      <line x1="0" y1="90" x2="320" y2="90" />
      <line x1="0" y1="135" x2="320" y2="135" />
      <line x1="80" y1="0" x2="80" y2="180" />
      <line x1="160" y1="0" x2="160" y2="180" />
      <line x1="240" y1="0" x2="240" y2="180" />
    </g>
    ${graphic}
    <rect x="18" y="24" width="128" height="22" rx="11" fill="${p.badge}" />
    <text x="30" y="39" font-family="Inter,system-ui,sans-serif" font-size="9.5" font-weight="700" fill="#ffffff" letter-spacing="0.6">${catLabel}</text>
    <text x="18" y="138" font-family="Inter,system-ui,sans-serif" font-size="13" font-weight="700" fill="#f8fafc">${titleLabel}</text>
    <line x1="18" y1="152" x2="98" y2="152" stroke="${p.accent}" stroke-width="3" stroke-linecap="round" />
  </svg>`;
}

/**
 * Render an executive employee initials avatar tailored to department color palette.
 */
export function renderEmployeeAvatar(name: string, department: string): string {
  const seed = hashSeed(`${name}:${department}`);
  const gid = safeId('emp-av', seed);
  const deptKey = department.trim().toLowerCase();
  const paletteMap: Record<string, { c1: string; c2: string; ring: string }> = {
    security: { c1: '#0f172a', c2: '#1d4ed8', ring: '#60a5fa' },
    engineering: { c1: '#1e3a8a', c2: '#0284c7', ring: '#38bdf8' },
    'people ops': { c1: '#065f46', c2: '#0d9488', ring: '#5eead4' },
    finance: { c1: '#78350f', c2: '#b45309', ring: '#fbbf24' },
    legal: { c1: '#4c1d95', c2: '#6d28d9', ring: '#c4b5fd' },
  };
  const p = paletteMap[deptKey] ?? { c1: '#1e293b', c2: '#334155', ring: '#94a3b8' };
  const initials = escHtml(initialsFromName(name));

  return `<svg viewBox="0 0 64 64" width="44" height="44" role="img" aria-label="${escHtml(name)} (${escHtml(department)})">
    <defs>
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${p.c1}" />
        <stop offset="100%" stop-color="${p.c2}" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#${gid})" />
    <rect x="4" y="4" width="56" height="56" rx="14" fill="none" stroke="${p.ring}" stroke-opacity="0.45" stroke-width="1.5" />
    <text x="32" y="39" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="21" font-weight="800" fill="#ffffff" letter-spacing="0.5">${initials}</text>
  </svg>`;
}

/**
 * Render an executive department header banner for Corporate HR intranet views.
 */
export function renderDepartmentBanner(department: string): string {
  const seed = hashSeed(`dept:${department}`);
  const gid = safeId('dept-bn', seed);
  const label = escHtml(truncateLabel(department, 26));
  return `<svg viewBox="0 0 320 68" width="100%" height="68" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label} department banner">
    <defs>
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#0f172a" />
        <stop offset="100%" stop-color="#1e3a8a" />
      </linearGradient>
    </defs>
    <rect width="320" height="68" rx="8" fill="url(#${gid})" />
    <circle cx="290" cy="34" r="34" fill="#38bdf8" opacity="0.14" />
    <rect x="16" y="22" width="24" height="24" rx="6" fill="#38bdf8" opacity="0.22" stroke="#38bdf8" stroke-width="1.5" />
    <path d="M23 34 H33 M28 29 V39" stroke="#e0f2fe" stroke-width="2" stroke-linecap="round" />
    <text x="52" y="33" font-family="Inter,system-ui,sans-serif" font-size="13" font-weight="700" fill="#f8fafc">${label}</text>
    <text x="52" y="49" font-family="Inter,system-ui,sans-serif" font-size="9.5" fill="#93c5fd">Meridian Corp · Global Business Unit</text>
  </svg>`;
}

function renderCorporateProduct(
  name: string,
  category: string,
  variant: number,
  gid: string,
): string {
  const catLabel = escHtml(truncateLabel(category.toUpperCase(), 18));
  const titleLabel = escHtml(truncateLabel(name, 22));
  const accent = variant % 2 === 0 ? '#2563eb' : '#0f766e';
  return `<svg viewBox="0 0 320 180" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${escHtml(name)} — ${escHtml(category)}">
    <defs>
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#f8fafc" />
        <stop offset="100%" stop-color="#e2e8f0" />
      </linearGradient>
    </defs>
    <rect width="320" height="180" fill="url(#${gid})" />
    <rect x="92" y="38" width="136" height="94" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="2" />
    <rect x="92" y="38" width="136" height="24" rx="10" fill="#0f172a" />
    <circle cx="122" cy="92" r="18" fill="${accent}" opacity="0.16" stroke="${accent}" stroke-width="2" />
    <text x="122" y="97" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="12" font-weight="800" fill="${accent}">${escHtml(initialsFromName(name))}</text>
    <rect x="150" y="78" width="60" height="8" rx="4" fill="#334155" />
    <rect x="150" y="92" width="44" height="6" rx="3" fill="#94a3b8" />
    <rect x="150" y="104" width="52" height="6" rx="3" fill="${accent}" opacity="0.5" />
    <rect x="14" y="14" width="114" height="20" rx="10" fill="#0f172a" />
    <text x="24" y="27.5" font-family="Inter,system-ui,sans-serif" font-size="9" font-weight="700" fill="#f8fafc">${catLabel}</text>
    <text x="160" y="160" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="11" font-weight="700" fill="#0f172a">${titleLabel}</text>
  </svg>`;
}

/**
 * Generate bespoke procedural SVG product artwork matched to each of the 7 commercial themes.
 */
export function renderProductArt(
  themeId: string,
  productName: string,
  category: string,
  index = 0,
): string {
  const key = themeId.trim().toLowerCase();
  const seed = hashSeed(`${key}:${productName}:${category}:${index}`);
  const variant = Math.abs(index) + (seed % 7);
  const gid = safeId(`art-${key.replace(/[^a-z0-9]/g, '') || 'shop'}`, seed);

  switch (key) {
    case 'minimart':
      return renderMinimartProduct(productName, category, variant, gid);
    case 'volttech':
      return renderVolttechProduct(productName, category, variant, gid);
    case 'fashion':
      return renderFashionProduct(productName, category, variant, gid);
    case 'bookstore':
      return renderBookstoreProduct(productName, category, variant, gid);
    case 'marketplace':
      return renderMarketplaceProduct(productName, category, variant, gid);
    case 'pulseblog':
      return renderBlogCover(productName, category, index);
    case 'corporate':
      return renderCorporateProduct(productName, category, variant, gid);
    default:
      return renderMinimartProduct(productName, category, variant, gid);
  }
}

/**
 * Generate a bespoke hero illustration banner for any of the 7 themes.
 */
export function renderHeroIllustration(themeId: string): string {
  const key = themeId.trim().toLowerCase();
  const gid = safeId(`hero-${key.replace(/[^a-z0-9]/g, '') || 'shop'}`, hashSeed(key));

  if (key === 'volttech') {
    return `<svg viewBox="0 0 280 120" width="240" height="104" role="img" aria-label="VoltTech hardware illustration">
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#090d16" />
          <stop offset="100%" stop-color="#172554" />
        </linearGradient>
      </defs>
      <rect width="280" height="120" rx="14" fill="url(#${gid})" />
      <path d="M22 86 L68 58 L114 74 L164 40 L212 62 L258 30" fill="none" stroke="#22d3ee" stroke-width="2.5" stroke-linecap="round" />
      <circle cx="164" cy="40" r="6" fill="#22d3ee" />
      <circle cx="258" cy="30" r="5" fill="#38bdf8" />
      <rect x="20" y="20" width="96" height="18" rx="4" fill="#0f172a" stroke="#22d3ee" stroke-opacity="0.5" />
      <text x="30" y="32" font-family="ui-monospace,Menlo,monospace" font-size="9" font-weight="700" fill="#22d3ee">PRO HARDWARE</text>
    </svg>`;
  }

  if (key === 'fashion') {
    return `<svg viewBox="0 0 280 120" width="240" height="104" role="img" aria-label="Atelier editorial illustration">
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#faf8f5" />
          <stop offset="100%" stop-color="#e7ded1" />
        </linearGradient>
      </defs>
      <rect width="280" height="120" rx="14" fill="url(#${gid})" stroke="#d6ccc2" />
      <rect x="14" y="14" width="252" height="92" fill="none" stroke="#1c1917" stroke-opacity="0.22" />
      <circle cx="212" cy="60" r="30" fill="#7c2d12" opacity="0.14" />
      <path d="M196 90 L212 32 L228 90 Z" fill="#1c1917" opacity="0.85" />
      <text x="28" y="54" font-family="Georgia,serif" font-size="15" font-weight="700" fill="#1c1917">Editorial</text>
      <text x="28" y="74" font-family="Inter,system-ui,sans-serif" font-size="10" letter-spacing="2" fill="#78716c">NEW COLLECTION</text>
    </svg>`;
  }

  if (key === 'bookstore') {
    return `<svg viewBox="0 0 280 120" width="240" height="104" role="img" aria-label="Curated library illustration">
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fbf7ef" />
          <stop offset="100%" stop-color="#ede0c8" />
        </linearGradient>
      </defs>
      <rect width="280" height="120" rx="14" fill="url(#${gid})" stroke="#d6c5a9" />
      <rect x="34" y="30" width="24" height="72" rx="3" fill="#1e3a5f" />
      <rect x="62" y="22" width="26" height="80" rx="3" fill="#5b1e2d" />
      <rect x="92" y="36" width="22" height="66" rx="3" fill="#1b4332" />
      <rect x="120" y="28" width="26" height="74" rx="3" fill="#78350f" transform="rotate(-7 133 65)" />
      <line x1="20" y1="102" x2="260" y2="102" stroke="#78350f" stroke-width="3" />
      <text x="166" y="56" font-family="Georgia,serif" font-size="13" font-weight="700" fill="#292524">First Editions</text>
      <text x="166" y="74" font-family="Inter,system-ui,sans-serif" font-size="9.5" fill="#78716c">Curated Reading</text>
    </svg>`;
  }

  if (key === 'marketplace') {
    return `<svg viewBox="0 0 280 120" width="240" height="104" role="img" aria-label="B2B logistics illustration">
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0f172a" />
          <stop offset="100%" stop-color="#334155" />
        </linearGradient>
      </defs>
      <rect width="280" height="120" rx="14" fill="url(#${gid})" />
      <polygon points="74,28 118,50 74,72 30,50" fill="#f8fafc" />
      <polygon points="30,50 74,72 74,102 30,80" fill="#cbd5e1" />
      <polygon points="118,50 74,72 74,102 118,80" fill="#94a3b8" />
      <rect x="140" y="34" width="114" height="16" rx="4" fill="#d97706" />
      <text x="150" y="45.5" font-family="ui-monospace,Menlo,monospace" font-size="9" font-weight="700" fill="#0f172a">B2B PROCUREMENT</text>
      <text x="140" y="72" font-family="Inter,system-ui,sans-serif" font-size="11" font-weight="600" fill="#e2e8f0">Verified Suppliers</text>
      <text x="140" y="88" font-family="Inter,system-ui,sans-serif" font-size="9.5" fill="#94a3b8">Net-30 Bulk Logistics</text>
    </svg>`;
  }

  if (key === 'pulseblog') {
    return `<svg viewBox="0 0 280 120" width="240" height="104" role="img" aria-label="PulseBlog editorial dispatch">
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0f172a" />
          <stop offset="100%" stop-color="#312e81" />
        </linearGradient>
      </defs>
      <rect width="280" height="120" rx="14" fill="url(#${gid})" />
      <circle cx="222" cy="60" r="34" fill="#38bdf8" opacity="0.18" />
      <path d="M204 60 H214 L220 42 L228 76 L234 60 H244" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
      <text x="22" y="48" font-family="Inter,system-ui,sans-serif" font-size="14" font-weight="800" fill="#ffffff">Pulse Dispatch</text>
      <text x="22" y="68" font-family="Inter,system-ui,sans-serif" font-size="10" fill="#cbd5e1">Engineering &amp; Research</text>
    </svg>`;
  }

  if (key === 'corporate') {
    return `<svg viewBox="0 0 280 120" width="240" height="104" role="img" aria-label="Corporate intranet workspace">
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0f172a" />
          <stop offset="100%" stop-color="#1e40af" />
        </linearGradient>
      </defs>
      <rect width="280" height="120" rx="14" fill="url(#${gid})" />
      <rect x="20" y="24" width="44" height="44" rx="10" fill="#38bdf8" opacity="0.22" stroke="#60a5fa" stroke-width="1.5" />
      <path d="M33 46 L40 53 L53 38" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
      <text x="78" y="44" font-family="Inter,system-ui,sans-serif" font-size="13" font-weight="700" fill="#ffffff">Employee Hub</text>
      <text x="78" y="62" font-family="Inter,system-ui,sans-serif" font-size="9.5" fill="#bfdbfe">People Ops · Payroll · SSO</text>
      <rect x="20" y="84" width="240" height="14" rx="7" fill="#ffffff" opacity="0.14" />
      <rect x="20" y="84" width="168" height="14" rx="7" fill="#38bdf8" opacity="0.7" />
    </svg>`;
  }

  // Default: minimart
  return `<svg viewBox="0 0 280 120" width="240" height="104" role="img" aria-label="MiniMart fresh delivery illustration">
    <defs>
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fff7ed" />
        <stop offset="100%" stop-color="#fed7aa" />
      </linearGradient>
    </defs>
    <rect width="280" height="120" rx="14" fill="url(#${gid})" stroke="#fdba74" />
    <circle cx="58" cy="60" r="28" fill="#ea580c" opacity="0.16" />
    <circle cx="58" cy="60" r="16" fill="#ea580c" />
    <path d="M58 40 C66 32 76 34 76 42 C68 46 62 44 58 40 Z" fill="#16a34a" />
    <text x="104" y="52" font-family="Georgia,serif" font-size="14" font-weight="700" fill="#7c2d12">2-Hour Express</text>
    <text x="104" y="72" font-family="Inter,system-ui,sans-serif" font-size="10" fill="#9a3412">Farm-Fresh Daily Essentials</text>
  </svg>`;
}
