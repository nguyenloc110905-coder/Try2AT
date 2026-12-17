/**
 * @module apps/bot/playwright-driver
 *
 * Production headless Chromium driver implementing `BotBrowserRunner` via dynamic
 * `import('playwright')` when installed, with graceful diagnostic fallback in
 * lightweight/serverless environments where Playwright binaries are not present.
 *
 * Security guardrails enforced on EVERY visit:
 * - Headless Chromium launched with `--disable-dev-shm-usage` and hardened flags (`createPlaywrightLaunchPolicy`)
 * - Fresh ephemeral `browser.newContext({ acceptDownloads: false, serviceWorkers: 'block', permissions: [] })`
 * - Strict `page.route` wildcard interception aborting any non-allowlisted origin, private/loopback/metadata IP,
 *   portal origin, non-http(s) scheme, or disallowed redirect
 * - Scoped lab cookie injected exclusively for the validated target origin
 * - Hard abort/timeout integration via `ctx.signal`
 * - Guaranteed `context.close()` & `browser.close()` in `finally`
 */
import { randomBytes } from 'node:crypto';
import { validateBotRedirect, validateBotTargetUrl } from './guardrails.ts';
import {
  BotPolicyViolationError,
  createPlaywrightLaunchPolicy,
  type BotBrowserRunner,
  type BotVisitContext,
  type BotVisitExecutionResult,
} from './runner.ts';

export class PlaywrightUnavailableError extends Error {
  readonly code = 'PLAYWRIGHT_UNAVAILABLE';
  constructor(cause?: unknown) {
    const detail = cause instanceof Error ? ` (${cause.message})` : '';
    super(
      `Playwright browser runtime is not installed in this environment${detail}. ` +
        `Install the optional "playwright" package and Chromium binary ("npx playwright install chromium"), ` +
        `or run BotService with the serverless MockBotRunner.`,
    );
    this.name = 'PlaywrightUnavailableError';
  }
}

export interface PlaywrightRequestLike {
  url(): string;
  isNavigationRequest?(): boolean;
  resourceType?(): string;
}

export interface PlaywrightRouteLike {
  request(): PlaywrightRequestLike;
  abort(errorCode?: string): Promise<void>;
  continue(): Promise<void>;
}

export interface PlaywrightPageLike {
  route(
    urlPattern: string,
    handler: (route: PlaywrightRouteLike) => Promise<void> | void,
  ): Promise<void>;
  goto(url: string, opts?: { waitUntil?: string; timeout?: number }): Promise<unknown>;
  click(selector: string, opts?: { timeout?: number }): Promise<void>;
  fill(selector: string, value: string, opts?: { timeout?: number }): Promise<void>;
  waitForTimeout(ms: number): Promise<void>;
  on?(event: string, listener: (...args: never[]) => void): void;
  close?(): Promise<void>;
}

export interface PlaywrightContextLike {
  addCookies(
    cookies: Array<{
      name: string;
      value: string;
      url: string;
      httpOnly?: boolean;
      secure?: boolean;
      sameSite?: 'Lax' | 'Strict' | 'None';
    }>,
  ): Promise<void>;
  newPage(): Promise<PlaywrightPageLike>;
  close(): Promise<void>;
}

export interface PlaywrightBrowserLike {
  newContext(opts: Record<string, unknown>): Promise<PlaywrightContextLike>;
  close(): Promise<void>;
}

export interface PlaywrightModuleLike {
  chromium: {
    launch(opts: {
      headless: boolean;
      args: string[];
      timeout?: number;
    }): Promise<PlaywrightBrowserLike>;
  };
}

export interface PlaywrightBotDriverOptions {
  /** Optional custom Playwright module loader (used by tests to inject deterministic mocks). */
  loadPlaywright?: () => Promise<PlaywrightModuleLike>;
  /** Hard launch/navigation timeout in ms (defaults to `10000`). */
  navigationTimeoutMs?: number;
}

async function defaultLoadPlaywright(): Promise<PlaywrightModuleLike> {
  // Use dynamic specifier variable so TypeScript builds cleanly even when `playwright` is not installed locally.
  const moduleName: string = 'playwright';
  try {
    const mod = (await import(moduleName)) as Partial<PlaywrightModuleLike> & {
      default?: Partial<PlaywrightModuleLike>;
    };
    const resolved = mod.chromium ? mod : mod.default;
    if (!resolved?.chromium?.launch) {
      throw new Error('Missing chromium.launch export');
    }
    return resolved as PlaywrightModuleLike;
  } catch (err) {
    throw new PlaywrightUnavailableError(err);
  }
}

/**
 * Production Playwright headless Chromium runner (`BotBrowserRunner`).
 */
export class PlaywrightBotDriver implements BotBrowserRunner {
  readonly engine = 'playwright';
  private readonly loadPlaywright: () => Promise<PlaywrightModuleLike>;
  private readonly navigationTimeoutMs: number;

  constructor(opts: PlaywrightBotDriverOptions = {}) {
    this.loadPlaywright = opts.loadPlaywright ?? defaultLoadPlaywright;
    this.navigationTimeoutMs = Math.max(500, opts.navigationTimeoutMs ?? 10_000);
  }

  async visit(ctx: BotVisitContext): Promise<BotVisitExecutionResult> {
    const initialCheck = validateBotTargetUrl(ctx.url, ctx.guardrails);
    if (!initialCheck.allowed || !initialCheck.normalizedUrl || !initialCheck.origin) {
      throw new BotPolicyViolationError(
        initialCheck.code ?? 'ORIGIN_NOT_ALLOWLISTED',
        initialCheck.reason ?? 'URL blocked by guardrail policy',
      );
    }

    if (ctx.cookie.origin !== initialCheck.origin) {
      throw new BotPolicyViolationError(
        'COOKIE_ORIGIN_MISMATCH',
        'Refusing to inject cookie for mismatched origin.',
      );
    }

    const pw = await this.loadPlaywright();
    const policy = createPlaywrightLaunchPolicy();
    const profileId = `pw_${randomBytes(6).toString('hex')}`;

    let browser: PlaywrightBrowserLike | null = null;
    let context: PlaywrightContextLike | null = null;
    let page: PlaywrightPageLike | null = null;
    let stepsExecuted = 0;
    let redirectsFollowed = 0;
    let policyViolation: BotPolicyViolationError | null = null;

    const closeSafely = async () => {
      if (page?.close) {
        await page.close().catch(() => undefined);
        page = null;
      }
      if (context) {
        await context.close().catch(() => undefined);
        context = null;
      }
      if (browser) {
        await browser.close().catch(() => undefined);
        browser = null;
      }
    };

    ctx.tracker.register({
      profileId,
      startedAt: Date.now(),
      cleanup: () => closeSafely(),
    });

    const onAbort = () => {
      void closeSafely();
    };
    ctx.signal.addEventListener('abort', onAbort, { once: true });

    try {
      if (ctx.signal.aborted) throw new Error('Bot timeout');

      browser = await pw.chromium.launch({
        headless: policy.headless,
        args: [...policy.launchArgs],
        timeout: this.navigationTimeoutMs,
      });

      context = await browser.newContext({
        ...policy.contextOptions,
        acceptDownloads: false,
      });

      await context.addCookies([
        {
          name: ctx.cookie.name,
          value: ctx.cookie.value,
          url: ctx.cookie.origin,
          httpOnly: ctx.cookie.httpOnly,
          secure: ctx.cookie.secure,
          sameSite: ctx.cookie.sameSite,
        },
      ]);

      page = await context.newPage();

      // Block any browser download triggers unconditionally
      page.on?.('download', (download: { cancel?: () => Promise<void> }) => {
        policyViolation ??= new BotPolicyViolationError(
          'DOWNLOAD_BLOCKED',
          'File downloads are strictly disabled in Admin Bot sessions.',
        );
        void download?.cancel?.().catch(() => undefined);
      });

      const maxRedirects = ctx.guardrails.maxRedirects ?? 3;
      let navCount = 0;

      // Strict network interceptor: block any non-allowlisted origin, private/metadata IP, or portal access
      await page.route('**/*', async (route) => {
        const req = route.request();
        const reqUrl = req.url();
        const check = validateBotTargetUrl(reqUrl, ctx.guardrails);
        if (!check.allowed) {
          policyViolation ??= new BotPolicyViolationError(
            check.code ?? 'EGRESS_BLOCKED',
            `Blocked disallowed outbound request: ${check.reason ?? reqUrl}`,
          );
          await route.abort('blockedbyclient');
          return;
        }
        if (req.isNavigationRequest?.()) {
          navCount += 1;
          if (navCount > maxRedirects + 1) {
            policyViolation ??= new BotPolicyViolationError(
              'REDIRECT_LIMIT',
              'Maximum redirect hops exceeded in Admin Bot session.',
            );
            await route.abort('blockedbyclient');
            return;
          }
          if (navCount > 1) {
            redirectsFollowed += 1;
          }
        }
        await route.continue();
      });

      if (ctx.signal.aborted) throw new Error('Bot timeout');
      let currentUrl = initialCheck.normalizedUrl;
      await page.goto(currentUrl, {
        waitUntil: 'domcontentloaded',
        timeout: this.navigationTimeoutMs,
      });
      stepsExecuted += 1;
      if (policyViolation) throw policyViolation;

      for (const step of ctx.scenario.steps) {
        if (ctx.signal.aborted) throw new Error('Bot timeout');
        if (step.action === 'goto') {
          const stepCheck = validateBotRedirect(currentUrl, step.url, ctx.guardrails);
          if (!stepCheck.allowed || !stepCheck.normalizedUrl) {
            throw new BotPolicyViolationError(
              stepCheck.code ?? 'SCENARIO_URL_BLOCKED',
              `Blocked scenario navigation: ${stepCheck.reason ?? step.url}`,
            );
          }
          currentUrl = stepCheck.normalizedUrl;
          await page.goto(currentUrl, {
            waitUntil: 'domcontentloaded',
            timeout: this.navigationTimeoutMs,
          });
          stepsExecuted += 1;
        } else if (step.action === 'wait') {
          await page.waitForTimeout(Math.min(step.ms, this.navigationTimeoutMs));
          stepsExecuted += 1;
        } else if (step.action === 'click') {
          await page.click(step.selector, { timeout: Math.min(5_000, this.navigationTimeoutMs) });
          stepsExecuted += 1;
        } else if (step.action === 'fill') {
          await page.fill(step.selector, step.value, {
            timeout: Math.min(5_000, this.navigationTimeoutMs),
          });
          stepsExecuted += 1;
        }
        if (policyViolation) throw policyViolation;
      }

      if (ctx.scenario.waitAfterLoadMs > 0) {
        if (ctx.signal.aborted) throw new Error('Bot timeout');
        await page.waitForTimeout(Math.min(ctx.scenario.waitAfterLoadMs, this.navigationTimeoutMs));
        stepsExecuted += 1;
      }

      if (policyViolation) throw policyViolation;
      return {
        profileId,
        stepsExecuted,
        redirectsFollowed,
      };
    } finally {
      ctx.signal.removeEventListener('abort', onAbort);
      await closeSafely();
      await ctx.tracker.release(profileId);
    }
  }
}

export { PlaywrightBotDriver as PlaywrightBrowserRunner };
