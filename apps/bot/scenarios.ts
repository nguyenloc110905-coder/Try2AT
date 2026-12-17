/**
 * BOT-019 / BOT-020 / BOT-023 / BOT-024:
 * Default admin review scenario, custom per-lab `lab.yaml` scenario schema & executor,
 * and minimal learner-facing "Report URL to Admin" UI widget.
 */
import { z } from 'zod';
import { escHtml } from '../lab-shop/ui.ts';

export const BotScenarioStepSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('goto'), url: z.string().min(1) }),
  z.object({ action: z.literal('wait'), ms: z.number().int().min(0).max(15_000) }),
  z.object({ action: z.literal('click'), selector: z.string().min(1).max(200) }),
  z.object({
    action: z.literal('fill'),
    selector: z.string().min(1).max(200),
    value: z.string().max(1000),
  }),
]);

export const BotScenarioSchema = z.object({
  name: z.string().trim().min(1).max(80).default('default-admin-review'),
  waitAfterLoadMs: z.number().int().min(0).max(15_000).default(1_500),
  steps: z.array(BotScenarioStepSchema).max(20).default([]),
});

export type BotScenarioStep = z.infer<typeof BotScenarioStepSchema>;
export type BotScenario = z.infer<typeof BotScenarioSchema>;

/** BOT-019: Default admin visit scenario (open URL, pause to simulate reading report, close). */
export function buildDefaultAdminScenario(waitAfterLoadMs = 1_500): BotScenario {
  return BotScenarioSchema.parse({
    name: 'default-admin-review',
    waitAfterLoadMs,
    steps: [],
  });
}

/** BOT-020: Parse and validate a custom scenario declared in `lab.yaml` (`bot.scenario`). */
export function parseLabBotScenario(raw: unknown): BotScenario {
  if (!raw) return buildDefaultAdminScenario();
  return BotScenarioSchema.parse(raw);
}

/**
 * BOT-023 / BOT-024: Reusable learner UI widget for submitting a lab URL to the Admin Bot.
 * Displays job progress (`queued` / `running` / `completed` / `failed`) without ever exposing
 * internal page HTML, cookies, or error traces.
 */
export function renderBotSubmitWidget(opts: {
  actionPath: string;
  title?: string;
  placeholder?: string;
  lastJobId?: string;
  lastStatus?: 'queued' | 'running' | 'completed' | 'failed';
}): string {
  const statusBanner = opts.lastStatus
    ? `<div class="alert ${opts.lastStatus === 'completed' ? 'alert-ok' : opts.lastStatus === 'failed' ? 'alert-err' : ''}" role="status">
        Admin Bot job <code>${escHtml(opts.lastJobId ?? '')}</code>:
        <strong>${
          opts.lastStatus === 'completed'
            ? 'Visit completed.'
            : opts.lastStatus === 'failed'
              ? 'Visit failed or was rejected by safety policy.'
              : 'Processing visit...'
        }</strong>
      </div>`
    : '';

  return `<section class="panel" aria-label="Report URL to Admin Bot">
    <h2>${escHtml(opts.title ?? 'Report Page to Admin Reviewer')}</h2>
    <p style="color:var(--muted);font-size:0.9rem">Submit an in-lab URL for the automated admin reviewer to open. Only links belonging to this lab workspace are accepted.</p>
    ${statusBanner}
    <form method="post" action="${escHtml(opts.actionPath)}" style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center">
      <input type="url" name="url" required placeholder="${escHtml(opts.placeholder ?? 'https://lab.local/...')}" aria-label="Lab URL to report" style="flex:1;min-width:240px" />
      <button class="btn" type="submit">Send to Admin</button>
    </form>
  </section>`;
}
