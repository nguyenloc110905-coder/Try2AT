import { nowMs, type AppliedMigration } from './schema.ts';
import type { PortalStore } from './store.ts';

export interface MigrationStepResult {
  id: string;
  description: string;
  skipped: boolean;
  scanned: number;
  updated: number;
}

export interface MigrationReport {
  dryRun: boolean;
  executedAt: number;
  steps: MigrationStepResult[];
  appliedMigrations: AppliedMigration[];
}

export interface MigrationDefinition {
  id: string;
  description: string;
  run: (store: PortalStore, dryRun: boolean) => Promise<{ scanned: number; updated: number }>;
}

function normalizeHandle(handle: string): string {
  return handle.trim().replace(/^@+/, '').toLowerCase();
}

/**
 * DAT-051 / DAT-052: Registry of idempotent Schema v4 data migrations.
 * Running any migration twice produces identical data without corruption.
 */
export const MIGRATIONS: readonly MigrationDefinition[] = [
  {
    id: '001_backfill_user_created_at',
    description: 'Backfill missing createdAt epoch-ms timestamps on users',
    async run(store, dryRun) {
      const users = await store.listUsers();
      let updated = 0;
      const fallbackNow = nowMs();
      for (const u of users) {
        if (typeof u.createdAt !== 'number' || !Number.isFinite(u.createdAt) || u.createdAt <= 0) {
          updated += 1;
          if (!dryRun) {
            await store.putUser({ ...u, createdAt: u.lastLoginAt ?? fallbackNow });
          }
        }
      }
      return { scanned: users.length, updated };
    },
  },
  {
    id: '002_normalize_handle_lower',
    description: 'Ensure handleLower is populated and lowercase for users with a handle',
    async run(store, dryRun) {
      const users = await store.listUsers();
      let updated = 0;
      for (const u of users) {
        if (u.handle) {
          const expected = normalizeHandle(u.handle);
          if (expected && u.handleLower !== expected) {
            updated += 1;
            if (!dryRun) {
              await store.putUser({ ...u, handleLower: expected });
            }
          }
        }
      }
      return { scanned: users.length, updated };
    },
  },
  {
    id: '003_sync_leaderboard_optin',
    description: 'Mirror showOnLeaderboard into indexed leaderboardOptIn field',
    async run(store, dryRun) {
      const users = await store.listUsers();
      let updated = 0;
      for (const u of users) {
        if (u.showOnLeaderboard !== undefined && u.leaderboardOptIn !== u.showOnLeaderboard) {
          updated += 1;
          if (!dryRun) {
            await store.putUser({ ...u, leaderboardOptIn: u.showOnLeaderboard });
          }
        }
      }
      return { scanned: users.length, updated };
    },
  },
  {
    id: '004_backfill_progress_keys',
    description: 'Ensure all progress documents persist uid, labId, and updatedAt fields',
    async run(store, dryRun) {
      const entries = await store.listAllProgress();
      let updated = 0;
      for (const entry of entries) {
        if (!entry.uid || !entry.labId) continue;
        // Re-writing via putProgress guarantees uid, labId, and updatedAt are persisted.
        if (
          entry.progress.lastActivityAt === undefined &&
          entry.progress.firstOpenAt !== undefined
        ) {
          updated += 1;
          if (!dryRun) {
            await store.putProgress(entry.uid, entry.labId, {
              ...entry.progress,
              lastActivityAt: entry.progress.solvedAt ?? entry.progress.firstOpenAt,
            });
          }
        }
      }
      return { scanned: entries.length, updated };
    },
  },
];

/**
 * Execute pending idempotent migrations against any PortalStore (MemoryStore or Firestore).
 * When `dryRun` is true, computes exact counts without mutating stored documents or migration history.
 */
export async function runStoreMigrations(
  store: PortalStore,
  opts: {
    dryRun?: boolean;
    applied?: readonly AppliedMigration[];
    migrations?: readonly MigrationDefinition[];
  } = {},
): Promise<MigrationReport> {
  const dryRun = Boolean(opts.dryRun);
  const existing = [...(opts.applied ?? [])];
  const appliedIds = new Set(existing.map((m) => m.id));
  const list = opts.migrations ?? MIGRATIONS;
  const executedAt = nowMs();
  const steps: MigrationStepResult[] = [];

  for (const m of list) {
    if (appliedIds.has(m.id)) {
      steps.push({
        id: m.id,
        description: m.description,
        skipped: true,
        scanned: 0,
        updated: 0,
      });
      continue;
    }
    const { scanned, updated } = await m.run(store, dryRun);
    steps.push({
      id: m.id,
      description: m.description,
      skipped: false,
      scanned,
      updated,
    });
    if (!dryRun) {
      existing.push({
        id: m.id,
        description: m.description,
        appliedAt: executedAt,
      });
      appliedIds.add(m.id);
    }
  }

  return {
    dryRun,
    executedAt,
    steps,
    appliedMigrations: existing,
  };
}

/**
 * DAT-054: Retention cleanup for expired submissions with dry-run support.
 */
export async function pruneRetentionData(
  store: PortalStore,
  opts: { submissionMaxAgeDays?: number; dryRun?: boolean } = {},
): Promise<{ dryRun: boolean; submissionMaxAgeDays: number; submissionsPruned: number }> {
  const submissionMaxAgeDays = Math.max(1, opts.submissionMaxAgeDays ?? 90);
  const dryRun = Boolean(opts.dryRun);
  const maxAgeMs = submissionMaxAgeDays * 24 * 3600_000;
  const submissionsPruned = await store.pruneOldSubmissions(maxAgeMs, { dryRun });
  return { dryRun, submissionMaxAgeDays, submissionsPruned };
}
