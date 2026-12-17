/**
 * @module apps/orchestrator/expired-page
 *
 * Clean, commercial-grade Expired Instance HTML page (`ORC-042`) rendered whenever
 * a learner visits a revoked, stopped, or expired lab instance URL.
 */
import { buildLabIsolationHeaders } from './isolation.ts';

export interface ExpiredPageOptions {
  portalUrl?: string;
  labId?: string;
  instanceId?: string;
  reason?: 'expired' | 'stopped' | 'maintenance' | 'not_found';
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizePortalUrl(raw?: string): string {
  if (!raw) return '/labs';
  try {
    const u = new URL(raw);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.toString().replace(/\/$/, '');
    }
  } catch {
    if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  }
  return '/labs';
}

export function getExpiredPageHeaders(): Record<string, string> {
  return {
    ...buildLabIsolationHeaders(),
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  };
}

/** Render a self-contained HTML page explaining instance expiry with a Portal launch button (`ORC-042`). */
export function renderExpiredInstancePage(opts: ExpiredPageOptions = {}): string {
  const portalBase = sanitizePortalUrl(opts.portalUrl);
  const launchHref =
    opts.labId && /^[a-z0-9-]+$/i.test(opts.labId)
      ? `${portalBase}${portalBase.endsWith('/labs') ? '' : '/labs'}/${encodeURIComponent(opts.labId)}`
      : `${portalBase}${portalBase.endsWith('/labs') ? '' : '/labs'}`;
  const homeHref = portalBase.startsWith('http') ? `${portalBase}/home` : '/home';

  const heading =
    opts.reason === 'stopped'
      ? 'Lab Instance Stopped'
      : opts.reason === 'maintenance'
        ? 'Lab Environment Under Maintenance'
        : 'Lab Instance Expired';

  const lead =
    opts.reason === 'stopped'
      ? 'This isolated lab environment has been stopped and its temporary data was destroyed.'
      : opts.reason === 'maintenance'
        ? 'The Try2AT lab runtime is currently undergoing scheduled maintenance. Please return shortly.'
        : 'Your isolated lab environment reached its session time limit and has been automatically reclaimed.';

  const metaLine = opts.instanceId
    ? `<p class="meta">Instance: <code>${escapeHtml(opts.instanceId)}</code>${opts.labId ? ` · Lab: <code>${escapeHtml(opts.labId)}</code>` : ''}</p>`
    : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="color-scheme" content="dark" />
    <title>${escapeHtml(heading)} · Try2AT Web Security Academy</title>
    <style>
      :root {
        --bg: #0a0c10;
        --bg2: #0f1218;
        --card: #131720;
        --line: #232a37;
        --fg: #e8eaf0;
        --muted: #a3acbd;
        --accent: #5eead4;
        --accent-ink: #04201b;
        --warn: #fbbf24;
        --mono: ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace;
        --sans: system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        background: var(--bg);
        color: var(--fg);
        font: 16px/1.6 var(--sans);
        display: grid;
        place-items: center;
        padding: 32px 20px;
      }
      main { width: 100%; max-width: 620px; }
      .brand {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        margin-bottom: 24px;
        text-decoration: none;
        color: var(--fg);
        font-weight: 800;
        font-size: 1.25rem;
        letter-spacing: -0.03em;
      }
      .brand b { color: var(--accent); }
      .panel {
        background: radial-gradient(80% 100% at 100% 0%, rgba(251, 191, 36, 0.08), transparent 60%), var(--card);
        border: 1px solid var(--line);
        border-radius: 14px;
        padding: 32px;
      }
      .eyebrow {
        margin: 0 0 0.6rem;
        color: var(--warn);
        font: 600 0.78rem var(--mono);
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }
      h1 { margin: 0; font-size: 1.9rem; line-height: 1.15; letter-spacing: -0.02em; }
      .lead { margin: 16px 0 18px; color: var(--fg); }
      .meta { margin: 0 0 20px; color: var(--muted); font-size: 0.88rem; font-family: var(--mono); }
      .meta code { background: var(--bg2); padding: 2px 6px; border-radius: 4px; border: 1px solid var(--line); }
      .details { display: grid; gap: 12px; margin-bottom: 24px; }
      .box {
        padding: 14px 16px;
        border: 1px solid var(--line);
        border-radius: 10px;
        background: var(--bg2);
      }
      .box h2 { margin: 0 0 4px; font-size: 0.94rem; }
      .box p { margin: 0; color: var(--muted); font-size: 0.92rem; }
      .actions { display: flex; gap: 12px; flex-wrap: wrap; }
      .btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 12px 20px;
        border-radius: 10px;
        font-weight: 600;
        font-size: 0.95rem;
        text-decoration: none;
        border: 1px solid transparent;
      }
      .btn-primary { background: var(--accent); color: var(--accent-ink); }
      .btn-ghost { border-color: var(--line); color: var(--fg); background: transparent; }
    </style>
  </head>
  <body>
    <main>
      <a class="brand" href="${escapeHtml(homeHref)}">Try<b>2</b>AT Academy</a>
      <section class="panel" aria-labelledby="expired-title">
        <p class="eyebrow">Isolated Lab Runtime · Session Closed</p>
        <h1 id="expired-title">${escapeHtml(heading)}</h1>
        <p class="lead" role="status">${escapeHtml(lead)}</p>
        ${metaLine}
        <div class="details">
          <div class="box">
            <h2>Your progress is safe</h2>
            <p>All solved flags, notes, and Academy progress remain stored on the Try2AT Portal.</p>
          </div>
          <div class="box">
            <h2>Start a fresh environment</h2>
            <p>Return to the Portal to launch a brand-new isolated instance in seconds.</p>
          </div>
        </div>
        <div class="actions">
          <a class="btn btn-primary" href="${escapeHtml(launchHref)}">Return to Portal &amp; Launch New Instance</a>
          <a class="btn btn-ghost" href="${escapeHtml(homeHref)}">Academy Home</a>
        </div>
      </section>
    </main>
  </body>
</html>`;
}
