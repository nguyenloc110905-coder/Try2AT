import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import robots from './app/robots.ts';
import sitemap from './app/sitemap.ts';
import { PUBLIC_PAGES } from './lib.ts';
import { needsSignIn, SiteLock, staysOpen } from './lib/site-lock.ts';
import { localText, vi } from './lib/admin-vi.ts';
import { formatActionableError, formatWrongFlagMessage } from './lib/error-messages.ts';
import { parseInlineMarkdown, parseMarkdownBlocks } from './lib/markdown.ts';
import {
  GO_SHORTCUT_ROUTES,
  KEYBOARD_SHORTCUTS,
  isEditableTarget,
  resolveShortcutAction,
} from './lib/shortcuts.ts';
import {
  buildSandboxedHtmlPreview,
  extractLatestTargetCookies,
  getEffectiveCookieNames,
  rewritePreviewHtmlUrls,
} from './components/workspace/types.ts';
import { LAB_INTRO_TOUR, LAB_TOUR, workspaceIntroTour, workspaceTour } from './lib/lab-tour.ts';
import { LAB_TOPIC_MAP, LIVE_PRACTICE_LAB_COUNT, SECURITY_TOPICS } from './lib/topics.ts';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const WEB_ROOT = path.join(REPO_ROOT, 'apps', 'web');

function readWeb(relPath: string): string {
  return fs.readFileSync(path.join(WEB_ROOT, relPath), 'utf8');
}

describe('DSN — Design System tokens & CSS invariants', () => {
  const css = readWeb('app/globals.css');

  it('defines matching semantic color tokens for both dark and light modes (DSN-002..004)', () => {
    assert.match(css, /:root\[data-theme='dark'\]/);
    assert.match(css, /:root\[data-theme='light'\]/);
    for (const token of [
      '--bg:',
      '--bg2:',
      '--card:',
      '--line:',
      '--fg:',
      '--muted:',
      '--accent:',
      '--accent-ink:',
      '--warn:',
      '--danger:',
      '--success:',
      '--info:',
    ]) {
      const occurrences = css.split(token).length - 1;
      assert.ok(occurrences >= 2, `Expected ${token} in both dark and light themes`);
    }
  });

  it('defines 6-step typography, spacing, 3-level radius/shadow, and 3-level motion scales', () => {
    for (const token of [
      '--text-xs:',
      '--text-sm:',
      '--text-base:',
      '--text-lg:',
      '--text-xl:',
      '--text-2xl:',
      '--space-1:',
      '--space-4:',
      '--space-8:',
      '--radius-sm:',
      '--radius-md:',
      '--radius-lg:',
      '--shadow-sm:',
      '--shadow-md:',
      '--shadow-lg:',
      '--dur-fast:',
      '--dur-base:',
      '--dur-slow:',
    ]) {
      assert.ok(css.includes(token), `Missing design token ${token}`);
    }
  });

  it('includes focus-visible ring, skip-to-content style, and prefers-reduced-motion media query', () => {
    assert.match(css, /:focus-visible\s*\{/);
    assert.match(css, /\.skip\s*\{/);
    assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    assert.match(css, /transition-duration:\s*0\.01ms\s*!important/);
  });

  it('defines Design System v2 tokens: Geist font, 11-step ink scale, violet/amber/acid-green palette, Raycast depth & 4 easing tokens', () => {
    const layout = readWeb('app/layout.tsx');
    assert.match(layout, /Geist/);
    assert.match(layout, /--font-geist/);
    assert.match(layout, /--font-jetbrains/);

    for (const token of [
      '--font-sans:',
      '--font-mono:',
      '--text-3xl:',
      '--text-4xl:',
      '--text-5xl:',
      '--ink-50:',
      '--ink-500:',
      '--ink-950:',
      '--accent-hover:',
      '--accent-soft:',
      '--reward:',
      '--reward-ink:',
      '--reward-soft:',
      '--paper-bg:',
      '--diff-apprentice:',
      '--diff-practitioner:',
      '--diff-expert:',
      '--radius-pill:',
      '--inset-highlight:',
      '--shadow-elev:',
      '--ease-micro:',
      '--ease-state:',
      '--ease-panel:',
      '--ease-reward:',
      '--dur-reward:',
    ]) {
      assert.ok(css.includes(token), `Missing Design System v2 token ${token}`);
    }

    assert.match(css, /--accent:\s*#b57cff;/);
    assert.match(css, /--reward:\s*#ffb020;/);
    assert.match(css, /--success:\s*#a6ff3d;/);
    assert.match(css, /backdrop-filter:\s*saturate\(1\.4\)\s*blur\(12px\)/);

    const logo = readWeb('components/Logo.tsx');
    assert.match(logo, /fill="var\(--accent\)"/);
    assert.match(logo, /fill="var\(--success\)"/);
    assert.match(logo, /BladeWord/);
  });
});

describe('PAG — Required portal routes & global states', () => {
  const requiredRoutes = [
    'app/error.tsx',
    'app/not-found.tsx',
    'app/(app)/welcome/page.tsx',
    'app/rules/page.tsx',
    'app/(app)/labs/page.tsx',
    'app/(app)/labs/[id]/page.tsx',
    'app/(app)/labs/[id]/writeup/page.tsx',
    'app/(app)/progress/page.tsx',
    'app/(app)/leaderboard/page.tsx',
    'app/(app)/profile/page.tsx',
    'app/(app)/paths/[pathId]/page.tsx',
    'app/verify/[certId]/page.tsx',
    'app/u/[handle]/page.tsx',
    'app/maintenance/page.tsx',
    'app/(app)/design-system/page.tsx',
  ];

  it('has every required Next.js route file present', () => {
    for (const rel of requiredRoutes) {
      const full = path.join(WEB_ROOT, rel);
      assert.ok(fs.existsSync(full), `Missing route file: apps/web/${rel}`);
    }
  });

  it('global error boundary displays trace ID without leaking stack traces', () => {
    const errPage = readWeb('app/error.tsx');
    assert.match(errPage, /traceId/);
    assert.match(errPage, /error\.digest/);
    assert.match(errPage, /role="alert"/);
    assert.doesNotMatch(errPage, /error\.stack/);
  });

  it('markdown renderer never uses dangerouslySetInnerHTML (PAG-016)', () => {
    const md = readWeb('components/Markdown.tsx').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(md, /dangerouslySetInnerHTML/);
  });

  it('parses rich Markdown safely: bold, word-boundary italic, snake_case preservation, escaped $, lists, headings, code, and safe links', () => {
    // Snake_case identifiers must NEVER be italicized
    const snake = parseInlineMarkdown('Inspect internal_draft and ch01_orders_idor fields.');
    assert.equal(snake.length, 1);
    assert.deepEqual(snake[0], {
      type: 'text',
      value: 'Inspect internal_draft and ch01_orders_idor fields.',
    });

    // Word-boundary _italic_, *italic*, **bold**, `code`, and \$ currency escape
    const rich = parseInlineMarkdown(
      'Check **server-side** _strict_ rules for *price* \\$19.99 via `internal_draft`.',
    );
    assert.ok(rich.some((t) => t.type === 'strong'));
    assert.equal(rich.filter((t) => t.type === 'em').length, 2);
    assert.ok(rich.some((t) => t.type === 'text' && t.value.includes('$19.99')));
    assert.ok(rich.some((t) => t.type === 'code' && t.value === 'internal_draft'));

    // Safe links vs rejected javascript: links
    const links = parseInlineMarkdown(
      'Visit [OWASP](https://owasp.org), [Labs](/labs), or [Bad](javascript:alert(1)).',
    );
    const linkTokens = links.filter((t) => t.type === 'link');
    assert.equal(linkTokens.length, 2);
    assert.equal(linkTokens[0]!.href, 'https://owasp.org/');
    assert.equal(linkTokens[0]!.external, true);
    assert.equal(linkTokens[1]!.href, '/labs');
    assert.equal(linkTokens[1]!.external, false);

    // Block parsing: headings, fenced code blocks, bullet and ordered lists
    const blocks = parseMarkdownBlocks(
      [
        '# Lab Brief',
        '## Steps',
        '- First item with _emphasis_',
        '- Second item with ch01_orders',
        '',
        '1. Step one',
        '2. Step two',
        '',
        '```http',
        'GET /orders/1002 HTTP/1.1',
        '```',
      ].join('\n'),
    );
    assert.deepEqual(
      blocks.map((b) => b.type),
      ['heading', 'heading', 'ul', 'ol', 'codeblock'],
    );
  });

  it('computes initial Forge cookie count from captured target traffic before first send', () => {
    const names = getEffectiveCookieNames({
      activeCookies: [],
      repeaterMode: 'raw',
      rawRequestText: 'GET / HTTP/1.1\nAccept: text/html\n\n',
      headerRows: [],
      history: [
        {
          key: 'srv-1',
          seq: 1,
          ts: Date.now(),
          source: 'target',
          method: 'GET',
          path: '/orders',
          requestHeaders: { cookie: 'sess_ch01_orders_idor=abc; prefs=dark' },
          requestBody: '',
          rawRequest: '',
          status: 200,
          statusText: 'OK',
          durationMs: 12,
          sizeBytes: 120,
          truncated: false,
          contentType: 'text/html',
          responseHeaders: {},
          responseBody: '',
          rawResponse: '',
        },
      ],
    });
    assert.deepEqual(names, ['sess_ch01_orders_idor', 'prefs']);
  });

  it('extractLatestTargetCookies picks up fresh Set-Cookie after POST /login, deletes Max-Age=0 cookies, ignores Forge rows, and wires Sync Cookies + Org SSO fields', () => {
    const cookies = extractLatestTargetCookies([
      {
        seq: 3,
        ts: 3000,
        source: 'repeater',
        requestHeaders: { cookie: 'sess_ch01=stale_repeater_val' },
        responseHeaders: { 'set-cookie': 'sess_ch01=stale_repeater_set' },
      },
      {
        seq: 1,
        ts: 1000,
        source: 'target',
        requestHeaders: { cookie: 'sess_ch01=unauth_guest; prefs=dark; psess=[REDACTED]' },
        responseHeaders: {},
      },
      {
        seq: 2,
        ts: 2000,
        source: 'target',
        requestHeaders: { cookie: 'sess_ch01=unauth_guest' },
        responseHeaders: {
          'set-cookie':
            'sess_ch01=authed_actor_1; Path=/; HttpOnly\ntemp_token=xyz123; Path=/\nold_flash=bye; Max-Age=0; Path=/',
        },
      },
      {
        seq: 4,
        ts: 4000,
        source: 'target',
        requestHeaders: { cookie: 'sess_ch01=authed_actor_1; temp_token=xyz123' },
        responseHeaders: {
          'set-cookie': 'temp_token=; Max-Age=0; Path=/',
        },
      },
    ]);

    assert.deepEqual(cookies, {
      sess_ch01: 'authed_actor_1',
      prefs: 'dark',
    });

    const repeaterSrc = readWeb('components/workspace/RepeaterWorkbench.tsx');
    assert.match(repeaterSrc, /Sync Cookies/);
    assert.match(repeaterSrc, /onSyncTargetCookies/);

    const orgSrc = readWeb('app/(app)/org/page.tsx');
    assert.match(orgSrc, /OIDC Client Secret/);
    assert.match(orgSrc, /Configured \(leave blank to keep\)/);
    assert.match(orgSrc, /Secondary SAML Certificate Fingerprint/);
  });

  it('rewrites relative preview HTML URLs without injecting <base> tags (CSP base-uri self safe)', () => {
    const rawHtml = [
      '<!doctype html><html><head>',
      '<base href="https://evil.example/hijack/">',
      '<link rel="stylesheet" href="/lab/ch01-orders-idor/theme.css">',
      '<link rel="stylesheet" href="theme.css">',
      '<style>.hero { background: url("/assets/hero.png"); } .icon { background-image: url(\'icons/star.svg\'); } .ext { background: url(https://cdn.example.com/bg.png); } .inline { background: url("data:image/svg+xml,<svg/>"); }</style>',
      '</head><body>',
      '<img src="/assets/logo.png" data-src="/unchanged/data-attr.png">',
      '<form action="orders/submit"><a href="#details">Jump</a><a href="https://owasp.org/top10">OWASP</a><a href="mailto:sec@try2at.local">Mail</a><a href="data:text/plain,hi">Data</a><a href="javascript:void(0)">JS</a></form>',
      '</body></html>',
    ].join('\n');

    const rewritten = rewritePreviewHtmlUrls(rawHtml, 'http://localhost:4100/lab/ch01-orders-idor');
    assert.doesNotMatch(rewritten, /<base\b/i, 'must strip existing <base> tags and inject none');
    assert.ok(rewritten.includes('href="http://localhost:4100/lab/ch01-orders-idor/theme.css"'));
    assert.ok(rewritten.includes('src="http://localhost:4100/assets/logo.png"'));
    assert.ok(
      rewritten.includes('data-src="/unchanged/data-attr.png"'),
      'must not mutate data-src attributes',
    );
    assert.ok(
      rewritten.includes('action="http://localhost:4100/lab/ch01-orders-idor/orders/submit"'),
    );
    assert.ok(rewritten.includes('url("http://localhost:4100/assets/hero.png")'));
    assert.ok(
      rewritten.includes("url('http://localhost:4100/lab/ch01-orders-idor/icons/star.svg')"),
    );
    // External, anchor, data:, mailto:, and javascript: URLs must stay untouched
    assert.ok(rewritten.includes('url(https://cdn.example.com/bg.png)'));
    assert.ok(rewritten.includes('url("data:image/svg+xml,<svg/>")'));
    assert.ok(rewritten.includes('href="#details"'));
    assert.ok(rewritten.includes('href="https://owasp.org/top10"'));
    assert.ok(rewritten.includes('href="mailto:sec@try2at.local"'));
    assert.ok(rewritten.includes('href="data:text/plain,hi"'));
    assert.ok(rewritten.includes('href="javascript:void(0)"'));

    const previewDoc = buildSandboxedHtmlPreview(
      rawHtml,
      'http://localhost:4100/lab/ch01-orders-idor/enter?token=abc',
    );
    assert.doesNotMatch(previewDoc, /<base\b/i, 'srcDoc output must contain zero <base> tags');
    assert.ok(
      previewDoc.includes('.solved-banner:not(.show)'),
      'must preserve existing inline preview style fix',
    );
    assert.ok(previewDoc.includes('href="http://localhost:4100/lab/ch01-orders-idor/theme.css"'));
  });

  it('keeps Landing / live lab count dynamically synced with LAB_TOPIC_MAP and surfaces billing sandbox modal + Enterprise test path', () => {
    assert.equal(LIVE_PRACTICE_LAB_COUNT, Object.keys(LAB_TOPIC_MAP).length);
    assert.ok(LIVE_PRACTICE_LAB_COUNT >= 18);

    const landingSrc = readWeb('app/page.tsx');
    assert.match(landingSrc, /LIVE_PRACTICE_LAB_COUNT/);
    assert.doesNotMatch(landingSrc, /\b11\s+(?:verified|live|playable)\b/);

    const billingSrc = readWeb('app/(app)/billing/page.tsx');
    assert.match(billingSrc, /sandbox-checkout-title/);
    assert.match(billingSrc, /Test Enterprise Sandbox/);
    assert.match(billingSrc, /e\.key !== 'Escape'/);
  });

  it('gates /design-system behind NODE_ENV production 404, disables static pre-rendering, and uses English accessibility labels', () => {
    const dsPage = readWeb('app/(app)/design-system/page.tsx');
    assert.match(dsPage, /export const dynamic = 'force-dynamic'/);
    assert.match(dsPage, /export const revalidate = 0/);
    assert.match(dsPage, /process\.env\.NODE_ENV === 'production'/);
    assert.match(dsPage, /notFound\(\)/);

    const skeleton = readWeb('components/Skeleton.tsx');
    assert.match(skeleton, /localText\('Loading\.\.\.'\)/);
    assert.doesNotMatch(skeleton, /Đang tải/);
  });

  it('keeps the learner site in English while the local admin console is Vietnamese', () => {
    assert.equal(localText('Cancel'), 'Cancel');
    assert.equal(vi('Cancel'), 'Hủy');
    assert.equal(vi('admin_update_role'), 'Đổi vai trò');
    assert.equal(vi('something new'), 'something new');
  });

  it('never leaves the reason dialog with a dead save button', () => {
    const prompt = readWeb('components/admin/ReasonPrompt.tsx');
    assert.match(prompt, /<Button type="submit">/);
    assert.match(prompt, /setTooShort\(true\)/);
    assert.doesNotMatch(readWeb('app/globals.css'), /:disabled \{\s*opacity: 0\.6;\s*cursor: wait/);
  });

  it('labs catalog persists filters in URL and lab detail supports draft auto-save & capstone isolation', () => {
    const labsPage = readWeb('app/(app)/labs/page.tsx');
    assert.match(labsPage, /useSearchParams/);
    assert.match(labsPage, /data-shortcut-search="true"/);
    assert.match(labsPage, /Skeleton/);
    assert.match(labsPage, /EmptyState/);

    const detailPage = readWeb('app/(app)/labs/[id]/page.tsx');
    assert.match(detailPage, /useLabDraft\('note', userId, id\)/);
    assert.match(detailPage, /ConfirmDialog/);
    assert.match(detailPage, /HintConfirmModal/);
    assert.match(detailPage, /fetchCapstoneSteps/);
    assert.match(detailPage, /!isCapstone && \(/);
  });

  it('points every step of the first-visit guide at a control that exists', () => {
    const read = (dir: string) =>
      fs
        .readdirSync(path.join(WEB_ROOT, dir), { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.tsx'))
        .map((f) => readWeb(path.join(dir, f)))
        .join('\n');
    const source = read('app/(app)/labs/[id]') + read('components/workspace');
    for (const step of [...LAB_TOUR, ...workspaceTour(false), ...workspaceTour(true)]) {
      const tab = step.id.startsWith('tab-') && step.id.slice(4);
      const wanted = tab
        ? `'${tab}'`
        : step.selector
          ? 'data-tour="gate-panel"'
          : `data-tour="${step.id}"`;
      assert.ok(source.includes(wanted), `${step.id} is not on the page`);
      assert.ok(step.title && step.text);
    }
    for (const mobile of [false, true]) {
      const ids = workspaceTour(mobile).map((s) => s.id);
      assert.equal(new Set(ids).size, ids.length);
    }
  });

  it('keeps first-visit tours short while retaining the full guides', () => {
    assert.deepEqual(
      LAB_INTRO_TOUR.map((step) => step.id),
      ['brief', 'jump-in', 'hints'],
    );
    assert.ok(LAB_TOUR.length > LAB_INTRO_TOUR.length);
    for (const mobile of [false, true]) {
      const intro = workspaceIntroTour(mobile);
      assert.equal(intro.length, 5);
      assert.ok(workspaceTour(mobile).length > intro.length);
      assert.equal(intro[0]?.id, 'tab-brief');
      assert.equal(intro.at(-1)?.id, 'ws-guide');
    }
  });

  it('sends lab feedback to the operators instead of keeping it in the browser', () => {
    const page = readWeb('app/(app)/labs/[id]/page.tsx');
    assert.match(page, /api\(`\/labs\/\$\{labId\}\/feedback`/);
    assert.doesNotMatch(page, /try2at:lab-feedback/);
  });

  it('rules page implements scroll-to-bottom acceptance wired to /me/accept-rules (PAG-065)', () => {
    const rulesPage = readWeb('app/rules/page.tsx');
    assert.match(rulesPage, /scrolledToBottom/);
    assert.match(rulesPage, /acceptRules/);
  });
});

describe('UXP — Accessibility attributes, keyboard shortcuts & 3-part error messages', () => {
  it('layouts and shared components expose skip-to-content, aria-live, dialog semantics, and offline detection', () => {
    const rootLayout = readWeb('app/layout.tsx');
    assert.match(rootLayout, /href="#main-content"/);
    assert.match(rootLayout, /className="skip"/);

    const appLayout = readWeb('app/(app)/layout.tsx');
    assert.match(appLayout, /id="main-content"/);
    assert.match(appLayout, /navigator\.onLine/);
    assert.match(appLayout, /aria-live="polite"/);
    assert.match(appLayout, /KeyboardShortcutsModal/);
    assert.match(appLayout, /ThemeSync/);
    assert.match(appLayout, /fetchVersion/);

    const modal = readWeb('components/Modal.tsx');
    assert.match(modal, /role="dialog"/);
    assert.match(modal, /aria-modal="true"/);

    const countdown = readWeb('components/Countdown.tsx');
    assert.match(countdown, /warnThresholdSec\s*=\s*300/);
    assert.match(countdown, /aria-live="assertive"/);
  });

  it('resolves global keyboard shortcuts (?, /, Esc, g l/p/r/a/h) and suppresses inside inputs', () => {
    assert.ok(KEYBOARD_SHORTCUTS.length >= 7);
    assert.equal(GO_SHORTCUT_ROUTES.l, '/labs');
    assert.equal(GO_SHORTCUT_ROUTES.p, '/progress');
    assert.equal(GO_SHORTCUT_ROUTES.r, '/leaderboard');
    assert.equal(GO_SHORTCUT_ROUTES.a, '/profile');

    assert.deepEqual(resolveShortcutAction({ key: '?' }, { editable: false, chordPrefix: null }), {
      type: 'toggle-help',
    });
    assert.deepEqual(resolveShortcutAction({ key: '/' }, { editable: false, chordPrefix: null }), {
      type: 'focus-search',
    });
    assert.deepEqual(
      resolveShortcutAction({ key: 'Escape' }, { editable: true, chordPrefix: null }),
      { type: 'close' },
    );
    assert.deepEqual(resolveShortcutAction({ key: 'g' }, { editable: false, chordPrefix: null }), {
      type: 'chord-g',
    });
    assert.deepEqual(resolveShortcutAction({ key: 'l' }, { editable: false, chordPrefix: 'g' }), {
      type: 'navigate',
      href: '/labs',
    });
    assert.deepEqual(resolveShortcutAction({ key: 'p' }, { editable: false, chordPrefix: 'g' }), {
      type: 'navigate',
      href: '/progress',
    });
    assert.deepEqual(resolveShortcutAction({ key: 'r' }, { editable: false, chordPrefix: 'g' }), {
      type: 'navigate',
      href: '/leaderboard',
    });
    assert.deepEqual(resolveShortcutAction({ key: 'a' }, { editable: false, chordPrefix: 'g' }), {
      type: 'navigate',
      href: '/profile',
    });

    // Suppressed inside input/textarea/select/contentEditable
    assert.equal(isEditableTarget({ tagName: 'INPUT' }), true);
    assert.equal(isEditableTarget({ tagName: 'TEXTAREA' }), true);
    assert.equal(isEditableTarget({ tagName: 'SELECT' }), true);
    assert.equal(isEditableTarget({ tagName: 'DIV', isContentEditable: true }), true);
    assert.equal(isEditableTarget({ tagName: 'BUTTON' }), false);
    assert.deepEqual(resolveShortcutAction({ key: '?' }, { editable: true, chordPrefix: null }), {
      type: 'none',
    });
  });

  it('formats 3-part actionable errors (what / why / nextStep) without leaking flag proximity hints', () => {
    const offline = formatActionableError({ status: 0 });
    assert.ok(offline.what && offline.why && offline.nextStep);
    assert.match(offline.nextStep, /saved locally/i);

    const rateLimited = formatActionableError({ status: 429, retryAfterSec: 42 });
    assert.equal(rateLimited.retryAfterSec, 42);
    assert.match(rateLimited.nextStep, /42 seconds/);

    const serverErr = formatActionableError({ status: 500, traceId: 'trc-abc123' });
    assert.equal(serverErr.traceId, 'trc-abc123');
    assert.match(serverErr.nextStep, /trc-abc123/);

    const wrongFlag = formatWrongFlagMessage();
    assert.ok(wrongFlag.what && wrongFlag.why && wrongFlag.nextStep);
    assert.doesNotMatch(
      `${wrongFlag.what} ${wrongFlag.why} ${wrongFlag.nextStep}`,
      /almost|close|gần đúng/i,
    );
  });

  it('includes Design System and UX/Accessibility documentation', () => {
    const dsDoc = fs.readFileSync(path.join(REPO_ROOT, 'docs', 'DESIGN-SYSTEM.md'), 'utf8');
    assert.match(dsDoc, /WCAG 2\.1 AA/);
    assert.match(dsDoc, /Breakpoints/i);
    assert.match(dsDoc, /data-theme="light"/);

    const uxDoc = fs.readFileSync(path.join(REPO_ROOT, 'docs', 'UX-ACCESSIBILITY.md'), 'utf8');
    assert.match(uxDoc, /Journey/i);
    assert.match(uxDoc, /Keyboard Shortcuts/i);
    assert.match(uxDoc, /WCAG 2\.1 AA/);
  });
});

describe('VIS — Visual Brand Identity, SVG Asset System & Contrast Verification', () => {
  const brandFiles = [
    'logo-mark.svg',
    'logo-wordmark.svg',
    'favicon.svg',
    'og-card.svg',
    'badge-shield.svg',
  ];

  it('ships all 5 original lightweight SVG brand assets with zero external image URLs', () => {
    for (const file of brandFiles) {
      const full = path.join(WEB_ROOT, 'public', 'brand', file);
      assert.ok(fs.existsSync(full), `Missing SVG asset: apps/web/public/brand/${file}`);
      const content = fs.readFileSync(full, 'utf8').trim();
      assert.ok(
        content.startsWith('<svg') && content.endsWith('</svg>'),
        `${file} is not valid SVG`,
      );
      assert.ok(Buffer.byteLength(content, 'utf8') < 16_384, `${file} exceeds 16 KB size budget`);
      assert.doesNotMatch(content, /<script/i, `${file} must never contain <script>`);
      assert.doesNotMatch(
        content,
        /https?:\/\/[^\s"'<>]+\.(png|jpg|jpeg|webp)/i,
        `${file} must not link external raster images`,
      );
    }
  });

  it('wires favicon.svg and og-card.svg metadata in apps/web/app/layout.tsx', () => {
    const layout = readWeb('app/layout.tsx');
    assert.match(layout, /\/brand\/favicon\.svg/);
    assert.match(layout, /\/brand\/og-card\.svg/);
  });

  it('exports BrandIcon, TierEmblem (Bronze..Master), TopicIllustration & StateIllustration in BrandIcons.tsx', () => {
    const iconsSrc = readWeb('components/BrandIcons.tsx');
    assert.match(iconsSrc, /export function BrandIcon/);
    assert.match(iconsSrc, /export function TierEmblem/);
    assert.match(iconsSrc, /export function TopicIllustration/);
    assert.match(iconsSrc, /export function StateIllustration/);
    for (const tier of ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master']) {
      assert.ok(iconsSrc.includes(`'${tier}'`), `Missing tier emblem ${tier}`);
    }
  });

  it('documents Visual Identity Guidelines (docs/VISUAL-IDENTITY.md) and design-change rule (CONVENTIONS.md)', () => {
    const visDoc = fs.readFileSync(path.join(REPO_ROOT, 'docs', 'VISUAL-IDENTITY.md'), 'utf8');
    assert.match(visDoc, /Calm/);
    assert.match(visDoc, /Credible/);
    assert.match(visDoc, /Focused/);
    assert.match(visDoc, /SCR-01/);
    assert.match(visDoc, /SCR-13/);
    assert.match(visDoc, /WCAG 2\.1 AA/);

    const convDoc = fs.readFileSync(path.join(REPO_ROOT, 'CONVENTIONS.md'), 'utf8');
    assert.match(convDoc, /Design-to-Spec/i);
    assert.match(convDoc, /VISUAL-IDENTITY\.md/);
  });
});

describe('V3-3A — Transparent Pro paywall, honest copy, /account consolidation & 860px breakpoint', () => {
  it('never locks a lab in the UI and keeps the Pro notice on Volley only', () => {
    for (const page of [
      'app/(app)/labs/page.tsx',
      'app/(app)/labs/[id]/page.tsx',
      'app/(app)/labs/[id]/workspace/page.tsx',
      'components/workspace/TargetFramePane.tsx',
    ])
      assert.doesNotMatch(readWeb(page), /proLocked|requiresPro|lockReason|Paywall/i);
    assert.match(readWeb('app/(app)/labs/[id]/workspace/page.tsx'), /isFreePlan/);

    const volley = readWeb('components/workspace/VolleyPanel.tsx');
    assert.match(volley, /isFreePlan/);
    assert.match(volley, /Upgrade to Pro/);
    assert.match(volley, /\/billing/);
  });

  it('uses honest billing & timed zero-hint exam copy (no Class B or proctored claims)', () => {
    const billingBackend = fs.readFileSync(
      path.join(REPO_ROOT, 'apps', 'portal', 'billing.ts'),
      'utf8',
    );
    const planCatalogBlock = billingBackend.slice(
      billingBackend.indexOf('export const BILLING_PLANS'),
      billingBackend.indexOf('export const EXAM_VOUCHER_SKUS'),
    );
    assert.doesNotMatch(planCatalogBlock, /Class B/i);

    const examPage = readWeb('app/(app)/exam/page.tsx');
    const examAttemptPage = readWeb('app/(app)/exam/[attemptId]/page.tsx');
    const examsBackend = fs.readFileSync(
      path.join(REPO_ROOT, 'apps', 'portal', 'exams.ts'),
      'utf8',
    );
    assert.doesNotMatch(examPage, /proctor/i);
    assert.doesNotMatch(examAttemptPage, /Proctored|Proctoring/);
    assert.doesNotMatch(examsBackend, /proctor/i);
  });

  it('consolidates /account to redirect(/profile), hides raw internal user IDs, and lowers nav breakpoint to 860px', () => {
    const accountPage = readWeb('app/(app)/account/page.tsx');
    assert.match(accountPage, /redirect\(['"]\/profile['"]\)/);

    const profilePage = readWeb('app/(app)/profile/page.tsx');
    assert.doesNotMatch(profilePage, /<code>\{me\.data\.id\}<\/code>/);

    const css = readWeb('app/globals.css');
    assert.match(css, /@media\s*\(max-width:\s*860px\)/);
    assert.match(css, /@media\s*\(min-width:\s*861px\)\s*and\s*\(max-width:\s*1120px\)/);
    assert.doesNotMatch(css, /@media\s*\(max-width:\s*1024px\)/);
  });
});

describe('UI-2 — Landing Page v2 & Labs Catalog Raycast Refresh', () => {
  it('applies Design System v2 tokens, Geist display weight 500, CSS scroll-timeline, and frosted header on Landing', () => {
    const landingCss = readWeb('app/landing.module.css');
    const landingPage = readWeb('app/page.tsx');

    // Zero legacy teal hardcoded highlights or transition: all
    assert.doesNotMatch(landingCss, /#5eead4/i);
    assert.doesNotMatch(landingCss, /transition:\s*all\b/);
    assert.doesNotMatch(landingPage, /eyebrow/);
    assert.doesNotMatch(landingPage, /—/);

    // Display H1 weight 500 restraint & frosted scroll header
    assert.match(landingCss, /\.heroTitle\s*\{[\s\S]*?font-weight:\s*500;/);
    assert.match(
      landingCss,
      /\.heroTitle\s*\{[\s\S]*?font-size:\s*clamp\(3rem,\s*7vw,\s*5\.25rem\);/,
    );
    assert.match(
      landingCss,
      /\.headerScrolled\s*\{[\s\S]*?backdrop-filter:\s*saturate\(1\.4\)\s*blur\(12px\);/,
    );
    assert.match(landingCss, /\.workbench\s*\{[\s\S]*?var\(--inset-highlight\)/);
    assert.match(landingCss, /\.workbench\s*\{[\s\S]*?var\(--shadow-elev\)/);

    // Pure-CSS scroll-driven reveal with reduced-motion safeguard
    assert.match(landingCss, /@supports\s*\(animation-timeline:\s*view\(\)\)/);
    assert.match(landingCss, /animation-range:\s*entry 0% cover 26%/);
    assert.match(landingCss, /var\(--ease-micro\)/);
    assert.match(landingCss, /var\(--ease-state\)/);
    assert.match(landingCss, /var\(--ease-panel\)/);
    assert.match(landingCss, /var\(--ease-reward\)/);
  });

  it('runs a reduced-motion-safe 1-cycle workbench auto-demo with user takeover and Role-Based Paths', () => {
    const interactive = readWeb('components/LandingInteractive.tsx');

    // Auto-demo lifecycle + cancellation + reduced motion guard
    assert.match(interactive, /prefers-reduced-motion:\s*reduce/);
    assert.match(interactive, /cancelAutoDemo/);
    assert.match(interactive, /1600/);
    assert.match(interactive, /4200/);
    assert.match(interactive, /onPointerDown=\{cancelAutoDemo\}/);
    assert.match(interactive, /CSS\.supports\('animation-timeline',\s*'view\(\)'\)/);

    // Role-based security paths
    for (const label of [
      'AppSec Engineer',
      'API & GraphQL',
      'AI & MCP Defender',
      'Practical Certification',
    ]) {
      assert.ok(interactive.includes(label), `Missing role-based path label: ${label}`);
    }
  });

  it('refreshes /labs catalog with Raycast depth, standardized geometry, semantic reward/difficulty tokens & progress bars', () => {
    const labsCss = readWeb('app/(app)/labs/labs.module.css');
    const labsPage = readWeb('app/(app)/labs/page.tsx');

    for (const token of [
      'var(--inset-highlight)',
      'var(--shadow-sm)',
      'var(--ease-micro)',
      'var(--radius-md)',
      'var(--radius-sm)',
      'var(--radius-pill)',
      'var(--accent)',
      'var(--reward)',
      'var(--success)',
      'var(--diff-apprentice)',
      'var(--diff-practitioner)',
      'var(--diff-expert)',
    ]) {
      assert.ok(labsCss.includes(token), `Missing token ${token} in labs.module.css`);
    }

    // Zero layout-shifting transform on lab row hover
    assert.doesNotMatch(labsCss, /\.labRowInteractive:hover\s*\{[^}]*transform:/);
    assert.doesNotMatch(labsCss, /transition:\s*all\b/);

    // Chapter completion progressbar & +XP badges
    assert.match(labsPage, /role="progressbar"/);
    assert.match(labsPage, /xpBadge/);
    assert.match(labsPage, /\+\{xpReward\} XP/);
  });
});

describe('UI-3 — Solve Celebration, Workspace Micro-Motion & <1100px Tabs, Editorial Paper Reading Theme & Dynamic OG Cert Image', () => {
  it('implements SolveCelebration with Exploit Amber flag, animated tabular +XP counter, 18 single-shot CSS confetti pieces & Escape dismiss', () => {
    const celebSrc = readWeb('components/workspace/SolveCelebration.tsx');
    const celebCss = readWeb('components/workspace/SolveCelebration.module.css');
    const ctrlSrc = readWeb('components/workspace/useWorkspaceController.ts');
    const wsPageSrc = readWeb('app/(app)/labs/[id]/workspace/page.tsx');

    assert.match(celebSrc, /length:\s*18/);
    assert.match(celebSrc, /requestAnimationFrame/);
    assert.match(celebSrc, /prefers-reduced-motion:\s*reduce/);
    assert.match(celebSrc, /Read Engineering Writeup →/);
    assert.match(celebSrc, /e\.key === 'Escape'/);
    assert.match(celebSrc, /#b57cff/);
    assert.match(celebSrc, /#ffb020/);
    assert.match(celebSrc, /#a6ff3d/);

    assert.match(celebCss, /var\(--dur-reward\)/);
    assert.match(celebCss, /var\(--ease-reward\)/);
    assert.match(celebCss, /var\(--reward\)/);
    assert.match(celebCss, /font-variant-numeric:\s*tabular-nums/);
    assert.match(celebCss, /animation-iteration-count:\s*1/);
    assert.match(celebCss, /pointer-events:\s*none/);
    assert.match(celebCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);

    assert.match(ctrlSrc, /setCelebration/);
    assert.match(ctrlSrc, /!solved && !replayMode && !isExamMode/);
    assert.match(wsPageSrc, /SolveCelebration/);
    assert.match(wsPageSrc, /ctrl\.celebration/);
  });

  it('wires 160ms workspace micro-motion, Guided Task Checklist & <1100px automatic 3-tab mode', () => {
    const repeaterSrc = readWeb('components/workspace/RepeaterWorkbench.tsx');
    const historySrc = readWeb('components/workspace/HttpHistoryPanel.tsx');
    const briefSrc = readWeb('components/workspace/BriefHintsPanel.tsx');
    const layoutHookSrc = readWeb('components/workspace/useWorkspaceLayout.ts');
    const wsCss = readWeb('app/(app)/labs/[id]/workspace/workspace.module.css');

    // Forge 1px sweep bar & Traffic row slide-in
    assert.match(repeaterSrc, /sendPulseId/);
    assert.match(repeaterSrc, /repeaterSweepBar/);
    assert.match(historySrc, /historyRowEnter/);
    assert.match(wsCss, /repeaterSweep\s+160ms\s+var\(--ease-micro\)/);
    assert.match(wsCss, /historyRowSlideIn\s+160ms\s+var\(--ease-micro\)/);
    assert.match(wsCss, /translateY\(-4px\)/);

    // Guided Task Checklist (4 persisted tasks, non-exam mode, auto-check on solved)
    assert.match(briefSrc, /useLabDraft\('tasks', userId, labId\)/);
    assert.match(briefSrc, /Lab Task Checklist/);
    assert.match(briefSrc, /role="progressbar"/);
    assert.match(briefSrc, /!isExamMode && \(/);
    assert.match(briefSrc, /Explore the target application and inspect captured HTTP requests/);
    assert.match(briefSrc, /Submit your flag and review the engineering remediation writeup/);
    assert.match(wsCss, /font-variant-numeric:\s*tabular-nums/);

    // <1100px automatic 3-tab single-pane workspace
    assert.match(layoutHookSrc, /max-width:\s*1099px/);
    assert.match(wsCss, /@media\s*\(max-width:\s*1099px\)/);
  });

  it('applies Editorial Paper Reading Theme (--paper-bg, 68ch, 17px/1.72) on /topics/[slug] & /labs/[id]/writeup with Launch Lab CTA', () => {
    const topicCss = readWeb('app/(app)/topics/[slug]/topic-detail.module.css');
    const topicClient = readWeb('app/(app)/topics/[slug]/TopicDetailClient.tsx');
    const writeupCss = readWeb('app/(app)/labs/[id]/writeup/writeup.module.css');
    const writeupPage = readWeb('app/(app)/labs/[id]/writeup/page.tsx');

    for (const css of [topicCss, writeupCss]) {
      assert.match(css, /background:\s*var\(--paper-bg\)/);
      assert.match(css, /var\(--inset-highlight\)/);
      assert.match(css, /max-width:\s*68ch/);
      assert.match(css, /font-size:\s*1\.0625rem/);
      assert.match(css, /line-height:\s*1\.72/);
      assert.match(css, /font-size:\s*14px/);
      assert.match(css, /inset 0 1px 0 rgba\(255,\s*255,\s*255,\s*0\.06\)/);
    }

    assert.match(topicCss, /var\(--diff-apprentice\)/);
    assert.match(topicCss, /var\(--diff-practitioner\)/);
    assert.match(topicCss, /var\(--diff-expert\)/);
    assert.match(topicClient, /Launch Lab →/);
    assert.doesNotMatch(topicClient, /proBadge/);
    assert.match(writeupPage, /styles\.readingSheet/);
  });

  it('provides dynamic 1200x630 OpenGraph certificate image at /verify/[certId]/opengraph-image.tsx with zero server-only imports', () => {
    const ogSrc = readWeb('app/verify/[certId]/opengraph-image.tsx');
    assert.match(ogSrc, /import\s*\{\s*ImageResponse\s*\}\s*from\s*'next\/og'/);
    assert.match(ogSrc, /export const alt = 'Try2AT Verified Security Credential'/);
    assert.match(ogSrc, /width:\s*1200/);
    assert.match(ogSrc, /height:\s*630/);
    assert.match(ogSrc, /contentType = 'image\/png'/);
    assert.match(ogSrc, /#0a0c10/);
    assert.match(ogSrc, /#b57cff/);
    assert.match(ogSrc, /#ffb020/);
    assert.match(ogSrc, /REVOKED/);
    assert.match(ogSrc, /Try2AT Web Security Academy/);
    assert.match(ogSrc, /Verify at \$\{new URL\(SITE_URL\)\.host\}\/verify\//);
    assert.doesNotMatch(ogSrc, /from\s+['"](?:\.\.\/)*(?:core|apps\/portal)\//);
  });
});

describe('maintenance lock on pages', () => {
  const portal = (state: object, role = 'student') => {
    const asked: string[] = [];
    const impl = (async (url: string) => {
      asked.push(url);
      return Response.json(url.endsWith('/api/me') ? { role } : state);
    }) as unknown as typeof fetch;
    return { asked, impl };
  };
  const now = (lock: SiteLock) => lock.isLocked(() => {});

  it('locks the landing and sign-in pages too, but not the notice or staff sign-in', () => {
    const none = new URLSearchParams();
    for (const page of ['/', '/login', '/home', '/labs/x', '/guides/xss'])
      assert.ok(!staysOpen(page, none), `${page} must show the notice`);
    assert.ok(staysOpen('/maintenance', none));
    assert.ok(staysOpen('/session-handoff', none));
    assert.ok(staysOpen('/verify/T2A-1', none));
    assert.ok(staysOpen('/login', new URLSearchParams('staff=1')));
  });

  it('is closed only by lock mode, and lets staff in', async () => {
    assert.equal(await now(new SiteLock('', portal({ enabled: true, mode: 'lock' }).impl)), true);
    assert.equal(
      await now(new SiteLock('', portal({ enabled: true, mode: 'banner' }).impl)),
      false,
    );
    assert.equal(await now(new SiteLock('', portal({ enabled: false, mode: 'lock' }).impl)), false);
    assert.equal(await new SiteLock('', portal({}, 'staff').impl).isStaff('psess=1'), true);
    assert.equal(await new SiteLock('', portal({}).impl).isStaff('psess=1'), false);
    assert.equal(await new SiteLock('', portal({}, 'staff').impl).isStaff(null), false);
  });

  it('asks the portal rarely and keeps the last answer when it is down', async () => {
    let clock = 0;
    let down = false;
    const { asked, impl } = portal({ enabled: true, mode: 'lock' });
    const flaky = ((...a: Parameters<typeof fetch>) =>
      down ? Promise.reject(new Error('down')) : impl(...a)) as typeof fetch;
    const lock = new SiteLock('', flaky, () => clock);
    await now(lock);
    clock = 10_000;
    await now(lock);
    assert.equal(asked.length, 1);
    down = true;
    clock = 60 * 60_000;
    assert.equal(await now(lock), true);
  });
});

describe('search engines', () => {
  it('lists the public pages of the live site in the sitemap and points robots.txt to it', () => {
    const urls = sitemap().map((entry) => entry.url);
    for (const page of ['', 'guides', 'login', 'guides/sql-injection']) {
      assert.ok(urls.includes(`https://try2at.online/${page}`), `/${page} is not in the sitemap`);
    }
    assert.equal(urls.length, PUBLIC_PAGES.length + SECURITY_TOPICS.length);
    assert.equal(robots().sitemap, 'https://try2at.online/sitemap.xml');
  });

  it('only lists pages that exist and open without signing in', () => {
    for (const page of PUBLIC_PAGES.slice(1)) {
      assert.ok(fs.existsSync(path.join(WEB_ROOT, 'app', page, 'page.tsx')), `${page} is missing`);
      assert.ok(!needsSignIn(`/${page}`), `${page} asks visitors to sign in`);
    }
  });

  it('keeps the quiz, the code comparison and the lab summaries out of the public guides', () => {
    const guide = readWeb('app/guides/[slug]/page.tsx');
    assert.doesNotMatch(guide, /\.(?:quiz|codeDiff|defenseChecklist)\b|lab\.summary/);
    assert.doesNotMatch(guide, /'use client'|TopicDetailClient/);
  });
});
