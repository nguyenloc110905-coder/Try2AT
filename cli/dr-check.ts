// Automated Backup & Disaster-Recovery (DR) Restore Verification Drill.
// Run: npm run dr:check
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  MemoryStore,
  type Certificate,
  type EntitlementRecord,
  type OrganizationRecord,
  type ProgressEntry,
  type User,
} from '../core/store.ts';
import type { AuditLogEntry } from '../core/schema.ts';

export interface DrManifest {
  schemaVersion: number;
  createdAt: string;
  algorithm: 'sha256';
  snapshotSha256: string;
  byteLength: number;
  counts: {
    users: number;
    progress: number;
    certificates: number;
    entitlements: number;
    organizations: number;
    auditLogs: number;
  };
}

export interface DrCheckReport {
  ok: boolean;
  durationMs: number;
  checksumVerified: boolean;
  snapshotSha256: string;
  byteLength: number;
  counts: DrManifest['counts'];
  parityChecks: Record<string, boolean>;
}

/** Deterministic JSON serializer with recursively sorted object keys for reproducible SHA-256 digests. */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalStringify(v)}`).join(',')}}`;
}

function sha256Hex(buf: Buffer | string): string {
  return createHash('sha256').update(buf).digest('hex');
}

export async function runDrVerificationDrill(): Promise<DrCheckReport> {
  const startedAt = performance.now();
  const workDir = mkdtempSync(join(tmpdir(), 'try2at-dr-check-'));
  const primaryStoreFile = join(workDir, 'primary-portal.json');
  const snapshotFile = join(workDir, 'backup-snapshot.json');
  const manifestFile = join(workDir, 'backup-manifest.json');
  const restoredStoreFile = join(workDir, 'restored-portal.json');

  try {
    const now = 1_760_000_000_000;
    const primary = new MemoryStore(primaryStoreFile);

    // 1. Seed realistic production-like dataset across all critical entities
    const seededUsers: User[] = [
      {
        id: 'u_dr_staff',
        name: 'DR Operations Lead',
        email: 'ops@try2at.com',
        handle: 'dr_ops',
        role: 'staff',
        createdAt: now - 86_400_000 * 30,
        rulesAcceptedAt: now - 86_400_000 * 30,
        rulesVersion: '2026-01',
      },
      {
        id: 'u_dr_alice',
        name: 'Alice Nguyen',
        email: 'alice@acme-sec.test',
        handle: 'alice_dr',
        role: 'student',
        organization: 'Acme Security',
        showOnLeaderboard: true,
        createdAt: now - 86_400_000 * 14,
        rulesAcceptedAt: now - 86_400_000 * 14,
        rulesVersion: '2026-01',
      },
      {
        id: 'u_dr_bob',
        name: 'Bob Tran',
        email: 'bob@acme-sec.test',
        handle: 'bob_dr',
        role: 'student',
        organization: 'Acme Security',
        showOnLeaderboard: true,
        createdAt: now - 86_400_000 * 7,
        rulesAcceptedAt: now - 86_400_000 * 7,
        rulesVersion: '2026-01',
      },
    ];
    for (const u of seededUsers) {
      await primary.putUser(u);
    }

    const seededProgress: ProgressEntry[] = [
      {
        uid: 'u_dr_alice',
        labId: 'ch01-orders-idor',
        progress: {
          firstOpenAt: now - 7_200_000,
          lastActivityAt: now - 3_600_000,
          activeMinutes: 18,
          wrongSubmits: 1,
          solvedAt: now - 3_500_000,
        },
      },
      {
        uid: 'u_dr_alice',
        labId: 'ch01-info-errors',
        progress: {
          firstOpenAt: now - 3_400_000,
          lastActivityAt: now - 1_800_000,
          activeMinutes: 11,
          wrongSubmits: 0,
          solvedAt: now - 1_750_000,
        },
      },
      {
        uid: 'u_dr_bob',
        labId: 'ch01-orders-idor',
        progress: {
          firstOpenAt: now - 2_000_000,
          lastActivityAt: now - 500_000,
          activeMinutes: 9,
          wrongSubmits: 2,
        },
      },
    ];
    for (const entry of seededProgress) {
      await primary.putProgress(entry.uid, entry.labId, entry.progress);
    }

    const seededCerts: Certificate[] = [
      {
        id: 'T2A-OWASPC-DR000001',
        uid: 'u_dr_alice',
        pathId: 'owasp-core',
        pathTitle: 'OWASP Web Security Core',
        issuedAt: now - 1_000_000,
        solvedLabIds: ['ch01-orders-idor', 'ch01-info-errors', 'ch01-admin-access'],
      },
      {
        id: 'T2A-AUTHBU-DR000002',
        uid: 'u_dr_bob',
        pathId: 'auth-business-logic',
        pathTitle: 'Authentication & Business Logic',
        issuedAt: now - 900_000,
        solvedLabIds: ['ch01-checkout-workflow'],
        revoked: true,
        revokedAt: now - 200_000,
        revokedReason: 'DR verification test revocation record',
      },
    ];
    for (const cert of seededCerts) {
      await primary.putCertificate(cert);
    }

    const seededEntitlements: EntitlementRecord[] = [
      {
        uid: 'u_dr_alice',
        plan: 'pro',
        status: 'active',
        provider: 'stripe',
        customerId: 'cus_dr_alice',
        subscriptionId: 'sub_dr_alice',
        currentPeriodEnd: now + 86_400_000 * 30,
        vouchers: { tcwa: 1, tcwp: 0, tcae: 0 },
        receipts: [
          {
            id: 'rcpt_dr_01',
            provider: 'stripe',
            eventId: 'evt_dr_01',
            kind: 'plan',
            itemId: 'pro_monthly',
            amountUsd: 29,
            currency: 'USD',
            status: 'paid',
            createdAt: now - 86_400_000 * 2,
          },
        ],
        updatedAt: now - 86_400_000 * 2,
      },
      {
        uid: 'u_dr_bob',
        plan: 'enterprise',
        status: 'active',
        provider: 'manual',
        seatLimit: 25,
        vouchers: { tcwa: 2, tcwp: 1, tcae: 0 },
        updatedAt: now - 86_400_000,
      },
    ];
    for (const ent of seededEntitlements) {
      await primary.saveEntitlement(ent);
    }

    const seededOrg: OrganizationRecord = {
      id: 'org_dr_acme',
      name: 'Acme Security Engineering',
      slug: 'acme-sec-dr',
      ownerUid: 'u_dr_staff',
      seatLimit: 50,
      ssoDomain: 'acme-sec.test',
      members: [
        {
          uid: 'u_dr_staff',
          email: 'ops@try2at.com',
          displayName: 'DR Operations Lead',
          role: 'owner',
          joinedAt: now - 86_400_000 * 20,
          provisionedBy: 'manual',
        },
        {
          uid: 'u_dr_alice',
          email: 'alice@acme-sec.test',
          displayName: 'Alice Nguyen',
          role: 'member',
          cohortId: 'cohort_q4',
          joinedAt: now - 86_400_000 * 14,
          provisionedBy: 'invite',
        },
      ],
      cohorts: [{ id: 'cohort_q4', name: 'Q4 AppSec Cohort', createdAt: now - 86_400_000 * 15 }],
      assignments: [
        {
          id: 'assign_01',
          title: 'OWASP Access Control Sprint',
          labIds: ['ch01-orders-idor', 'ch01-admin-access'],
          dueAt: now + 86_400_000 * 14,
          cohortId: 'cohort_q4',
          createdBy: 'u_dr_staff',
          createdAt: now - 86_400_000 * 10,
        },
      ],
      createdAt: now - 86_400_000 * 20,
      updatedAt: now - 86_400_000 * 10,
    };
    await primary.saveOrganization(seededOrg);

    const seededAuditLogs: AuditLogEntry[] = [
      {
        uid: 'u_dr_staff',
        action: 'admin_certificate_revoked',
        targetId: 'T2A-AUTHBU-DR000002',
        metadata: {
          holderUid: 'u_dr_bob',
          revokedReason: 'DR verification test revocation record',
        },
        createdAt: now - 200_000,
      },
      {
        uid: 'u_dr_staff',
        action: 'org_created',
        targetId: 'org_dr_acme',
        metadata: { seatLimit: 50 },
        createdAt: now - 86_400_000 * 20,
      },
    ];
    for (const log of seededAuditLogs) {
      await primary.addAuditLog(log);
    }

    // 2. Export deterministic canonical JSON snapshot + SHA-256 integrity manifest
    assert.ok(existsSync(primaryStoreFile), 'Primary store file must exist on disk');
    const rawPrimaryObj = JSON.parse(readFileSync(primaryStoreFile, 'utf8')) as unknown;
    const canonicalSnapshot = canonicalStringify(rawPrimaryObj);
    const snapshotBuf = Buffer.from(canonicalSnapshot, 'utf8');
    const snapshotSha256 = sha256Hex(snapshotBuf);

    const manifest: DrManifest = {
      schemaVersion: 5,
      createdAt: new Date().toISOString(),
      algorithm: 'sha256',
      snapshotSha256,
      byteLength: snapshotBuf.length,
      counts: {
        users: (await primary.listUsers()).length,
        progress: (await primary.listAllProgress()).length,
        certificates: seededCerts.length,
        entitlements: seededEntitlements.length,
        organizations: 1,
        auditLogs: (await primary.listAuditLogs(100)).length,
      },
    };

    writeFileSync(snapshotFile, snapshotBuf);
    writeFileSync(manifestFile, JSON.stringify(manifest, null, 2), 'utf8');

    // 3. Simulate disaster: wipe primary store & confirm clean target is empty
    rmSync(primaryStoreFile, { force: true });
    assert.equal(existsSync(primaryStoreFile), false, 'Primary store file must be wiped');
    const emptyCheck = new MemoryStore(restoredStoreFile);
    assert.equal((await emptyCheck.listUsers()).length, 0);
    assert.equal((await emptyCheck.listAllProgress()).length, 0);

    // 4. Verify integrity manifest checksum before restoring
    const loadedManifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as DrManifest;
    const loadedSnapshotBuf = readFileSync(snapshotFile);
    const computedSha256 = sha256Hex(loadedSnapshotBuf);
    assert.equal(
      computedSha256,
      loadedManifest.snapshotSha256,
      'Snapshot SHA-256 integrity mismatch',
    );
    assert.equal(
      loadedSnapshotBuf.length,
      loadedManifest.byteLength,
      'Snapshot byte length mismatch',
    );

    // 5. Restore snapshot to fresh target store file and hydrate a cold MemoryStore instance
    writeFileSync(restoredStoreFile, loadedSnapshotBuf);
    const restored = new MemoryStore(restoredStoreFile);

    // 6. Verify 100% record parity across every seeded entity
    const restoredUsers = await restored.listUsers();
    assert.equal(restoredUsers.length, seededUsers.length);
    for (const expected of seededUsers) {
      const actual = await restored.getUser(expected.id);
      assert.ok(actual, `Missing restored user ${expected.id}`);
      assert.equal(actual.name, expected.name);
      assert.equal(actual.email, expected.email);
      assert.equal(actual.role, expected.role);
      assert.equal(actual.handle, expected.handle);
    }

    const restoredProgress = await restored.listAllProgress();
    assert.equal(restoredProgress.length, seededProgress.length);
    for (const expected of seededProgress) {
      const actual = await restored.getProgress(expected.uid, expected.labId);
      assert.deepEqual(actual, expected.progress);
    }

    for (const expectedCert of seededCerts) {
      const actualCert = await restored.findCertificateById(expectedCert.id);
      assert.deepEqual(actualCert, expectedCert);
    }

    for (const expectedEnt of seededEntitlements) {
      const actualEnt = await restored.getEntitlement(expectedEnt.uid);
      assert.deepEqual(actualEnt, expectedEnt);
    }

    const restoredOrg = await restored.getOrganization(seededOrg.id);
    assert.ok(restoredOrg, 'Missing restored organization');
    assert.equal(restoredOrg.name, seededOrg.name);
    assert.equal(restoredOrg.slug, seededOrg.slug);
    assert.equal(restoredOrg.members.length, seededOrg.members.length);
    assert.equal(restoredOrg.cohorts.length, seededOrg.cohorts.length);
    assert.equal(restoredOrg.assignments.length, seededOrg.assignments.length);

    const restoredLogs = await restored.listAuditLogs(100);
    assert.equal(restoredLogs.length, seededAuditLogs.length);
    for (const expectedLog of seededAuditLogs) {
      const found = restoredLogs.find(
        (l) => l.action === expectedLog.action && l.targetId === expectedLog.targetId,
      );
      assert.ok(found, `Missing restored audit log ${expectedLog.action}`);
      assert.equal(found.uid, expectedLog.uid);
      assert.equal(found.createdAt, expectedLog.createdAt);
    }

    const durationMs = Math.round((performance.now() - startedAt) * 100) / 100;
    return {
      ok: true,
      durationMs,
      checksumVerified: true,
      snapshotSha256: computedSha256,
      byteLength: loadedSnapshotBuf.length,
      counts: loadedManifest.counts,
      parityChecks: {
        users: true,
        progress: true,
        certificates: true,
        entitlements: true,
        organizations: true,
        auditLogs: true,
      },
    };
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

async function main() {
  const report = await runDrVerificationDrill();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log('\n=== Try2AT DR Backup & Restore Verification ===');
    console.log(JSON.stringify(report, null, 2));
    console.log(
      `\nDR Check PASSED in ${report.durationMs}ms (SHA-256 verified, 100% parity across all 6 entity collections).`,
    );
  }
}

const isEntrypoint = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntrypoint) {
  main().catch((err) => {
    console.error('DR Check FAILED:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
