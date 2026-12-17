/**
 * BOT-001 / BOT-008..014 / BOT-019 / BOT-020 / BOT-030:
 * Pluggable browser runner adapter:
 * - `PlaywrightLaunchPolicy` captures hardened Chromium launch/context flags
 *   (ephemeral incognito context, `acceptDownloads: false`, strict route interception, zero persistent profile).
 * - `MockBotRunner` provides a deterministic in-process runner for VPS-less serverless & CI testing.
 */
import { randomBytes } from 'node:crypto';
import type { BotScopedCookie } from './cookies.ts';
import {
  validateBotRedirect,
  validateBotTargetUrl,
  type BotGuardrailConfig,
} from './guardrails.ts';
import type { BrowserProcessTracker } from './queue.ts';
import type { BotScenario } from './scenarios.ts';

export class BotPolicyViolationError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface BotVisitContext {
  url: string;
  labId: string;
  tenantId: string;
  cookie: BotScopedCookie;
  scenario: BotScenario;
  guardrails: BotGuardrailConfig;
  signal: AbortSignal;
  tracker: BrowserProcessTracker;
}

export interface BotVisitExecutionResult {
  profileId: string;
  stepsExecuted: number;
  redirectsFollowed: number;
}

export interface BotBrowserRunner {
  readonly engine: string;
  visit(ctx: BotVisitContext): Promise<BotVisitExecutionResult>;
}

/**
 * BOT-001 / BOT-011 / BOT-012 / BOT-013:
 * Hardened Playwright Chromium configuration used when the Playwright adapter is active.
 */
export function createPlaywrightLaunchPolicy() {
  return {
    engine: 'playwright' as const,
    browser: 'chromium' as const,
    headless: true,
    launchArgs: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-default-apps',
      '--disable-sync',
      '--disable-translate',
      '--metrics-recording-only',
      '--mute-audio',
      '--no-first-run',
      '--safebrowsing-disable-auto-update',
      '--js-flags=--max-old-space-size=192',
    ],
    contextOptions: {
      acceptDownloads: false,
      ignoreHTTPSErrors: false,
      bypassCSP: false,
      javaScriptEnabled: true,
      permissions: [] as string[],
      serviceWorkers: 'block' as const,
    },
  };
}

export interface MockPageSimulation {
  redirectTo?: string;
  triggersDownload?: boolean;
  subresourceUrls?: string[];
  delayMs?: number;
  transientFailOnce?: boolean;
  /** Simulated HTML body (MUST NEVER appear in logs or API responses!). */
  sensitiveHtml?: string;
}

/**
 * Deterministic in-process browser runner for serverless & CI environments.
 * Faithfully enforces every Playwright runtime guardrail:
 * - Fresh ephemeral profile created & unconditionally destroyed in `finally` (`BOT-013`, `BOT-014`)
 * - Rejects downloads (`BOT-011`)
 * - Validates redirects (`BOT-010`) and subresource URLs (`BOT-008`, `BOT-009`) against `guardrails`
 * - Injects scoped cookie ONLY into the matching target origin (`BOT-015`..`BOT-017`)
 * - Executes default wait or custom `lab.yaml` scenario steps (`BOT-019`, `BOT-020`)
 */
export class MockBotRunner implements BotBrowserRunner {
  readonly engine = 'playwright';
  private readonly transientFailed = new Set<string>();
  public readonly executedScenarios: Array<{
    profileId: string;
    url: string;
    cookieOrigin: string;
    cookieName: string;
    scenarioName: string;
    actions: string[];
  }> = [];

  constructor(
    private readonly resolver?: (
      url: string,
      ctx: BotVisitContext,
    ) => MockPageSimulation | Promise<MockPageSimulation>,
  ) {}

  async visit(ctx: BotVisitContext): Promise<BotVisitExecutionResult> {
    const profileId = `profile_${randomBytes(6).toString('hex')}`;
    const actions: string[] = [];
    let redirectsFollowed = 0;

    ctx.tracker.register({
      profileId,
      startedAt: Date.now(),
      cleanup: () => {
        // Ephemeral profile destroyed — zero disk state retained (BOT-014)
      },
    });

    try {
      const initialCheck = validateBotTargetUrl(ctx.url, ctx.guardrails);
      if (!initialCheck.allowed || !initialCheck.normalizedUrl) {
        throw new BotPolicyViolationError(
          initialCheck.code ?? 'ORIGIN_NOT_ALLOWLISTED',
          initialCheck.reason ?? 'URL blocked by guardrail policy',
        );
      }

      // Cookie MUST belong exclusively to target origin
      if (ctx.cookie.origin !== initialCheck.origin) {
        throw new BotPolicyViolationError(
          'COOKIE_ORIGIN_MISMATCH',
          'Refusing to inject cookie for mismatched origin.',
        );
      }

      let currentUrl = initialCheck.normalizedUrl;
      const maxRedirects = ctx.guardrails.maxRedirects ?? 3;

      for (let hop = 0; hop <= maxRedirects; hop++) {
        if (ctx.signal.aborted) throw new Error('Bot timeout');

        const sim = (await this.resolver?.(currentUrl, ctx)) ?? {};
        if (sim.transientFailOnce && !this.transientFailed.has(currentUrl)) {
          this.transientFailed.add(currentUrl);
          throw new Error('Transient browser launch failure');
        }

        if (sim.delayMs && sim.delayMs > 0) {
          await new Promise<void>((resolve, reject) => {
            const t = setTimeout(resolve, sim.delayMs);
            ctx.signal.addEventListener(
              'abort',
              () => {
                clearTimeout(t);
                reject(new Error('Bot timeout'));
              },
              { once: true },
            );
          });
        }

        if (sim.triggersDownload) {
          throw new BotPolicyViolationError(
            'DOWNLOAD_BLOCKED',
            'Tải tệp bị vô hiệu hoá trong phiên trình duyệt bot.',
          );
        }

        // Subresource / outbound egress check (BOT-008 / BOT-009)
        for (const subUrl of sim.subresourceUrls ?? []) {
          const subCheck = validateBotTargetUrl(subUrl, ctx.guardrails);
          if (!subCheck.allowed) {
            throw new BotPolicyViolationError(
              subCheck.code ?? 'EGRESS_BLOCKED',
              `Chặn truy cập tài nguyên ngoài vùng cho phép: ${subCheck.reason ?? subUrl}`,
            );
          }
        }

        if (sim.redirectTo) {
          if (hop >= maxRedirects) {
            throw new BotPolicyViolationError('REDIRECT_LIMIT', 'Quá số lần chuyển hướng tối đa.');
          }
          const redirCheck = validateBotRedirect(currentUrl, sim.redirectTo, ctx.guardrails);
          if (!redirCheck.allowed || !redirCheck.normalizedUrl) {
            throw new BotPolicyViolationError(
              redirCheck.code ?? 'REDIRECT_BLOCKED',
              `Chuyển hướng bị chặn: ${redirCheck.reason ?? 'disallowed target'}`,
            );
          }
          redirectsFollowed += 1;
          currentUrl = redirCheck.normalizedUrl;
          actions.push(`redirect:${currentUrl}`);
          continue;
        }

        actions.push(`goto:${currentUrl}`);
        break;
      }

      // Execute custom per-lab scenario steps (BOT-020)
      for (const step of ctx.scenario.steps) {
        if (ctx.signal.aborted) throw new Error('Bot timeout');
        if (step.action === 'goto') {
          const stepCheck = validateBotRedirect(currentUrl, step.url, ctx.guardrails);
          if (!stepCheck.allowed || !stepCheck.normalizedUrl) {
            throw new BotPolicyViolationError(
              stepCheck.code ?? 'SCENARIO_URL_BLOCKED',
              `Bước kịch bản bị chặn: ${stepCheck.reason ?? step.url}`,
            );
          }
          currentUrl = stepCheck.normalizedUrl;
          actions.push(`step:goto:${currentUrl}`);
        } else if (step.action === 'wait') {
          await new Promise<void>((resolve, reject) => {
            const t = setTimeout(resolve, Math.min(step.ms, 200));
            ctx.signal.addEventListener(
              'abort',
              () => {
                clearTimeout(t);
                reject(new Error('Bot timeout'));
              },
              { once: true },
            );
          });
          actions.push(`step:wait:${step.ms}`);
        } else if (step.action === 'click') {
          actions.push(`step:click:${step.selector}`);
        } else if (step.action === 'fill') {
          actions.push(`step:fill:${step.selector}`);
        }
      }

      if (ctx.scenario.waitAfterLoadMs > 0) {
        const waitSlice = Math.min(ctx.scenario.waitAfterLoadMs, 50);
        await new Promise<void>((resolve, reject) => {
          const t = setTimeout(resolve, waitSlice);
          ctx.signal.addEventListener(
            'abort',
            () => {
              clearTimeout(t);
              reject(new Error('Bot timeout'));
            },
            { once: true },
          );
        });
        actions.push(`waitAfterLoad:${ctx.scenario.waitAfterLoadMs}`);
      }

      this.executedScenarios.push({
        profileId,
        url: currentUrl,
        cookieOrigin: ctx.cookie.origin,
        cookieName: ctx.cookie.name,
        scenarioName: ctx.scenario.name,
        actions,
      });

      return {
        profileId,
        stepsExecuted: actions.length,
        redirectsFollowed,
      };
    } finally {
      await ctx.tracker.release(profileId);
    }
  }
}
