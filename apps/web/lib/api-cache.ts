/**
 * In-memory copy of the last GET responses, so going back to a page shows it at once while it
 * refreshes, and two components asking for the same path share one request.
 */
const MAX_AGE_MS = 5 * 60_000;

const saved = new Map<string, { data: unknown; at: number }>();
const running = new Map<string, Promise<unknown>>();
let generation = 0;

/**
 * Home's data also stays in the browser between visits, so a returning learner sees Home at once
 * while an idle server wakes up. It is dropped on sign-in, sign-out and an expired session.
 */
const KEPT_PATHS = new Set(['/me', '/home', '/me/analytics', '/me/missions']);
const KEPT_MAX_AGE_MS = 7 * 24 * 60 * 60_000;
const KEPT_PREFIX = 'try2at.page.';

function keepForNextVisit(path: string, data: unknown): void {
  if (!KEPT_PATHS.has(path)) return;
  try {
    globalThis.localStorage?.setItem(KEPT_PREFIX + path, JSON.stringify({ data, at: Date.now() }));
  } catch {
    // Storage is full or blocked: the page simply loads from the server.
  }
}

/** Only for the first load of a tab: after a write the kept copy may contradict what was done. */
export function readKeptPage<T>(path: string | null, now = Date.now()): T | null {
  if (!path || generation !== 0 || !KEPT_PATHS.has(path)) return null;
  try {
    const kept = JSON.parse(globalThis.localStorage?.getItem(KEPT_PREFIX + path) ?? 'null');
    return kept && now - kept.at < KEPT_MAX_AGE_MS ? (kept.data as T) : null;
  } catch {
    return null;
  }
}

export function forgetKeptPages(): void {
  try {
    for (const path of KEPT_PATHS) globalThis.localStorage?.removeItem(KEPT_PREFIX + path);
  } catch {
    // Nothing was kept when storage is blocked.
  }
}

/** Any write can change what every path returns, and signing in or out changes who is asking. */
export function clearApiCache(): void {
  generation += 1;
  saved.clear();
  running.clear();
}

export function readApiCache<T>(path: string | null, now = Date.now()): T | null {
  const hit = path ? saved.get(path) : undefined;
  return hit && now - hit.at < MAX_AGE_MS ? (hit.data as T) : null;
}

export function fetchShared<T>(path: string, load: (path: string) => Promise<T>): Promise<T> {
  const current = running.get(path);
  if (current) return current as Promise<T>;
  const startedIn = generation;
  const request = load(path).then(
    (data) => {
      if (startedIn === generation) {
        saved.set(path, { data, at: Date.now() });
        keepForNextVisit(path, data);
        running.delete(path);
      }
      return data;
    },
    (error: unknown) => {
      if (startedIn === generation) {
        saved.delete(path);
        running.delete(path);
      }
      throw error;
    },
  );
  running.set(path, request);
  return request;
}
