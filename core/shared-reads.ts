import type { ActivityEvent } from './schema.ts';
import type { PortalStore, ProgressEntry, Submission, User } from './store.ts';

/**
 * Short-lived, single-flight cache for the platform-wide collection scans that leaderboard-style
 * pages repeat on every view. Each scan costs one billed Firestore read per document, so without
 * this every page view pays for the whole platform.
 *
 * Other learners' rows may be up to `ttlMs` old. The caller's own rows are always read fresh.
 */
export class SharedReads {
  private readonly entries = new Map<string, { expiresAt: number; value: Promise<unknown> }>();

  constructor(
    private readonly store: PortalStore,
    /** `0` disables caching (in-memory stores are already O(1)). */
    private readonly ttlMs: number,
    private readonly now: () => number = () => Date.now(),
  ) {}

  cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    if (this.ttlMs <= 0) return load();
    const hit = this.entries.get(key);
    if (hit && hit.expiresAt > this.now()) return hit.value as Promise<T>;
    const value = load();
    const entry = { expiresAt: this.now() + this.ttlMs, value };
    this.entries.set(key, entry);
    // A failed scan must not be served again.
    value.catch(() => {
      if (this.entries.get(key) === entry) this.entries.delete(key);
    });
    return value;
  }

  /** All users, with the caller's own record taken from the current request. */
  async users(me?: User): Promise<User[]> {
    const users = await this.cached('users', () => this.store.listUsers());
    if (!me) return [...users];
    return users.some((u) => u.id === me.id)
      ? users.map((u) => (u.id === me.id ? me : u))
      : [...users, me];
  }

  /** All progress, with the caller's own entries read fresh so a new solve shows immediately. */
  async allProgress(uid?: string): Promise<ProgressEntry[]> {
    const all = this.cached('progress', () => this.store.listAllProgress());
    if (!uid || this.ttlMs <= 0) return [...(await all)];
    const [entries, own] = await Promise.all([all, this.store.listUserProgress(uid)]);
    return [...entries.filter((e) => e.uid !== uid), ...own];
  }

  async recentEvents(limit: number): Promise<ActivityEvent[]> {
    return [...(await this.cached(`events:${limit}`, () => this.store.listEvents(limit)))];
  }

  async recentSubmissions(limit: number): Promise<Submission[]> {
    return [
      ...(await this.cached(`submissions:${limit}`, () => this.store.listSubmissions({ limit }))),
    ];
  }
}
