import assert from 'node:assert/strict';
import express from 'express';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { labSecret, sign } from '../../../core/crypto.ts';
import { listLabIds, loadLab } from '../../../core/spec.ts';
import { scaffoldTheme } from '../../../cli/theme.ts';
import { createLabRouter } from '../lab-router.ts';
import { escHtml, renderPage, renderThemeCss } from '../ui.ts';
import {
  assertNoAdjacentDuplicateThemes,
  findAdjacentDuplicateThemes,
  listThemes,
  loadTheme,
  validateTheme,
} from './theme.ts';
import {
  DEFAULT_THEME_ID,
  FALLBACK_PRODUCT_IMAGE,
  contrastRatio,
  hasVietnameseSafeFont,
  resolveProductImage,
  resolveThemeCss,
  type ThemeTokens,
} from './tokens.ts';

describe('THM-001..THM-033: theme tokens, Zod validation, WCAG AA contrast, assets & logic independence', () => {
  it('validates every registered theme JSON via Zod, WCAG 2.1 AA contrast, Vietnamese font & SVG size budget', () => {
    const dir = import.meta.dirname;
    const files = readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .sort();
    assert.ok(files.length >= 7, `Expected >= 7 themes, found ${files.length}`);

    const entries = listThemes(dir);
    assert.equal(entries.length, files.length);

    for (const f of files) {
      const id = f.replace(/\.json$/, '');
      const rawText = readFileSync(join(dir, f), 'utf8');
      assert.ok(Buffer.byteLength(rawText, 'utf8') < 8192, `${f} exceeds 8 KB optimization budget`);
      const t = JSON.parse(rawText) as ThemeTokens;
      const check = validateTheme(t, id);
      assert.equal(check.ok, true, `${f} failed schema: ${check.errors.join('; ')}`);
      assert.ok(contrastRatio(t.fg, t.bg) >= 4.5, `${f} fg/bg contrast below 4.5`);
      assert.ok(
        contrastRatio(t.fg, t.surface ?? '#ffffff') >= 4.5,
        `${f} fg/surface contrast below 4.5`,
      );
      assert.ok(hasVietnameseSafeFont(t.font), `${f} font does not safely support Vietnamese`);
      assert.ok(t.logoSvg && t.logoSvg.startsWith('<svg'), `${f} missing inline SVG brand mark`);
      assert.ok((t.sampleProducts?.length ?? 0) >= 3, `${f} should provide >= 3 sample products`);
      assert.ok(t.assets?.license && t.assets?.source, `${f} missing asset license attribution`);

      const css = resolveThemeCss(t);
      assert.ok(
        css.includes('--bg:') &&
          css.includes('--surface:') &&
          css.includes('--fs-base:') &&
          css.includes('--sp-md:') &&
          css.includes('--rd-md:'),
      );
    }
  });

  it('4 core storefront themes (minimart, fashion, volttech, bookstore) are visually distinct', () => {
    const core = ['minimart', 'fashion', 'volttech', 'bookstore'].map((id) =>
      loadTheme(id, { strict: true }),
    );
    const brands = new Set(core.map((t) => t.brand));
    const accents = new Set(core.map((t) => t.accent.toLowerCase()));
    const bgs = new Set(core.map((t) => t.bg.toLowerCase()));
    const heroLayouts = new Set(core.map((t) => t.heroLayout));
    assert.equal(brands.size, 4);
    assert.equal(accents.size, 4);
    assert.equal(bgs.size, 4);
    assert.equal(heroLayouts.size, 4);
  });

  it('validateTheme rejects missing tokens, unsafe SVG, low contrast, and non-Vietnamese fonts', () => {
    const badMissing = validateTheme({ brand: 'Broken' });
    assert.equal(badMissing.ok, false);

    const badContrast = validateTheme({
      brand: 'LowContrast',
      tagline: 'Too pale to read',
      bg: '#ffffff',
      fg: '#cccccc',
      accent: '#1d4ed8',
      font: 'Inter, sans-serif',
    });
    assert.equal(badContrast.ok, false);
    assert.ok(badContrast.errors.some((e) => /WCAG 2\.1 AA/.test(e)));

    const badSvg = validateTheme({
      brand: 'UnsafeSvg',
      tagline: 'Contains script tag',
      bg: '#ffffff',
      fg: '#0f172a',
      accent: '#1d4ed8',
      font: 'Inter, sans-serif',
      logoSvg: '<svg><script>alert(1)</script></svg>',
    });
    assert.equal(badSvg.ok, false);

    const badFont = validateTheme({
      brand: 'NoVnFont',
      tagline: 'Missing safe font',
      bg: '#ffffff',
      fg: '#0f172a',
      accent: '#1d4ed8',
      font: 'CustomDecorativeOnly',
    });
    assert.equal(badFont.ok, false);
  });

  it('loadTheme falls back safely to default theme when omitted or unknown, and renders fallback image', () => {
    const def = loadTheme(undefined);
    assert.equal(def.id, DEFAULT_THEME_ID);
    assert.equal(def.brand, 'MiniMart');

    const unknown = loadTheme('nonexistent-theme-xyz');
    assert.equal(unknown.id, DEFAULT_THEME_ID);

    assert.throws(() => loadTheme('nonexistent-theme-xyz', { strict: true }), /Invalid theme/);

    assert.equal(resolveProductImage(''), FALLBACK_PRODUCT_IMAGE);
    assert.equal(resolveProductImage(null), FALLBACK_PRODUCT_IMAGE);
    assert.equal(resolveProductImage('/img/shoe.svg'), '/img/shoe.svg');

    const html = renderPage({
      basePath: '',
      labId: 'ch01-orders-idor',
      labTitle: 'Demo',
      topicLabel: 'IDOR',
      theme: loadTheme('volttech'),
      actor: null,
      activeNav: 'home',
      body: '<div class="hero"><h1>Hi</h1></div>',
    });
    assert.ok(html.includes('data-theme-id="volttech"'));
    assert.ok(html.includes('data-hero-layout="banner"'));
    assert.ok(html.includes('<svg'));
    assert.ok(renderThemeCss(loadTheme('volttech')).includes('--rd-lg:'));
  });

  it('scaffoldTheme creates a Zod-valid theme and blocks low-contrast palettes', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'thm-'));
    try {
      const out = scaffoldTheme('techshop', { brand: 'TechShop' }, tmp);
      const parsed = JSON.parse(readFileSync(out, 'utf8')) as ThemeTokens;
      assert.equal(parsed.brand, 'TechShop');
      assert.equal(validateTheme(parsed, 'techshop').ok, true);
      assert.throws(() => scaffoldTheme('bad', { bg: '#ffffff', fg: '#eeeeee' }, tmp), /WCAG AA/);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('guarantees no two adjacent labs in the same chapter share a theme', () => {
    const labs = listLabIds().map((id) => {
      const spec = loadLab(id);
      return { id: spec.id, chapter: spec.chapter, order: spec.order, theme: spec.theme };
    });
    assert.doesNotThrow(() => assertNoAdjacentDuplicateThemes(labs));

    const dupes = findAdjacentDuplicateThemes([
      { id: 'ch01-a', chapter: 1, order: 1, theme: 'minimart' },
      { id: 'ch01-b', chapter: 1, order: 2, theme: 'minimart' },
    ]);
    assert.equal(dupes.length, 1);
  });

  it('THM-012 / THM-033: swapping theme changes visual skin without altering lab exploit behavior across 4 themes', async () => {
    const baseSpec = loadLab('ch01-orders-idor');
    const themes = ['minimart', 'fashion', 'volttech', 'bookstore'] as const;
    const secret = labSecret('theme-independence-test-secret', baseSpec.id);

    for (const themeId of themes) {
      const app = express();
      const spec = { ...baseSpec, theme: themeId };
      const { router, theme } = await createLabRouter({
        spec,
        secret,
        basePath: '',
        dataDir: ':memory:',
        tenantOptions: { memory: true },
      });
      app.use(router);

      const srv = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
      });
      try {
        const port = (srv.address() as AddressInfo).port;
        const base = `http://127.0.0.1:${port}`;
        const tok = sign(secret, { uid: `u_${themeId}`, lab: spec.id }, 300);

        const enterRes = await fetch(`${base}/enter?token=${encodeURIComponent(tok)}`, {
          redirect: 'manual',
        });
        assert.equal(enterRes.status, 302);
        const sessCookie = (enterRes.headers.get('set-cookie') ?? '').split(';')[0];

        // Verify distinct visual skin is served
        const homeHtml = await (
          await fetch(`${base}/`, { headers: { cookie: sessCookie } })
        ).text();
        assert.ok(
          homeHtml.includes(escHtml(theme.brand)),
          `Expected brand ${theme.brand} on ${themeId}`,
        );
        const cssText = await (await fetch(`${base}/theme.css`)).text();
        assert.ok(cssText.includes(theme.accent), `Expected accent ${theme.accent} on ${themeId}`);

        // Sign in as alice via /api/login and execute the exact verify.intended IDOR flow
        const loginRes = await fetch(`${base}/api/login`, {
          method: 'POST',
          headers: {
            cookie: sessCookie,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ username: 'alice', password: 'alice123' }),
        });
        assert.equal(loginRes.status, 200, `Expected login 200 on ${themeId}`);
        const authedCookie = (loginRes.headers.get('set-cookie') ?? '').split(';')[0] || sessCookie;

        const mine = (await (
          await fetch(`${base}/api/orders`, { headers: { cookie: authedCookie } })
        ).json()) as { id: number }[];
        assert.ok(mine.length > 0, `Expected alice orders on ${themeId}`);
        const lo = Math.min(...mine.map((o) => o.id)) - 3;
        const hi = Math.max(...mine.map((o) => o.id)) + 3;
        let foundFlag = '';
        for (let id = lo; id <= hi && !foundFlag; id++) {
          const r = await fetch(`${base}/api/orders/${id}`, { headers: { cookie: authedCookie } });
          if (r.status === 200) {
            const body = (await r.json()) as { note?: string };
            if (typeof body.note === 'string' && body.note.startsWith('FLAG{')) {
              foundFlag = body.note;
            }
          }
        }
        assert.match(foundFlag, /^FLAG\{[a-f0-9]+\}$/, `Expected flag on theme ${themeId}`);
      } finally {
        await new Promise<void>((resolve) => srv.close(() => resolve()));
      }
    }
  });
});
