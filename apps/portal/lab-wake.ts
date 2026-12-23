import type { RequestHandler } from 'express';

const WAKE_EVERY_MS = 5 * 60_000;
const WAKE_TIMEOUT_MS = 90_000;

/**
 * Start the lab hub while the learner is still choosing a lab. On hosting that puts idle services
 * to sleep the hub needs most of a minute to answer again, and the first lab would open on an
 * error page. Fire-and-forget: a failure never affects the learner's own request.
 */
export function wakeLabHub(
  labUrlTemplate: string,
  opts: { fetchImpl?: typeof fetch; now?: () => number } = {},
): RequestHandler {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const now = opts.now ?? Date.now;
  let healthUrl: string | null = null;
  try {
    const url = new URL(labUrlTemplate.replace('{lab}', 'lab'));
    if (url.protocol === 'https:') healthUrl = `${url.origin}/healthz`;
  } catch {
    // Not a usable URL: nothing to wake.
  }
  let lastWakeAt = Number.NEGATIVE_INFINITY;

  return (_req, _res, next) => {
    if (healthUrl && now() - lastWakeAt >= WAKE_EVERY_MS) {
      lastWakeAt = now();
      void fetchImpl(healthUrl, { signal: AbortSignal.timeout(WAKE_TIMEOUT_MS) })
        .then((res) => res.body?.cancel())
        .catch(() => {});
    }
    next();
  };
}
