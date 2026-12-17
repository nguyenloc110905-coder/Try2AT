/**
 * BOT-021 / BOT-022 / BOT-030:
 * Bounded visit queue, concurrency cap, per-tenant+lab rate limiter,
 * deterministic retry policy, and orphan browser process reaper.
 */

export class BotRateLimitError extends Error {
  constructor(
    public readonly retryAfterMs: number,
    message = 'Vượt quá giới hạn số lần gọi Admin Bot. Vui lòng thử lại sau.',
  ) {
    super(message);
  }
}

export class BotQueueFullError extends Error {
  constructor(message = 'Hàng đợi Admin Bot đang đầy. Vui lòng thử lại sau.') {
    super(message);
  }
}

export interface RateLimitCheck {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

/** BOT-022: Sliding-window rate limiter keyed by `(tenantId, labId)`. */
export class BotRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number = 6,
    private readonly windowMs: number = 60_000,
  ) {}

  consume(tenantId: string, labId: string, now = Date.now()): RateLimitCheck {
    const key = `${tenantId}::${labId}`;
    const cutoff = now - this.windowMs;
    const recent = (this.buckets.get(key) ?? []).filter((t) => t > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterMs = Math.max(1, oldest + this.windowMs - now);
      this.buckets.set(key, recent);
      return { allowed: false, remaining: 0, retryAfterMs };
    }

    recent.push(now);
    this.buckets.set(key, recent);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterMs: 0,
    };
  }

  reset(): void {
    this.buckets.clear();
  }
}

/** BOT-021: Bounded FIFO queue enforcing `maxConcurrency` and `maxQueueDepth`. */
export class BoundedVisitQueue {
  private active = 0;
  private readonly pending: Array<() => void> = [];

  constructor(
    public readonly maxConcurrency: number = 2,
    public readonly maxQueueDepth: number = 20,
  ) {}

  get activeCount(): number {
    return this.active;
  }

  get queuedCount(): number {
    return this.pending.length;
  }

  async enqueue<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrency) {
      if (this.pending.length >= this.maxQueueDepth) {
        throw new BotQueueFullError();
      }
      await new Promise<void>((resolve) => {
        this.pending.push(resolve);
      });
    }

    this.active += 1;
    try {
      return await task();
    } finally {
      this.active -= 1;
      const next = this.pending.shift();
      if (next) next();
    }
  }
}

export interface RetryPolicy {
  maxRetries: number;
  baseDelayMs: number;
  isRetryable: (err: unknown) => boolean;
}

export const DEFAULT_BOT_RETRY_POLICY: RetryPolicy = {
  maxRetries: 1,
  baseDelayMs: 100,
  isRetryable(err: unknown): boolean {
    if (!(err instanceof Error)) return false;
    // Never retry security policy blocks, validation errors, or hard timeouts
    return /transient|browser launch|target closed/i.test(err.message);
  },
};

export async function runWithRetry<T>(
  fn: () => Promise<T>,
  policy: RetryPolicy = DEFAULT_BOT_RETRY_POLICY,
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= policy.maxRetries || !policy.isRetryable(err)) {
        throw err;
      }
      attempt += 1;
      await new Promise((r) => setTimeout(r, policy.baseDelayMs * attempt));
    }
  }
}

export interface TrackedBrowserHandle {
  profileId: string;
  startedAt: number;
  cleanup: () => Promise<void> | void;
}

/**
 * BOT-013 / BOT-014 / BOT-030:
 * Tracks every live browser profile/process handle so none survive visit completion or timeout.
 */
export class BrowserProcessTracker {
  private readonly live = new Map<string, TrackedBrowserHandle>();
  private totalCreated = 0;
  private totalDestroyed = 0;

  register(handle: TrackedBrowserHandle): void {
    this.totalCreated += 1;
    this.live.set(handle.profileId, handle);
  }

  async release(profileId: string): Promise<boolean> {
    const handle = this.live.get(profileId);
    if (!handle) return false;
    this.live.delete(profileId);
    try {
      await handle.cleanup();
    } finally {
      this.totalDestroyed += 1;
    }
    return true;
  }

  /** Sweep any stale browser handles older than `maxAgeMs` (orphan process reaper). */
  async reapOrphans(maxAgeMs: number, now = Date.now()): Promise<number> {
    let reaped = 0;
    for (const [id, handle] of [...this.live.entries()]) {
      if (now - handle.startedAt >= maxAgeMs) {
        await this.release(id);
        reaped += 1;
      }
    }
    return reaped;
  }

  get activeCount(): number {
    return this.live.size;
  }

  get stats() {
    return {
      active: this.live.size,
      totalCreated: this.totalCreated,
      totalDestroyed: this.totalDestroyed,
    };
  }
}
