/**
 * In-memory copy of the last GET responses, so going back to a page shows it at once while it
 * refreshes, and two components asking for the same path share one request.
 */
const MAX_AGE_MS = 5 * 60_000;

const saved = new Map<string, { data: unknown; at: number }>();
const running = new Map<string, Promise<unknown>>();
let generation = 0;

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
