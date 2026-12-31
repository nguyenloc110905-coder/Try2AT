import { GATE_SCRIPT } from './gate-script.ts';
import {
  DEFAULT_FONT_SCALE,
  DEFAULT_RADIUS,
  DEFAULT_SPACE,
  DEFAULT_SURFACE,
  type ThemeTokens,
} from './themes/tokens.ts';

export function escHtml(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hasControlOrSpace(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return true;
  }
  return false;
}

function isSafeDrawerHref(rawHref: string): boolean {
  const href = rawHref.trim();
  if (!href || hasControlOrSpace(href)) return false;
  if (href.startsWith('/') && !href.startsWith('//')) return true;
  if (/^https?:\/\//i.test(href)) {
    try {
      const parsed = new URL(href);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }
  return false;
}

function formatDrawerInlineSegment(escapedSegment: string): string {
  // Unescape markdown escaped currency / emphasis markers (e.g. `\$` -> `$`)
  let out = escapedSegment.replace(/\\([$*_`\\])/g, '$1');

  // Safe Markdown links [label](url)
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (full, label: string, rawUrl: string) => {
    const decodedAmpUrl = rawUrl.replace(/&amp;/g, '&');
    if (!isSafeDrawerHref(decodedAmpUrl)) return full;
    const isExt = /^https?:\/\//i.test(decodedAmpUrl);
    const attrs = isExt ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${escHtml(decodedAmpUrl)}"${attrs}>${label}</a>`;
  });

  // Bold (**text**)
  out = out.replace(/\*\*([^\s*](?:[^*]*?[^\s*])?)\*\*/g, '<strong>$1</strong>');

  // Italic (*text*)
  out = out.replace(/(^|[^*])\*([^\s*](?:[^*]*?[^\s*])?)\*(?!\*)/g, '$1<em>$2</em>');

  // Word-boundary italic (_text_) — never italicizes snake_case identifiers like internal_draft
  out = out.replace(
    /(^|[^A-Za-z0-9_])_([^\s_](?:[^_\n]*?[^\s_])?)_(?![A-Za-z0-9_])/g,
    '$1<em>$2</em>',
  );

  return out;
}

function formatDrawerInlineHtml(rawText: string): string {
  // 1. Escape ALL raw HTML first so no tag/script/handler can ever be injected
  const escaped = escHtml(rawText);

  // 2. Split on inline `code` spans (odd indices are code spans, even indices are formatted text)
  const parts = escaped.split(/(`[^`\n]+`)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1 && part.startsWith('`') && part.endsWith('`')) {
        return `<code>${part.slice(1, -1)}</code>`;
      }
      return formatDrawerInlineSegment(part);
    })
    .join('');
}

/**
 * XSS-safe server-side Markdown-to-HTML converter for the Lab Guide drawer brief.
 * HTML-escapes all raw text before emitting headings, paragraphs, lists, code blocks,
 * bold, word-boundary italic, inline code, and safe links.
 */
export function renderBriefMarkdownHtml(markdown: string): string {
  const lines = String(markdown ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n');
  const htmlParts: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i]!.trim().startsWith('```')) {
        codeLines.push(lines[i]!);
        i += 1;
      }
      if (i < lines.length && lines[i]!.trim().startsWith('```')) i += 1;
      htmlParts.push(`<pre class="drawer-pre"><code>${escHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    const heading = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (heading) {
      const level = heading[1]!.length;
      const tag = level === 1 ? 'h3' : level === 2 ? 'h4' : 'h5';
      htmlParts.push(`<${tag}>${formatDrawerInlineHtml(heading[2]!.trim())}</${tag}>`);
      i += 1;
      continue;
    }

    if (/^\s*[-*]\s+(.+)$/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^\s*[-*]\s+(.+)$/.exec(lines[i]!);
        if (!m) break;
        items.push(`<li>${formatDrawerInlineHtml(m[1]!.trim())}</li>`);
        i += 1;
      }
      htmlParts.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    if (/^\s*\d+\.\s+(.+)$/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^\s*\d+\.\s+(.+)$/.exec(lines[i]!);
        if (!m) break;
        items.push(`<li>${formatDrawerInlineHtml(m[1]!.trim())}</li>`);
        i += 1;
      }
      htmlParts.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i]!;
      const curTrim = cur.trim();
      if (
        !curTrim ||
        curTrim.startsWith('```') ||
        /^(#{1,3})\s+/.test(curTrim) ||
        /^\s*[-*]\s+/.test(cur) ||
        /^\s*\d+\.\s+/.test(cur)
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }
    if (paraLines.length > 0) {
      htmlParts.push(`<p>${formatDrawerInlineHtml(paraLines.join(' '))}</p>`);
    }
  }

  return htmlParts.join('');
}

export function fmtPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export interface LayoutOpts {
  basePath: string;
  labId: string;
  labTitle: string;
  topicLabel: string;
  examOnly?: boolean;
  capstone?: boolean;
  notesOwner?: string | null;
  theme: ThemeTokens;
  actor: { id: number; username: string; display: string; role: string; balance?: number } | null;
  activeNav: string;
  navItems?: { href: string; label: string; key: string }[];
  extraNav?: { href: string; label: string; key: string }[];
  body: string;
  portalOrigin?: string;
  solved?: boolean;
  solvedAt?: number | null;
  sessionExp?: number | null;
  difficulty?: string;
  briefSummary?: string;
  unreadEmails?: number;
  webhookCount?: number;
  oobCount?: number;
  cartCount?: number;
}

export function renderThemeCss(theme: ThemeTokens): string {
  const fs = theme.fontScale ?? DEFAULT_FONT_SCALE;
  const sp = theme.space ?? DEFAULT_SPACE;
  const rd = theme.radius ?? DEFAULT_RADIUS;
  const surface = theme.surface ?? DEFAULT_SURFACE.surface;
  const surfaceAlt = theme.surfaceAlt ?? DEFAULT_SURFACE.surfaceAlt;
  const border = theme.border ?? DEFAULT_SURFACE.border;
  const muted = theme.muted ?? DEFAULT_SURFACE.muted;
  return `:root {
  --bg: ${theme.bg};
  --fg: ${theme.fg};
  --accent: ${theme.accent};
  --font: ${theme.font};
  --surface: ${surface};
  --surface-2: ${surfaceAlt};
  --border: ${border};
  --muted: ${muted};
  --fs-sm: ${fs.sm};
  --fs-base: ${fs.base};
  --fs-lg: ${fs.lg};
  --fs-xl: ${fs.xl};
  --sp-xs: ${sp.xs};
  --sp-sm: ${sp.sm};
  --sp-md: ${sp.md};
  --sp-lg: ${sp.lg};
  --rd-sm: ${rd.sm};
  --rd-md: ${rd.md};
  --rd-lg: ${rd.lg};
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
  font-size: var(--fs-base);
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }

/* Academy Top Chrome */
.academy-bar {
  background: #0b1220;
  color: #e2e8f0;
  font-family: Inter, system-ui, -apple-system, sans-serif;
  font-size: 0.8125rem;
  border-bottom: 2px solid #f97316;
  position: relative;
  z-index: 40;
}
html.try2at-embedded .academy-bar {
  display: none !important;
}
html.try2at-embedded .store-header-inner {
  padding: 0.55rem 0.9rem;
  gap: 0.45rem 0.75rem;
  flex-wrap: wrap;
}
html.try2at-embedded .brand-lockup {
  font-size: 1.02rem;
  gap: 0.45rem;
}
html.try2at-embedded .store-nav {
  flex: 1 1 auto;
  min-width: 0;
  flex-wrap: wrap;
  gap: 0.2rem;
  font-size: 0.83rem;
}
html.try2at-embedded .store-nav a {
  flex-shrink: 0;
  padding: 0.3rem 0.54rem;
}
html.try2at-embedded .store-auth .btn {
  padding: 0.36rem 0.72rem;
  font-size: 0.8rem;
}
html.try2at-embedded .container {
  padding-top: 1rem;
}
.academy-bar-inner {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0.55rem 1.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  flex-wrap: wrap;
}
.academy-left {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  flex-wrap: wrap;
}
.academy-brand {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-weight: 800;
  color: #ffffff;
  letter-spacing: -0.01em;
}
.academy-emblem {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: linear-gradient(135deg, #f97316, #ea580c);
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.72rem;
  font-weight: 900;
}
.academy-back {
  color: #93c5fd;
  font-weight: 600;
  font-size: 0.79rem;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}
.academy-back:hover { color: #dbeafe; text-decoration: underline; }
.academy-sep { opacity: 0.35; }
.academy-status {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.22rem 0.65rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  transition: background 0.25s ease, color 0.25s ease, transform 0.25s ease;
}
.academy-status.unsolved {
  background: rgba(245, 158, 11, 0.18);
  color: #fcd34d;
  border: 1px solid rgba(245, 158, 11, 0.45);
}
.academy-status.solved {
  background: #10b981;
  color: #052e16;
  border: 1px solid #34d399;
  animation: try2at-pop 0.4s ease;
}
@keyframes try2at-pop {
  0% { transform: scale(0.92); }
  50% { transform: scale(1.08); }
  100% { transform: scale(1); }
}
.academy-ttl {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.2rem 0.58rem;
  border-radius: 999px;
  background: rgba(255,255,255,0.08);
  border: 1px solid rgba(255,255,255,0.14);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.74rem;
  color: #e2e8f0;
}
.academy-ttl.warn {
  background: rgba(245, 158, 11, 0.2);
  border-color: rgba(245, 158, 11, 0.5);
  color: #fde68a;
}
.academy-actions {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}
.academy-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  color: #e2e8f0;
  background: rgba(255,255,255,0.08);
  border: 1px solid rgba(255,255,255,0.18);
  border-radius: 6px;
  padding: 0.28rem 0.62rem;
  font-size: 0.77rem;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
  text-decoration: none;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.academy-btn:hover {
  background: rgba(255,255,255,0.18);
  color: #ffffff;
  text-decoration: none;
}
.academy-btn-primary {
  background: #f97316;
  border-color: #fb923c;
  color: #ffffff;
}
.academy-btn-primary:hover {
  background: #ea580c;
  color: #ffffff;
}
.academy-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 17px;
  height: 17px;
  padding: 0 0.32rem;
  border-radius: 999px;
  background: #ef4444;
  color: #ffffff;
  font-size: 0.68rem;
  font-weight: 800;
}
.academy-count.muted {
  background: rgba(255,255,255,0.2);
}

/* Celebration Banner */
.solved-banner {
  background: linear-gradient(90deg, #047857, #10b981);
  color: #ffffff;
  font-family: Inter, system-ui, -apple-system, sans-serif;
  border-bottom: 1px solid #059669;
  display: none;
}
.solved-banner.visible {
  display: block;
  animation: try2at-slide-down 0.3s ease;
}
@keyframes try2at-slide-down {
  from { opacity: 0; transform: translateY(-8px); }
  to { opacity: 1; transform: translateY(0); }
}
.solved-banner-inner {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0.72rem 1.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}
.solved-banner-title {
  font-weight: 800;
  font-size: 0.96rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.solved-banner a {
  color: #ffffff;
  font-weight: 700;
  text-decoration: underline;
  font-size: 0.86rem;
}

/* Slide-over Drawer */
.drawer-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.5);
  z-index: 90;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease;
}
.drawer-backdrop.open {
  opacity: 1;
  pointer-events: auto;
}
.academy-drawer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(440px, 94vw);
  background: #0f172a;
  color: #e2e8f0;
  z-index: 100;
  box-shadow: -12px 0 32px rgba(2, 6, 23, 0.45);
  transform: translateX(100%);
  visibility: hidden;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), visibility 0s 0.24s;
  display: flex;
  flex-direction: column;
  font-family: Inter, system-ui, -apple-system, sans-serif;
}
.academy-drawer.open {
  transform: translateX(0);
  visibility: visible;
  transition-delay: 0s;
}
.drawer-head {
  padding: 1rem 1.2rem;
  border-bottom: 1px solid rgba(255,255,255,0.1);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.drawer-head h2 {
  margin: 0;
  font-size: 1rem;
  color: #f8fafc;
}
.drawer-close {
  background: rgba(255,255,255,0.1);
  color: #e2e8f0;
  border: 1px solid rgba(255,255,255,0.16);
  border-radius: 6px;
  padding: 0.25rem 0.55rem;
  cursor: pointer;
  font-weight: 700;
}
.drawer-tabs {
  display: flex;
  border-bottom: 1px solid rgba(255,255,255,0.1);
  padding: 0 0.75rem;
  gap: 0.25rem;
}
.drawer-tab {
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: #94a3b8;
  padding: 0.65rem 0.8rem;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
}
.drawer-tab.active {
  color: #f8fafc;
  border-bottom-color: #f97316;
}
.drawer-body {
  padding: 1.15rem 1.2rem;
  overflow-y: auto;
  flex: 1;
}
.drawer-pane { display: none; }
.drawer-pane.active { display: block; }
.drawer-meta {
  display: flex;
  gap: 0.45rem;
  flex-wrap: wrap;
  margin-bottom: 0.85rem;
}
.drawer-chip {
  font-size: 0.72rem;
  font-weight: 700;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  background: rgba(255,255,255,0.09);
  color: #cbd5e1;
  border: 1px solid rgba(255,255,255,0.12);
}
.drawer-brief {
  background: rgba(255,255,255,0.04);
  border: 1px solid rgba(255,255,255,0.1);
  border-radius: 10px;
  padding: 0.9rem 1rem;
  font-size: 0.86rem;
  line-height: 1.6;
  color: #e2e8f0;
}
.drawer-brief h3, .drawer-brief h4, .drawer-brief h5 {
  margin: 0.85rem 0 0.4rem;
  color: #f8fafc;
  line-height: 1.3;
}
.drawer-brief h3:first-child, .drawer-brief h4:first-child, .drawer-brief h5:first-child, .drawer-brief p:first-child {
  margin-top: 0;
}
.drawer-brief p {
  margin: 0 0 0.65rem;
}
.drawer-brief p:last-child, .drawer-brief ul:last-child, .drawer-brief ol:last-child {
  margin-bottom: 0;
}
.drawer-brief ul, .drawer-brief ol {
  margin: 0 0 0.65rem;
  padding-left: 1.25rem;
}
.drawer-brief li {
  margin-bottom: 0.25rem;
}
.drawer-brief code {
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(255,255,255,0.14);
  border-radius: 4px;
  padding: 0.08rem 0.35rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.8em;
  color: #93c5fd;
}
.drawer-brief .drawer-pre {
  background: #020617;
  border: 1px solid rgba(255,255,255,0.14);
  border-radius: 8px;
  padding: 0.65rem 0.75rem;
  overflow-x: auto;
  margin: 0 0 0.7rem;
}
.drawer-brief .drawer-pre code {
  background: transparent;
  border: 0;
  padding: 0;
  color: #e2e8f0;
}
.drawer-brief a {
  color: #93c5fd;
  text-decoration: underline;
}
.drawer-input, .drawer-textarea {
  width: 100%;
  background: #020617;
  color: #f8fafc;
  border: 1px solid rgba(255,255,255,0.2);
  border-radius: 8px;
  padding: 0.6rem 0.75rem;
  font-size: 0.88rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.drawer-textarea {
  min-height: 220px;
  resize: vertical;
  font-family: Inter, system-ui, sans-serif;
  line-height: 1.5;
}
.drawer-feedback {
  margin-top: 0.75rem;
  padding: 0.65rem 0.8rem;
  border-radius: 8px;
  font-size: 0.84rem;
  display: none;
}
.drawer-feedback.ok {
  display: block;
  background: rgba(16, 185, 129, 0.18);
  border: 1px solid #34d399;
  color: #a7f3d0;
}
.drawer-feedback.err {
  display: block;
  background: rgba(239, 68, 68, 0.18);
  border: 1px solid #f87171;
  color: #fecaca;
}
.drawer-detected-flag {
  margin-top: 0.9rem;
  padding: 0.75rem;
  border-radius: 8px;
  background: rgba(16, 185, 129, 0.12);
  border: 1px dashed #34d399;
  font-size: 0.82rem;
}

/* Store Header & Layout */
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
  white-space: nowrap;
  flex-shrink: 0;
}
.brand-lockup:hover { text-decoration: none; }
.brand-mark {
  width: 34px;
  height: 34px;
  border-radius: var(--rd-md);
  background: var(--accent);
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: Inter, system-ui, sans-serif;
  font-weight: 800;
  font-size: 0.95rem;
  overflow: hidden;
}
.brand-mark.has-svg {
  background: transparent;
}
.brand-mark svg {
  width: 34px;
  height: 34px;
  display: block;
}
.store-nav {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex: 1 1 auto;
  min-width: 0;
  flex-wrap: wrap;
  font-family: Inter, system-ui, sans-serif;
  font-size: 0.9rem;
}
.store-nav a {
  color: var(--fg);
  padding: 0.42rem 0.75rem;
  border-radius: 7px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  white-space: nowrap;
  flex-shrink: 0;
}
.store-auth {
  flex-shrink: 0;
  white-space: nowrap;
  max-width: 100%;
}
@media (max-width: 900px) {
  .store-header-inner {
    padding: 0.6rem 0.9rem;
    gap: 0.5rem 0.7rem;
    flex-wrap: wrap;
  }
  .brand-lockup {
    font-size: 1.02rem;
  }
  .store-nav {
    flex: 1 1 auto;
    min-width: 0;
    flex-wrap: wrap;
    gap: 0.2rem;
    font-size: 0.83rem;
  }
  .store-nav a {
    flex-shrink: 0;
    padding: 0.3rem 0.54rem;
  }
  .store-auth .btn {
    padding: 0.36rem 0.72rem;
    font-size: 0.8rem;
  }
}
@media (max-width: 760px) {
  .store-header-inner,
  html.try2at-embedded .store-header-inner {
    padding: 0.55rem 0.85rem;
    gap: 0.45rem 0.65rem;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
  }
  .brand-lockup,
  html.try2at-embedded .brand-lockup {
    order: 1;
    font-size: 1rem;
    gap: 0.45rem;
  }
  .store-auth,
  html.try2at-embedded .store-auth {
    order: 2;
    margin-left: auto;
    max-width: 100%;
  }
  .store-auth .user-chip,
  html.try2at-embedded .store-auth .user-chip {
    padding: 0.24rem 0.56rem;
    font-size: 0.76rem;
    max-width: 100%;
  }
  .store-nav,
  html.try2at-embedded .store-nav {
    order: 3;
    flex: 1 0 100%;
    width: 100%;
    min-width: 0;
    flex-wrap: wrap;
    overflow-x: visible;
    gap: 0.2rem 0.3rem;
    padding-top: 0.45rem;
    border-top: 1px solid var(--border);
    font-size: 0.82rem;
  }
  .store-nav a,
  html.try2at-embedded .store-nav a {
    flex-shrink: 0;
    padding: 0.28rem 0.54rem;
  }
}
.nav-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 19px;
  height: 19px;
  padding: 0 0.35rem;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
  font-size: 0.7rem;
  font-weight: 800;
  line-height: 1;
}
.hero-content {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  min-width: 0;
  width: 100%;
}
.hero-visual {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  max-width: 240px;
}
.hero-visual svg {
  width: 100%;
  max-width: 240px;
  height: auto;
  border-radius: var(--rd-md);
  display: block;
}
.trust-bar {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 0.75rem;
  margin: 0 0 1.35rem;
  padding: 0.85rem 1.05rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--rd-lg);
  font-family: Inter, system-ui, sans-serif;
  font-size: 0.82rem;
}
.trust-item {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  color: var(--fg);
}
.trust-dot {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  color: var(--accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 0.78rem;
  flex-shrink: 0;
}
.trust-item small {
  display: block;
  color: var(--muted);
  font-size: 0.74rem;
}
.emp-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.emp-avatar svg {
  display: block;
  border-radius: 12px;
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
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.container {
  max-width: 1120px;
  margin: 0 auto;
  padding: 1.75rem 1.25rem 3.5rem;
}
.hero {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--rd-lg);
  padding: var(--sp-lg) calc(var(--sp-lg) * 1.25);
  margin-bottom: var(--sp-lg);
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--sp-lg);
}
@media (max-width: 760px) {
  .hero {
    grid-template-columns: 1fr;
  }
  .hero-visual {
    justify-content: flex-start;
  }
}
body[data-hero-layout='centered'] .hero {
  grid-template-columns: 1fr;
  justify-items: center;
  text-align: center;
}
body[data-hero-layout='editorial'] .hero {
  border-left: 4px solid var(--accent);
}
body[data-hero-layout='banner'] .hero {
  background: linear-gradient(135deg, var(--surface), var(--surface-2));
}
.hero h1 {
  margin: 0 0 0.35rem;
  font-size: var(--fs-xl);
  line-height: 1.2;
}
.hero p {
  margin: 0;
  color: var(--muted);
  max-width: 56ch;
}
.search-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  min-width: 0;
  max-width: 560px;
}
.search-bar input {
  flex: 1 1 180px;
  min-width: 0;
  padding: 0.58rem 0.85rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.92rem;
  background: var(--bg);
  color: var(--fg);
}
.search-bar select {
  flex: 0 1 auto;
  max-width: 100%;
  padding: 0.58rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.9rem;
  background: var(--bg);
  color: var(--fg);
}
.search-bar .btn {
  flex: 0 0 auto;
  white-space: nowrap;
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
  border-radius: var(--rd-lg);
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
  height: 168px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, rgba(15,23,42,0.03), rgba(15,23,42,0.07));
  border-bottom: 1px solid var(--border);
  overflow: hidden;
}
.card-art svg {
  width: 100%;
  height: 100%;
  display: block;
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
  border-radius: var(--rd-md);
  padding: var(--sp-sm) var(--sp-md);
  font-family: Inter, system-ui, sans-serif;
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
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
  border-radius: var(--rd-lg);
  padding: var(--sp-lg);
  margin-bottom: var(--sp-md);
}
.panel h2 { margin-top: 0; font-size: var(--fs-lg); }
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
  vertical-align: top;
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
.featured-post {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
  gap: 1.5rem;
  align-items: center;
  border-left: 4px solid var(--accent);
  overflow: hidden;
}
.featured-post > div {
  min-width: 0;
  overflow-wrap: anywhere;
}
@media (max-width: 760px) {
  .featured-post {
    grid-template-columns: minmax(0, 1fr);
  }
}
.two-col {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 1.25rem;
}
.store-footer {
  border-top: 1px solid var(--border);
  background: var(--surface);
  padding: 1.75rem 1.25rem;
  font-family: Inter, system-ui, sans-serif;
  font-size: 0.82rem;
  color: var(--muted);
}
.store-footer-inner {
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.store-footer-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}
.store-footer-badges {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.store-footer-badge {
  padding: 0.22rem 0.6rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface-2);
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--fg);
}
.store-footer-note {
  text-align: center;
  padding-top: 0.85rem;
  border-top: 1px solid var(--border);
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
  const isExamOnly = Boolean(opts.examOnly);
  const portalUrl =
    opts.portalOrigin ??
    process.env.PORTAL_URL ??
    process.env.WEB_ORIGIN ??
    'http://localhost:3001';
  const portalBackUrl = isExamOnly
    ? `${portalUrl.replace(/\/+$/, '')}/exam`
    : `${portalUrl.replace(/\/+$/, '')}/labs/${encodeURIComponent(opts.labId)}`;
  const portalBackLabel = isExamOnly ? '← Back to Exam Room' : '← Back to lab description';
  const hintsUrl =
    opts.capstone || isExamOnly
      ? portalBackUrl
      : `${portalBackUrl}?section=hints#progressive-hints`;
  const solved = Boolean(opts.solved);
  const unreadEmails = opts.unreadEmails ?? 0;
  const webhookCount = opts.webhookCount ?? opts.oobCount ?? 0;
  const difficulty = opts.difficulty ?? 'Blade';
  const briefSummary =
    opts.briefSummary?.trim() ||
    (isExamOnly
      ? `Inspect the assigned assessment target (${opts.theme.brand}), identify the security boundary weakness, and recover your tenant-isolated assessment flag.`
      : `Inspect the target application (${opts.theme.brand}), locate the weakness in the ${opts.topicLabel} flow, and recover your unique per-user flag.`);
  const sessionExp = typeof opts.sessionExp === 'number' ? opts.sessionExp : 0;

  const initials = opts.theme.brand
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navItems = opts.navItems ?? [
    { href: `${bp}/`, label: 'Home', key: 'home' },
    { href: `${bp}/cart`, label: 'Cart', key: 'cart' },
    { href: `${bp}/orders`, label: 'Orders', key: 'orders' },
    ...(opts.extraNav ?? []),
    ...(opts.actor ? [{ href: `${bp}/account`, label: 'My Account', key: 'account' }] : []),
  ];

  const cartCount = typeof opts.cartCount === 'number' && opts.cartCount > 0 ? opts.cartCount : 0;

  const navHtml = navItems
    .map((n) => {
      const pill =
        n.key === 'cart' && cartCount > 0
          ? ` <span class="nav-pill" id="try2at-cart-pill" aria-label="${cartCount} items in cart">${cartCount}</span>`
          : '';
      return `<a href="${escHtml(n.href)}" class="${opts.activeNav === n.key ? 'active' : ''}">${escHtml(n.label)}${pill}</a>`;
    })
    .join('');

  const actorChip = opts.actor
    ? `<span class="user-chip"><strong>${escHtml(opts.actor.display)}</strong> (${escHtml(opts.actor.role)})${typeof opts.actor.balance === 'number' ? ` · ${fmtPrice(opts.actor.balance)}` : ''}</span>`
    : `<a class="btn" href="${escHtml(bp)}/account">Sign In</a>`;

  const mailBadge =
    unreadEmails > 0
      ? `<span class="academy-count" id="try2at-mail-badge">${unreadEmails}</span>`
      : `<span class="academy-count muted" id="try2at-mail-badge" style="display:none">0</span>`;

  const webhookBadge =
    webhookCount > 0
      ? `<span class="academy-count" id="try2at-webhook-badge">${webhookCount}</span>`
      : `<span class="academy-count muted" id="try2at-webhook-badge" style="display:none">0</span>`;

  const safeBpJs = JSON.stringify(bp);
  const safeLabIdJs = JSON.stringify(isExamOnly ? 'exam-target' : opts.labId);
  const safeNotesOwnerJs = JSON.stringify(opts.notesOwner ?? null).replace(/</g, '\\u003c');
  const hasSafeLogoSvg =
    typeof opts.theme.logoSvg === 'string' &&
    opts.theme.logoSvg.trim().startsWith('<svg') &&
    opts.theme.logoSvg.trim().endsWith('</svg>') &&
    !/<script/i.test(opts.theme.logoSvg);
  const brandMarkHtml = hasSafeLogoSvg
    ? `<span class="brand-mark has-svg">${opts.theme.logoSvg!.trim()}</span>`
    : `<span class="brand-mark">${escHtml(initials)}</span>`;
  const pageTitle = isExamOnly
    ? `${opts.theme.brand} — Practical Assessment`
    : `${opts.theme.brand} — ${opts.labTitle}`;
  const drawerTitle = isExamOnly ? `${opts.theme.brand} — Assessment Guide` : opts.labTitle;
  const footerNote = isExamOnly
    ? (opts.theme.copy?.footerNote ??
      `${opts.theme.brand} · Isolated Practical Assessment Environment`)
    : (opts.theme.copy?.footerNote ??
      `${opts.theme.brand} · Interactive sandbox instance for Try2AT Web Security Academy (${opts.labId})`);
  const footerDisplay = isExamOnly
    ? footerNote
    : footerNote.includes(opts.labId)
      ? footerNote
      : `${footerNote} (${opts.labId})`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(pageTitle)}</title>
  <link rel="stylesheet" href="${escHtml(bp)}/theme.css" />
  <script>
    (function(){
      try {
        if (window.self !== window.top || window.location.search.indexOf('embed=1') !== -1) {
          document.documentElement.classList.add('try2at-embedded');
        }
      } catch (e) {
        document.documentElement.classList.add('try2at-embedded');
      }
    })();
  </script>
</head>
<body data-theme-id="${escHtml(opts.theme.id ?? 'custom')}" data-hero-layout="${escHtml(opts.theme.heroLayout ?? 'split')}">
  <script>${GATE_SCRIPT}</script>
  <div class="academy-bar"${isExamOnly ? '' : ` data-lab-id="${escHtml(opts.labId)}"`} data-solved="${solved ? '1' : '0'}" data-session-exp="${sessionExp}">
    <div class="academy-bar-inner">
      <div class="academy-left">
        <span class="academy-brand"><span class="academy-emblem">T2</span>Try2AT Academy</span>
        <a class="academy-back" href="${escHtml(portalBackUrl)}">${portalBackLabel}</a>
        <span class="academy-sep">|</span>
        <span id="try2at-status-pill" class="academy-status ${solved ? 'solved' : 'unsolved'}">${solved ? 'SOLVED ✓' : 'NOT SOLVED'}</span>
        <span id="try2at-ttl-pill" class="academy-ttl" title="Sandbox session time remaining">TTL --:--</span>
      </div>
      <div class="academy-actions">
        <a class="academy-btn" href="${escHtml(bp)}/sandbox">Response Sandbox</a>
        <a class="academy-btn" href="${escHtml(bp)}/mail">Email Client ${mailBadge}</a>
        <a class="academy-btn" href="${escHtml(bp)}/webhooks">Webhook Inspector ${webhookBadge}</a>
        <button type="button" class="academy-btn academy-btn-primary" id="try2at-drawer-toggle" aria-controls="try2at-drawer" aria-expanded="false">Lab Guide &amp; Verify</button>
        <button type="button" class="academy-btn" id="try2at-reset-btn">Reset Lab</button>
      </div>
    </div>
  </div>

  <div id="try2at-solved-banner" class="solved-banner ${solved ? 'visible' : ''}" role="status" aria-live="polite">
    <div class="solved-banner-inner">
      <div class="solved-banner-title">
        <span>✓</span>
        <span>${isExamOnly ? 'Token verified — submit it in the Exam Room to record this stage.' : 'Congratulations, you solved the lab! Your Try2AT page updates by itself.'}</span>
      </div>
      <div>
        <a href="${escHtml(portalBackUrl)}" target="_blank" rel="noreferrer">${isExamOnly ? 'Return to Exam Room ↗' : 'Open the lab page ↗'}</a>
      </div>
    </div>
  </div>

  <div id="try2at-drawer-backdrop" class="drawer-backdrop"></div>
  <aside id="try2at-drawer" class="academy-drawer" aria-label="Lab guide and tools" aria-hidden="true" inert>
    <div class="drawer-head">
      <h2>${escHtml(drawerTitle)}</h2>
      <button type="button" class="drawer-close" id="try2at-drawer-close" aria-label="Close drawer">✕</button>
    </div>
    <div class="drawer-tabs" role="tablist">
      <button type="button" class="drawer-tab active" data-tab="brief" role="tab">Lab Brief</button>
      <button type="button" class="drawer-tab" data-tab="flag" role="tab">Verify Token</button>
      <button type="button" class="drawer-tab" data-tab="notes" role="tab">Personal Notes</button>
    </div>
    <div class="drawer-body">
      <section class="drawer-pane active" data-pane="brief">
        <div class="drawer-meta">
          <span class="drawer-chip">${escHtml(difficulty)}</span>
          <span class="drawer-chip">${escHtml(isExamOnly ? 'Assessment Target' : opts.topicLabel)}</span>
          ${isExamOnly ? '<span class="drawer-chip">Exam Target</span>' : `<span class="drawer-chip">${escHtml(opts.labId)}</span>`}
        </div>
        <div class="drawer-brief">${renderBriefMarkdownHtml(briefSummary)}</div>
        <div style="margin-top:1rem;display:flex;gap:0.5rem;flex-wrap:wrap">
          <button type="button" class="academy-btn academy-btn-primary" data-jump-tab="flag">Submit Flag Now</button>
          <a class="academy-btn" href="${escHtml(hintsUrl)}" target="_blank" rel="noreferrer">${isExamOnly ? 'Back to Exam Room ↗' : opts.capstone ? 'Back to Lab Page ↗' : 'Open Hints on Portal ↗'}</a>
        </div>
      </section>

      <section class="drawer-pane" data-pane="flag">
        <p style="margin-top:0;font-size:0.85rem;color:#cbd5e1">${isExamOnly ? 'Check your recovered token here, then submit it in the Exam Room.' : 'The lab is marked solved as soon as your flag appears on a page. If you found it another way, enter it here.'}</p>
        <form id="try2at-flag-form">
          <label for="try2at-flag-input" style="display:block;font-size:0.78rem;font-weight:700;margin-bottom:0.35rem;color:#94a3b8">VERIFICATION TOKEN</label>
          <input id="try2at-flag-input" class="drawer-input" name="flag" placeholder="Enter recovered token..." autocomplete="off" required />
          <div style="margin-top:0.75rem;display:flex;gap:0.5rem;flex-wrap:wrap">
            <button type="submit" class="academy-btn academy-btn-primary" id="try2at-flag-submit">Verify Locally</button>
            <button type="button" class="academy-btn" id="try2at-copy-open-portal" data-portal-url="${escHtml(portalBackUrl)}">${isExamOnly ? 'Copy Flag &amp; Return to Exam Room ↗' : 'Copy Flag &amp; Open Portal Submit ↗'}</button>
          </div>
        </form>
        <div id="try2at-flag-feedback" class="drawer-feedback" role="alert"></div>
        <div id="try2at-detected-wrap" class="drawer-detected-flag" style="display:none">
          <div style="color:#a7f3d0;font-weight:700;margin-bottom:0.35rem">Flag detected on current page:</div>
          <code id="try2at-detected-code" style="display:block;word-break:break-all;margin-bottom:0.5rem;color:#f8fafc"></code>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap">
            <button type="button" class="academy-btn" id="try2at-copy-detected">Copy Flag</button>
            <button type="button" class="academy-btn academy-btn-primary" id="try2at-fill-detected">Fill &amp; Verify</button>
          </div>
        </div>
      </section>

      <section class="drawer-pane" data-pane="notes">
        <p style="margin-top:0;font-size:0.82rem;color:#94a3b8">Personal notes automatically saved per lab in your browser.</p>
        <textarea id="try2at-notes-area" class="drawer-textarea" placeholder="Record endpoints, HTTP requests, observations, and personal notes..."></textarea>
        <div style="margin-top:0.65rem;display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap">
          <span id="try2at-notes-status" role="status" aria-live="polite" style="font-size:0.76rem;color:#94a3b8">Saved locally</span>
          <div style="display:flex;gap:0.45rem">
            <button type="button" class="academy-btn" id="try2at-notes-copy">Copy Notes</button>
            <button type="button" class="academy-btn" id="try2at-notes-clear">Clear</button>
          </div>
        </div>
      </section>
    </div>
  </aside>

  <header class="store-header">
    <div class="store-header-inner">
      <a class="brand-lockup" href="${escHtml(bp)}/">
        ${brandMarkHtml}
        <span>${escHtml(opts.theme.brand)}</span>
      </a>
      <nav class="store-nav" aria-label="Store navigation">
        ${navHtml}
      </nav>
      <div class="store-auth">${actorChip}</div>
    </div>
  </header>

  <main class="container">
    ${opts.body}
  </main>

  <footer class="store-footer">
    <div class="store-footer-inner">
      <div class="store-footer-top">
        <div>
          <strong style="color:var(--fg)">${escHtml(opts.theme.brand)}</strong>
          <span> · ${escHtml(opts.theme.tagline)}</span>
        </div>
        <div class="store-footer-badges" aria-label="Storefront assurances">
          <span class="store-footer-badge">TLS Encrypted</span>
          <span class="store-footer-badge">Verified Merchant</span>
          <span class="store-footer-badge">Isolated Sandbox</span>
        </div>
      </div>
      <div class="store-footer-note">
        ${escHtml(footerDisplay)}
      </div>
    </div>
  </footer>

  <script>
    (function(){
      var bp = ${safeBpJs};
      var labId = ${safeLabIdJs};
      var notesOwner = ${safeNotesOwnerJs};
      var bar = document.querySelector('.academy-bar');
      var statusPill = document.getElementById('try2at-status-pill');
      var solvedBanner = document.getElementById('try2at-solved-banner');
      var ttlPill = document.getElementById('try2at-ttl-pill');
      var mailBadge = document.getElementById('try2at-mail-badge');
      var webhookBadge = document.getElementById('try2at-webhook-badge');
      var sessionExp = Number(bar && bar.getAttribute('data-session-exp')) || 0;

      function markSolvedUI() {
        if (bar) bar.setAttribute('data-solved', '1');
        if (statusPill) {
          statusPill.className = 'academy-status solved';
          statusPill.textContent = 'SOLVED \\u2713';
        }
        if (solvedBanner) solvedBanner.classList.add('visible');
      }

      function updateBadge(el, count) {
        if (!el) return;
        el.textContent = String(count);
        el.style.display = count > 0 ? 'inline-flex' : 'none';
        el.className = count > 0 ? 'academy-count' : 'academy-count muted';
      }

      function updateTtl() {
        if (!ttlPill) return;
        if (!sessionExp) {
          ttlPill.textContent = 'TTL active';
          return;
        }
        var rem = Math.max(0, Math.floor(sessionExp - Date.now() / 1000));
        if (rem <= 0) {
          ttlPill.textContent = 'TTL 00:00';
          ttlPill.classList.add('warn');
          return;
        }
        var m = String(Math.floor(rem / 60)).padStart(2, '0');
        var s = String(rem % 60).padStart(2, '0');
        ttlPill.textContent = 'TTL ' + m + ':' + s;
        if (rem < 300) ttlPill.classList.add('warn');
      }
      updateTtl();
      setInterval(updateTtl, 1000);

      // Hydrate live status for custom routes that render directly without passing counts/exp
      function syncStatus() {
        fetch(bp + '/api/status').then(function(r){ return r.ok ? r.json() : null; }).then(function(d){
          if (!d) return;
          if (d.solved) markSolvedUI();
          if (d.sessionExp) { sessionExp = d.sessionExp; updateTtl(); }
          if (typeof d.unreadEmails === 'number') updateBadge(mailBadge, d.unreadEmails);
          if (typeof d.webhookCount === 'number') updateBadge(webhookBadge, d.webhookCount);
          else if (typeof d.oobCount === 'number') updateBadge(webhookBadge, d.oobCount);
        }).catch(function(){});
      }
      function isUnsolved() {
        return !document.hidden && !(bar && bar.getAttribute('data-solved') === '1');
      }
      if (!sessionExp) syncStatus();
      // The answer that solves the lab is recorded just after this page was sent.
      setTimeout(function(){ if (isUnsolved()) syncStatus(); }, 1200);
      window.addEventListener('focus', function(){ if (isUnsolved()) syncStatus(); });
      setInterval(function(){ if (isUnsolved()) syncStatus(); }, 20000);

      // Reset Lab button
      var resetBtn = document.getElementById('try2at-reset-btn');
      if (resetBtn) {
        resetBtn.addEventListener('click', async function(){
          resetBtn.disabled = true;
          resetBtn.textContent = 'Resetting...';
          try {
            await fetch(bp + '/api/reset', { method: 'POST' });
            window.location.href = bp + '/';
          } finally {
            resetBtn.disabled = false;
            resetBtn.textContent = 'Reset Lab';
          }
        });
      }

      // Slide-over Drawer
      var drawer = document.getElementById('try2at-drawer');
      var backdrop = document.getElementById('try2at-drawer-backdrop');
      var toggleBtn = document.getElementById('try2at-drawer-toggle');
      var closeBtn = document.getElementById('try2at-drawer-close');

      function setDrawer(open) {
        if (!drawer || !backdrop) return;
        if (!open && drawer.contains(document.activeElement) && toggleBtn) toggleBtn.focus();
        drawer.classList.toggle('open', open);
        backdrop.classList.toggle('open', open);
        drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
        drawer.inert = !open;
        if (toggleBtn) toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      if (toggleBtn) toggleBtn.addEventListener('click', function(){ setDrawer(true); });
      if (closeBtn) closeBtn.addEventListener('click', function(){ setDrawer(false); });
      if (backdrop) backdrop.addEventListener('click', function(){ setDrawer(false); });
      document.addEventListener('keydown', function(ev){ if (ev.key === 'Escape') setDrawer(false); });

      function switchTab(name) {
        document.querySelectorAll('.drawer-tab').forEach(function(t){
          t.classList.toggle('active', t.getAttribute('data-tab') === name);
        });
        document.querySelectorAll('.drawer-pane').forEach(function(p){
          p.classList.toggle('active', p.getAttribute('data-pane') === name);
        });
      }
      document.querySelectorAll('.drawer-tab').forEach(function(t){
        t.addEventListener('click', function(){ switchTab(t.getAttribute('data-tab')); });
      });
      document.querySelectorAll('[data-jump-tab]').forEach(function(b){
        b.addEventListener('click', function(){ switchTab(b.getAttribute('data-jump-tab')); });
      });

      // Flag submission inside drawer
      var flagForm = document.getElementById('try2at-flag-form');
      var flagInput = document.getElementById('try2at-flag-input');
      var flagFeedback = document.getElementById('try2at-flag-feedback');
      var flagSubmitBtn = document.getElementById('try2at-flag-submit');
      var copyOpenPortalBtn = document.getElementById('try2at-copy-open-portal');
      var lastVerifiedFlag = '';

      async function submitFlagValue(val) {
        if (!flagFeedback || !flagSubmitBtn) return;
        flagSubmitBtn.disabled = true;
        flagFeedback.className = 'drawer-feedback';
        try {
          var res = await fetch(bp + '/api/submit-flag', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ flag: val })
          });
          var data = await res.json();
          if (data && data.correct) {
            lastVerifiedFlag = val;
            markSolvedUI();
            flagFeedback.className = 'drawer-feedback ok';
            flagFeedback.textContent = data.reported ? 'Correct. Your Try2AT page updates by itself.' : 'Token verified — submit it on Try2AT Portal to record it.';
            if (copyOpenPortalBtn) {
              copyOpenPortalBtn.classList.add('academy-btn-primary');
            }
          } else {
            flagFeedback.className = 'drawer-feedback err';
            flagFeedback.textContent = (data && data.message) || 'Incorrect flag. Keep investigating.';
          }
        } catch (err) {
          flagFeedback.className = 'drawer-feedback err';
          flagFeedback.textContent = 'Unable to verify flag right now.';
        } finally {
          flagSubmitBtn.disabled = false;
        }
      }

      if (flagForm && flagInput) {
        flagForm.addEventListener('submit', function(ev){
          ev.preventDefault();
          var v = flagInput.value.trim();
          if (v) submitFlagValue(v);
        });
      }

      if (copyOpenPortalBtn) {
        copyOpenPortalBtn.addEventListener('click', function(){
          var portalTarget = copyOpenPortalBtn.getAttribute('data-portal-url') || '';
          var candidate = (flagInput && flagInput.value.trim()) || lastVerifiedFlag || '';
          if (!candidate) {
            var detEl = document.getElementById('try2at-detected-code');
            candidate = (detEl && detEl.textContent && detEl.textContent.trim()) || '';
          }
          if (candidate) {
            copyText(candidate, copyOpenPortalBtn);
          }
          if (portalTarget) {
            window.open(portalTarget, '_blank', 'noopener,noreferrer');
          }
        });
      }

      // Copy helper for any .badge-flag on the page
      function copyText(text, btn, onFailure) {
        try {
          if (!navigator.clipboard || !navigator.clipboard.writeText) {
            if (onFailure) onFailure();
            return;
          }
          navigator.clipboard.writeText(text).then(function(){
            if (btn) {
              var orig = btn.textContent;
              btn.textContent = 'Copied!';
              setTimeout(function(){ btn.textContent = orig; }, 1200);
            }
          }).catch(function(){ if (onFailure) onFailure(); });
        } catch (e) {
          if (onFailure) onFailure();
        }
      }

      document.querySelectorAll('.try2at-copy-flag').forEach(function(btn){
        btn.addEventListener('click', function(){
          copyText(btn.getAttribute('data-flag') || '', btn);
        });
      });

      var flagEl = document.querySelector('.badge-flag');
      if (flagEl) {
        var foundFlag = (flagEl.textContent || '').trim();
        if (foundFlag.length > 8 && foundFlag.charAt(4) === '{' && foundFlag.charAt(foundFlag.length - 1) === '}') {
          if (!flagEl.nextElementSibling || !flagEl.nextElementSibling.classList.contains('try2at-copy-flag')) {
            var cBtn = document.createElement('button');
            cBtn.type = 'button';
            cBtn.className = 'btn btn-secondary try2at-copy-flag';
            cBtn.style.marginLeft = '0.5rem';
            cBtn.textContent = 'Copy Flag';
            cBtn.addEventListener('click', function(){ copyText(foundFlag, cBtn); });
            flagEl.insertAdjacentElement('afterend', cBtn);
          }
          var detWrap = document.getElementById('try2at-detected-wrap');
          var detCode = document.getElementById('try2at-detected-code');
          var detCopy = document.getElementById('try2at-copy-detected');
          var detFill = document.getElementById('try2at-fill-detected');
          if (detWrap && detCode) {
            detCode.textContent = foundFlag;
            detWrap.style.display = 'block';
          }
          if (detCopy) detCopy.addEventListener('click', function(){ copyText(foundFlag, detCopy); });
          if (detFill && flagInput) {
            detFill.addEventListener('click', function(){
              flagInput.value = foundFlag;
              submitFlagValue(foundFlag);
            });
          }
        }
      }

      // Scratchpad Notes persisted in localStorage
      // Legacy keys lacked an owner and cannot safely be assigned to an account.
      var notesKey = notesOwner ? 'try2at_notes_v2_' + encodeURIComponent(notesOwner) + '_' + encodeURIComponent(labId) : null;
      var notesArea = document.getElementById('try2at-notes-area');
      var notesStatus = document.getElementById('try2at-notes-status');
      var notesCopy = document.getElementById('try2at-notes-copy');
      var notesClear = document.getElementById('try2at-notes-clear');
      if (notesArea && !notesKey) {
        notesArea.disabled = true;
        if (notesCopy) notesCopy.disabled = true;
        if (notesClear) notesClear.disabled = true;
        if (notesStatus) notesStatus.textContent = 'Launch the lab to use personal notes.';
      }
      if (notesArea && notesKey) {
        try { notesArea.value = localStorage.getItem(notesKey) || ''; } catch(e) {}
        notesArea.addEventListener('input', function(){
          try {
            localStorage.setItem(notesKey, notesArea.value);
            if (notesStatus) notesStatus.textContent = 'Saved (' + notesArea.value.length + ' chars)';
          } catch(e) {}
        });
      }
      if (notesCopy && notesArea && notesKey) {
        notesCopy.addEventListener('click', function(){
          copyText(notesArea.value, notesCopy, function(){
            if (notesStatus) notesStatus.textContent = 'Could not copy notes. Select them and copy manually.';
          });
        });
      }
      if (notesClear && notesArea && notesKey) {
        notesClear.addEventListener('click', function(){
          notesArea.value = '';
          try { localStorage.removeItem(notesKey); } catch(e) {}
          if (notesStatus) notesStatus.textContent = 'Cleared';
        });
      }

      // Notify parent Split-Screen Workspace immediately on page load, form submit, and fetch activity
      function toRelativeLabPath(rawUrl) {
        var rel = '';
        if (typeof rawUrl === 'string' && rawUrl) {
          try {
            var u = new URL(rawUrl, window.location.origin);
            rel = u.pathname + u.search;
          } catch (e) {
            rel = rawUrl;
          }
        } else {
          rel = window.location.pathname + window.location.search;
        }
        if (bp && rel.indexOf(bp) === 0) {
          rel = rel.slice(bp.length) || '/';
        }
        return rel.charAt(0) === '/' ? rel : '/' + rel;
      }

      function notifyWorkspaceActivity(rawUrl) {
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage(
              { type: 'try2at:lab-activity', labId: labId, path: toRelativeLabPath(rawUrl) },
              '*'
            );
          }
        } catch (e) {}
      }

      notifyWorkspaceActivity();
      document.addEventListener('submit', function(){
        setTimeout(function(){ notifyWorkspaceActivity(); }, 60);
      }, true);
      if (typeof window.fetch === 'function') {
        var origFetch = window.fetch;
        window.fetch = function(input) {
          var urlStr = typeof input === 'string' ? input : (input && input.url ? input.url : '');
          var isNoise =
            urlStr.indexOf('/api/status') !== -1 || urlStr.indexOf('/api/traffic') !== -1;
          var promise = origFetch.apply(this, arguments);
          if (!isNoise && promise && typeof promise.then === 'function') {
            promise.then(
              function(){ notifyWorkspaceActivity(); },
              function(){ notifyWorkspaceActivity(); }
            );
          }
          return promise;
        };
      }
    })();
  </script>
</body>
</html>`;
}
