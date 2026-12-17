/**
 * @module apps/orchestrator/reaper
 *
 * Automated TTL reaper & orphan sweeper (`ORC-019`, `ORC-020`, `ORC-024`..`ORC-027`, `ORC-055`).
 * Runs periodically (default every 15s, guaranteeing expiry reclamation well under 60s)
 * and supports graceful shutdown without dangling intervals.
 */

export interface ReaperSweepStats {
  sweptAt: number;
  expiredCount: number;
  promotedCount: number;
  prunedOrphans: number;
}

export interface ReaperTarget {
  sweepExpired(now?: number): Promise<ReaperSweepStats>;
}

export class InstanceReaper {
  private timer: ReturnType<typeof setInterval> | null = null;
  private sweeping = false;
  private readonly intervalMs: number;
  private readonly target: ReaperTarget;
  private lastStats: ReaperSweepStats | null = null;

  constructor(target: ReaperTarget, opts: { intervalMs?: number } = {}) {
    this.target = target;
    this.intervalMs = Math.max(50, opts.intervalMs ?? 15_000);
  }

  /** Start the background TTL reaper interval (`unref()` so CLI/test processes exit cleanly). */
  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.sweepOnce().catch(() => undefined);
    }, this.intervalMs);
    this.timer.unref?.();
  }

  /** Stop the background reaper gracefully. */
  stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  isRunning(): boolean {
    return this.timer !== null;
  }

  getLastStats(): ReaperSweepStats | null {
    return this.lastStats;
  }

  /** Execute a single deterministic reaper sweep (idempotent & non-reentrant). */
  async sweepOnce(now = Date.now()): Promise<ReaperSweepStats> {
    if (this.sweeping) {
      return (
        this.lastStats ?? {
          sweptAt: now,
          expiredCount: 0,
          promotedCount: 0,
          prunedOrphans: 0,
        }
      );
    }
    this.sweeping = true;
    try {
      const stats = await this.target.sweepExpired(now);
      this.lastStats = stats;
      return stats;
    } finally {
      this.sweeping = false;
    }
  }
}
