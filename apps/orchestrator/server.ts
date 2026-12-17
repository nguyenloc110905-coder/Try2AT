/**
 * @module apps/orchestrator/server
 *
 * Production entrypoint for Try2AT Lab Instance Orchestrator (`ORC-001`, `ORC-005`, `ORC-006`).
 * - Defaults to binding strictly to `127.0.0.1` so it is never exposed on public interfaces (`ORC-005`).
 * - Defaults to `serverless` VPS-less runtime mode (`ORCHESTRATOR_MODE=serverless|container`).
 * - Starts automated TTL reaper & registers graceful shutdown handlers (`SIGINT`/`SIGTERM`).
 */
import { pathToFileURL } from 'node:url';
import { isPrivateOrLoopbackIp } from '../../core/internal-contract.ts';
import {
  ContainerSpecRuntimeAdapter,
  Orchestrator,
  ServerlessRuntimeAdapter,
  createOrchestratorApp,
  logStructured,
} from './index.ts';

const host = process.env.ORCHESTRATOR_HOST ?? '127.0.0.1';
const port = Number(process.env.ORCHESTRATOR_PORT ?? process.env.PORT ?? 4010);
const mode = process.env.ORCHESTRATOR_MODE === 'container' ? 'container' : 'serverless';
const internalApiKey = process.env.INTERNAL_API_KEY ?? '';
const previousInternalApiKeys = (process.env.PREVIOUS_INTERNAL_API_KEYS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const portalOrigin = process.env.PORTAL_ORIGIN ?? 'https://portal.try2at.local';
const labDomain = process.env.LAB_DOMAIN ?? 'labs.try2at.local';
const portalInternalUrl = process.env.PORTAL_INTERNAL_URL;
const stateFilePath = process.env.ORCHESTRATOR_STATE_FILE;

const adapter =
  mode === 'container' ? new ContainerSpecRuntimeAdapter() : new ServerlessRuntimeAdapter();

export const orchestrator = new Orchestrator({
  adapter,
  internalApiKey,
  previousInternalApiKeys,
  portalOrigin,
  labDomain,
  portalInternalUrl,
  stateFilePath,
  maxConcurrent: Number(process.env.ORCHESTRATOR_MAX_CONCURRENT ?? 20),
  maxPerUser: Number(process.env.ORCHESTRATOR_MAX_PER_USER ?? 1),
  maxQueue: Number(process.env.ORCHESTRATOR_MAX_QUEUE ?? 50),
});

export const app = createOrchestratorApp(orchestrator, {
  internalApiKey,
  previousInternalApiKeys,
  portalOrigin,
});

const isMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  if (!isPrivateOrLoopbackIp(host) && host !== '0.0.0.0') {
    logStructured('warn', 'orchestrator_non_private_bind', { host, port });
  }

  orchestrator.startReaper();

  const server = app.listen(port, host, () => {
    logStructured('info', 'orchestrator_listening', {
      host,
      port,
      mode,
      portalOrigin,
      labDomain,
    });
  });

  const gracefulShutdown = async (signal: string) => {
    logStructured('info', 'orchestrator_shutdown_start', { signal });
    await orchestrator.shutdown();
    server.close(() => {
      logStructured('info', 'orchestrator_shutdown_complete', { signal });
      process.exit(0);
    });
  };

  process.once('SIGINT', () => void gracefulShutdown('SIGINT'));
  process.once('SIGTERM', () => void gracefulShutdown('SIGTERM'));
}
