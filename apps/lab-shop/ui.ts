import type { ThemeTokens } from './themes/tokens.ts';

export function escHtml(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export interface LayoutOpts {
  basePath: string;
  labId: string;
  labTitle: string;
  topicLabel: string;
  theme: ThemeTokens;
  actor: { id: number; username: string; display: string; role: string; balance?: number } | null;
  activeNav: string;
  extraNav?: { href: string; label: string; key: string }[];
  body: string;
  portalOrigin?: string;
}

export function renderThemeCss(theme: ThemeTokens): string {
  return `:root {
  --bg: ${theme.bg};
  --fg: ${theme.fg};
  --accent: ${theme.accent};
  --font: ${theme.font};
  --surface: #ffffff;
  --surface-2: rgba(15, 23, 42, 0.04);
  --border: rgba(15, 23, 42, 0.12);
  --muted: rgba(15, 23, 42, 0.62);
  --ok: #15803d;
  --warn: #b45309;
  --err: #b91c1c;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--fg);
  font-family: var(--font);
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
.academy-bar {
  background: #0f172a;
  color: #e2e8f0;
  font-family: Inter, system-ui, -apple-system, sans-serif;
  font-size: 0.8125rem;
  border-bottom: 2px solid var(--accent);
}
.academy-bar-inner {
  max-width: 1120px;
  margin: 0 auto;
  padding: 0.55rem 1.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}
.academy-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  background: rgba(255,255,255,0.08);
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  font-weight: 600;
  color: #f8fafc;
}
.academy-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #22c55e;
  display: inline-block;
}
.academy-actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.academy-actions a, .academy-actions button {
  color: #cbd5e1;
  background: rgba(255,255,255,0.08);
  border: 1px solid rgba(255,255,255,0.16);
  border-radius: 6px;
  padding: 0.28rem 0.65rem;
  font-size: 0.78rem;
  font-weight: 500;
  cursor: pointer;
  font-family: inherit;
}
.academy-actions a:hover, .academy-actions button:hover {
  background: rgba(255,255,255,0.16);
  color: #fff;
  text-decoration: none;
}
.store-header {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 20;
}
.store-header-inner {
  max-width: 1120px;
  margin: 0 auto;
  padding: 0.9rem 1.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.25rem;
  flex-wrap: wrap;
}
.brand-lockup {
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
  color: var(--fg);
  font-weight: 700;
  font-size: 1.2rem;
  letter-spacing: -0.02em;
}
.brand-lockup:hover { text-decoration: none; }
.brand-mark {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: var(--accent);
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: Inter, system-ui, sans-serif;
  font-weight: 800;
  font-size: 0.95rem;
}
.store-nav {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex-wrap: wrap;
  font-family: Inter, system-ui, sans-serif;
  font-size: 0.9rem;
}
.store-nav a {
  color: var(--fg);
  padding: 0.42rem 0.75rem;
  border-radius: 7px;
  font-weight: 500;
}
.store-nav a:hover, .store-nav a.active {
  background: var(--surface-2);
  color: var(--accent);
  text-decoration: none;
}
.user-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.3rem 0.7rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  font-family: Inter, system-ui, sans-serif;
  font-size: 0.82rem;
  background: var(--surface-2);
}
.container {
  max-width: 1120px;
  margin: 0 auto;
  padding: 1.75rem 1.25rem 3.5rem;
}
.hero {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 1.75rem 2rem;
  margin-bottom: 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.5rem;
  flex-wrap: wrap;
}
.hero h1 {
  margin: 0 0 0.35rem;
  font-size: 1.75rem;
  line-height: 1.2;
}
.hero p {
  margin: 0;
  color: var(--muted);
  max-width: 56ch;
}
.search-bar {
  display: flex;
  gap: 0.5rem;
  min-width: 280px;
  flex: 1;
  max-width: 420px;
}
.search-bar input {
  flex: 1;
  padding: 0.58rem 0.85rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.92rem;
  background: var(--bg);
  color: var(--fg);
}
.cats {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 1.4rem;
  font-family: Inter, system-ui, sans-serif;
}
.cat-pill {
  padding: 0.4rem 0.9rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--fg);
  font-size: 0.86rem;
  font-weight: 500;
}
.cat-pill.active, .cat-pill:hover {
  background: var(--accent);
  color: #fff;
  border-color: var(--accent);
  text-decoration: none;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(245px, 1fr));
  gap: 1.25rem;
}
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}
.card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(15,23,42,0.08);
}
.card-art {
  height: 150px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, rgba(15,23,42,0.03), rgba(15,23,42,0.07));
  border-bottom: 1px solid var(--border);
}
.card-body {
  padding: 1rem 1.1rem 1.15rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  flex: 1;
}
.card-cat {
  font-family: Inter, system-ui, sans-serif;
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--accent);
  font-weight: 700;
}
.card-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
}
.card-desc {
  margin: 0;
  font-size: 0.88rem;
  color: var(--muted);
  flex: 1;
}
.card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 0.5rem;
  padding-top: 0.65rem;
  border-top: 1px solid var(--border);
}
.price {
  font-family: Inter, system-ui, sans-serif;
  font-weight: 700;
  font-size: 1.08rem;
}
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  background: var(--accent);
  color: #fff;
  border: 1px solid var(--accent);
  border-radius: 8px;
  padding: 0.5rem 0.95rem;
  font-family: Inter, system-ui, sans-serif;
  font-size: 0.87rem;
  font-weight: 600;
  cursor: pointer;
}
.btn:hover { opacity: 0.92; text-decoration: none; color: #fff; }
.btn-secondary {
  background: var(--surface);
  color: var(--fg);
  border: 1px solid var(--border);
}
.btn-secondary:hover { background: var(--surface-2); color: var(--fg); }
.panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 1.35rem 1.5rem;
  margin-bottom: 1.25rem;
}
.panel h2 { margin-top: 0; font-size: 1.25rem; }
.form-row {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin-bottom: 0.9rem;
}
.form-row label {
  font-family: Inter, system-ui, sans-serif;
  font-size: 0.84rem;
  font-weight: 600;
}
.form-row input, .form-row textarea, .form-row select {
  padding: 0.58rem 0.78rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.92rem;
  font-family: inherit;
  background: var(--bg);
  color: var(--fg);
}
.table {
  width: 100%;
  border-collapse: collapse;
  font-family: Inter, system-ui, sans-serif;
  font-size: 0.9rem;
}
.table th, .table td {
  text-align: left;
  padding: 0.7rem 0.85rem;
  border-bottom: 1px solid var(--border);
}
.table th {
  font-size: 0.76rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}
.badge {
  display: inline-block;
  padding: 0.18rem 0.55rem;
  border-radius: 999px;
  font-family: Inter, system-ui, sans-serif;
  font-size: 0.75rem;
  font-weight: 600;
  background: var(--surface-2);
  border: 1px solid var(--border);
}
.badge-ok { background: #dcfce7; color: #166534; border-color: #86efac; }
.badge-warn { background: #fef3c7; color: #92400e; border-color: #fcd34d; }
.badge-flag {
  background: #0f172a;
  color: #4ade80;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  padding: 0.45rem 0.75rem;
  border-radius: 8px;
  display: inline-block;
  word-break: break-all;
}
.alert {
  padding: 0.85rem 1rem;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--surface-2);
  margin-bottom: 1rem;
  font-family: Inter, system-ui, sans-serif;
  font-size: 0.9rem;
}
.alert-ok { background: #ecfdf5; border-color: #6ee7b7; color: #065f46; }
.alert-err { background: #fef2f2; border-color: #fca5a5; color: #991b1b; }
pre.code {
  background: #0f172a;
  color: #e2e8f0;
  padding: 0.95rem 1.1rem;
  border-radius: 9px;
  overflow: auto;
  font-size: 0.84rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.two-col {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 1.25rem;
}
.store-footer {
  border-top: 1px solid var(--border);
  padding: 1.5rem 1.25rem;
  text-align: center;
  font-family: Inter, system-ui, sans-serif;
  font-size: 0.82rem;
  color: var(--muted);
}
`;
}

export function productSvg(id: number, accent: string, category: string): string {
  const icons = [
    `<rect x="26" y="20" width="44" height="54" rx="8" fill="${accent}" opacity="0.16" stroke="${accent}" stroke-width="2.5"/><path d="M36 36h24M36 46h18M36 56h12" stroke="${accent}" stroke-width="2.5" stroke-linecap="round"/>`,
    `<circle cx="48" cy="46" r="24" fill="${accent}" opacity="0.15" stroke="${accent}" stroke-width="2.5"/><path d="M38 46l7 7 14-14" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path d="M22 36l26-14 26 14v24L48 74 22 60V36z" fill="${accent}" opacity="0.14" stroke="${accent}" stroke-width="2.5" stroke-linejoin="round"/><path d="M22 36l26 14 26-14M48 50v24" stroke="${accent}" stroke-width="2.2"/>`,
    `<rect x="20" y="28" width="56" height="38" rx="6" fill="${accent}" opacity="0.15" stroke="${accent}" stroke-width="2.5"/><circle cx="38" cy="47" r="7" fill="${accent}"/><path d="M52 42h16M52 52h12" stroke="${accent}" stroke-width="2.5" stroke-linecap="round"/>`,
  ];
  const glyph = icons[Math.abs(id) % icons.length];
  return `<svg width="96" height="96" viewBox="0 0 96 96" role="img" aria-label="${escHtml(category)}">${glyph}</svg>`;
}

export function renderPage(opts: LayoutOpts): string {
  const bp = opts.basePath;
  const portalUrl = opts.portalOrigin ?? 'http://localhost:3001';
  const initials = opts.theme.brand
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navItems = [
    { href: `${bp}/`, label: 'Home', key: 'home' },
    { href: `${bp}/orders`, label: 'Orders', key: 'orders' },
    ...(opts.extraNav ?? []),
    { href: `${bp}/account`, label: opts.actor ? 'My Account' : 'Sign In', key: 'account' },
  ];

  const navHtml = navItems
    .map(
      (n) =>
        `<a href="${escHtml(n.href)}" class="${opts.activeNav === n.key ? 'active' : ''}">${escHtml(n.label)}</a>`,
    )
    .join('');

  const actorChip = opts.actor
    ? `<span class="user-chip"><strong>${escHtml(opts.actor.display)}</strong> (${escHtml(opts.actor.role)})${typeof opts.actor.balance === 'number' ? ` · ${fmtPrice(opts.actor.balance)}` : ''}</span>`
    : `<a class="btn" href="${escHtml(bp)}/account">Sign In</a>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(opts.theme.brand)} — ${escHtml(opts.labTitle)}</title>
  <link rel="stylesheet" href="${escHtml(bp)}/theme.css" />
</head>
<body>
  <div class="academy-bar">
    <div class="academy-bar-inner">
      <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap">
        <span class="academy-pill"><span class="academy-dot"></span>Try2AT Live Lab</span>
        <span><strong>${escHtml(opts.labTitle)}</strong></span>
        <span style="opacity:0.7">· ${escHtml(opts.topicLabel)}</span>
      </div>
      <div class="academy-actions">
        <a href="${escHtml(portalUrl)}/labs/${escHtml(opts.labId)}" target="_blank" rel="noreferrer">Submit Flag ↗</a>
        <button type="button" id="try2at-reset-btn">Reset Lab</button>
      </div>
    </div>
  </div>

  <header class="store-header">
    <div class="store-header-inner">
      <a class="brand-lockup" href="${escHtml(bp)}/">
        <span class="brand-mark">${escHtml(initials)}</span>
        <span>${escHtml(opts.theme.brand)}</span>
      </a>
      <nav class="store-nav" aria-label="Store navigation">
        ${navHtml}
      </nav>
      <div>${actorChip}</div>
    </div>
  </header>

  <main class="container">
    ${opts.body}
  </main>

  <footer class="store-footer">
    ${escHtml(opts.theme.brand)} · Interactive sandbox instance for Try2AT Web Security Academy (${escHtml(opts.labId)})
  </footer>

  <script>
    (function(){
      var btn = document.getElementById('try2at-reset-btn');
      if (!btn) return;
      btn.addEventListener('click', async function(){
        btn.disabled = true;
        btn.textContent = 'Resetting...';
        try {
          await fetch('${escHtml(bp)}/api/reset', { method: 'POST' });
          window.location.href = '${escHtml(bp)}/';
        } finally {
          btn.disabled = false;
          btn.textContent = 'Reset Lab';
        }
      });
    })();
  </script>
</body>
</html>`;
}
