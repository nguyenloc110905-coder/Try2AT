/**
 * @module apps/orchestrator/quota
 *
 * Concurrency quota manager & fair FIFO queue with aging priority boost
 * and rolling-average wait time estimation (`ORC-029`..`ORC-037`, `ORC-054`, `ORC-059`).
 */

export interface QueueEntry {
  uid: string;
  labId: string;
  enqueuedAt: number;
  lastHeartbeatAt: number;
  priorityBoost: number;
  flag?: string;
  labSecret?: string;
  resources?: Record<string, unknown>;
}

export interface QuotaConfig {
  /** Global maximum concurrent active (`starting` + `running`) instances (`ORC-029`). */
  maxConcurrent: number;
  /** Maximum active instances per learner (default 1 per `ORC-035`, configurable 1..2). */
  maxPerUser: number;
  /** Maximum waiting queue depth (`ORC-030`, `ORC-036`). */
  maxQueue: number;
  /** Default average duration used before real samples arrive (`ORC-032`). */
  defaultAvgDurationMs: number;
  /** Wait duration after which a queued learner receives an aging priority boost (`ORC-037`). */
  agingThresholdMs: number;
  /** Heartbeat staleness window after which abandoned tabs are pruned from queue (`ORC-034`). */
  staleQueueMs: number;
}

export const DEFAULT_QUOTA_CONFIG: QuotaConfig = {
  maxConcurrent: 20,
  maxPerUser: 1,
  maxQueue: 50,
  defaultAvgDurationMs: 120_000,
  agingThresholdMs: 90_000,
  staleQueueMs: 120_000,
};

export interface EnqueueResult {
  position: number;
  estimatedWaitMs: number;
  queueLength: number;
  alreadyQueued: boolean;
}

export class QuotaQueueManager {
  private readonly cfg: QuotaConfig;
  private queue: QueueEntry[] = [];
  private observedDurationsMs: number[] = [];
  private readonly maxSamples = 50;

  constructor(cfg: Partial<QuotaConfig> = {}) {
    this.cfg = { ...DEFAULT_QUOTA_CONFIG, ...cfg };
  }

  get config(): Readonly<QuotaConfig> {
    return this.cfg;
  }

  /** Record a real observed instance session/turnaround duration for `ORC-032` wait estimation. */
  recordDurationSample(durationMs: number): void {
    if (!Number.isFinite(durationMs) || durationMs <= 0) return;
    this.observedDurationsMs.push(Math.min(durationMs, 3_600_000));
    if (this.observedDurationsMs.length > this.maxSamples) {
      this.observedDurationsMs.shift();
    }
  }

  /** Compute rolling average turnaround duration (`ORC-032`). */
  getAverageDurationMs(): number {
    if (this.observedDurationsMs.length === 0) return this.cfg.defaultAvgDurationMs;
    const sum = this.observedDurationsMs.reduce((a, b) => a + b, 0);
    return Math.round(sum / this.observedDurationsMs.length);
  }

  /** Current queue length. */
  size(): number {
    return this.queue.length;
  }

  /** Snapshot of the ordered queue. */
  list(): QueueEntry[] {
    return this.queue.map((q) => ({ ...q }));
  }

  /** Sort queue deterministically: aged learners first (`ORC-037`), then strict FIFO (`ORC-030`). */
  private reorder(now: number): void {
    for (const entry of this.queue) {
      const waitedMs = Math.max(0, now - entry.enqueuedAt);
      entry.priorityBoost = Math.floor(waitedMs / Math.max(1, this.cfg.agingThresholdMs));
    }
    this.queue.sort((a, b) => {
      if (b.priorityBoost !== a.priorityBoost) return b.priorityBoost - a.priorityBoost;
      return a.enqueuedAt - b.enqueuedAt;
    });
  }

  /** Estimate wait time for a 1-based queue position (`ORC-032`). */
  estimateWaitMs(position: number): number {
    const avg = this.getAverageDurationMs();
    return Math.max(1_000, Math.round((position / Math.max(1, this.cfg.maxConcurrent)) * avg));
  }

  /**
   * Add or refresh a `(uid, labId)` entry in the queue (`ORC-030`, `ORC-031`, `ORC-036`, `ORC-037`).
   * Returns `null` when the queue is full (`ORC-036`).
   */
  enqueue(
    entry: Omit<QueueEntry, 'enqueuedAt' | 'lastHeartbeatAt' | 'priorityBoost'> & {
      enqueuedAt?: number;
    },
    now = Date.now(),
  ): EnqueueResult | null {
    this.pruneStale(now);
    let existing = this.queue.find((q) => q.uid === entry.uid && q.labId === entry.labId);
    let alreadyQueued = false;
    if (existing) {
      alreadyQueued = true;
      existing.lastHeartbeatAt = now;
    } else {
      if (this.queue.length >= this.cfg.maxQueue) return null;
      existing = {
        ...entry,
        enqueuedAt: entry.enqueuedAt ?? now,
        lastHeartbeatAt: now,
        priorityBoost: 0,
      };
      this.queue.push(existing);
    }
    this.reorder(now);
    const idx = this.queue.findIndex((q) => q.uid === entry.uid && q.labId === entry.labId);
    const position = idx + 1;
    return {
      position,
      estimatedWaitMs: this.estimateWaitMs(position),
      queueLength: this.queue.length,
      alreadyQueued,
    };
  }

  /** Get current 1-based position & wait estimate for a queued learner (`ORC-031`). */
  getPosition(
    uid: string,
    labId: string,
    now = Date.now(),
  ): { position: number; estimatedWaitMs: number } | null {
    this.reorder(now);
    const idx = this.queue.findIndex((q) => q.uid === uid && q.labId === labId);
    if (idx === -1) return null;
    const position = idx + 1;
    return { position, estimatedWaitMs: this.estimateWaitMs(position) };
  }

  /** Pop the next eligible learner from the head of the queue (`ORC-033`, `ORC-037`). */
  dequeueNext(now = Date.now()): QueueEntry | null {
    this.pruneStale(now);
    this.reorder(now);
    return this.queue.shift() ?? null;
  }

  /** Remove a learner from the queue when they close the tab or cancel (`ORC-034`). */
  leave(uid: string, labId?: string): boolean {
    const before = this.queue.length;
    this.queue = this.queue.filter((q) =>
      labId ? !(q.uid === uid && q.labId === labId) : q.uid !== uid,
    );
    return this.queue.length < before;
  }

  /** Prune stale queue entries whose learner stopped polling / closed the tab (`ORC-034`). */
  pruneStale(now = Date.now()): number {
    const before = this.queue.length;
    this.queue = this.queue.filter((q) => now - q.lastHeartbeatAt <= this.cfg.staleQueueMs);
    return before - this.queue.length;
  }

  /** Clear the entire queue (used during emergency `stop-all`, `ORC-049`). */
  clear(): number {
    const count = this.queue.length;
    this.queue = [];
    return count;
  }

  /** Restore persisted queue snapshot after restart (`ORC-007`). */
  restore(entries: readonly QueueEntry[]): void {
    this.queue = entries.map((e) => ({ ...e }));
  }
}
