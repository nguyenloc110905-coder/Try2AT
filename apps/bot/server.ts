/**
 * BOT-002 / BOT-003: Standalone Sandboxed Admin Visit Bot server entrypoint.
 */
import { BotService, MockBotRunner, PlaywrightBotDriver, createBotApp } from './index.ts';

const port = Number(process.env.PORT || 4300);
const allowedOrigins = (process.env.BOT_ALLOWED_ORIGINS || 'http://127.0.0.1:4100')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const portalOrigins = (process.env.BOT_PORTAL_ORIGINS || 'http://127.0.0.1:3000')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const allowedLocalTestHosts = (process.env.BOT_ALLOWED_LOCAL_HOSTS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const usePlaywright = process.env.BOT_DRIVER?.toLowerCase() === 'playwright';
const svc = new BotService({
  runner: usePlaywright ? new PlaywrightBotDriver() : new MockBotRunner(),
  guardrails: {
    allowedOrigins,
    portalOrigins,
    allowedLocalTestHosts,
    denyPublicInternet: true,
    maxRedirects: 3,
  },
  timeoutMs: Number(process.env.BOT_TIMEOUT_MS || 10_000),
  maxConcurrency: Number(process.env.BOT_MAX_CONCURRENCY || 2),
  maxQueueDepth: Number(process.env.BOT_MAX_QUEUE_DEPTH || 20),
});

// Periodic orphan browser process reaper (BOT-030)
setInterval(() => {
  void svc.reapOrphans();
}, 30_000).unref();

const app = createBotApp(svc, { internalKey: process.env.BOT_INTERNAL_KEY });

app.listen(port, '0.0.0.0', () => {
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      service: 'admin-bot',
      event: 'listening',
      port,
      allowedOriginsCount: allowedOrigins.length,
    }),
  );
});
